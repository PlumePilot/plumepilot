import assert from "node:assert/strict";
import test from "node:test";
import { runBuilderDownloads } from "../authority/builder-downloads.mjs";

const origin = "https://fixture.cloudfront.net";
const pdf = "%PDF-1.7\n%%EOF\n";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0voAAAAASUVORK5CYII=", "base64");
function fixture(type, paths, response, options = {}) {
  const calls = [];
  let started = false, allowed = true;
  const config = {
    operationId: "test-job", type,
    urls: paths.map(path => path.startsWith("/") ? origin + path : path),
    async request({ type }) {
      if (type === "PEGASO_BEGIN_BUILD" && !started) {
        started = true;
        return { accepted: true, sourceTabId: 1, until: Date.now() + 30000, deadline: Date.now() + 30000 };
      }
      return { accepted: type === "PEGASO_VALIDATE_BUILD" && allowed };
    },
    async transport(url, init) {
      calls.push(url);
      assert.equal(init.redirect, "manual");
      assert.equal(init.credentials, "omit");
      assert.equal(init.referrerPolicy, "no-referrer");
      assert.equal(init.cache, "no-store");
      return response(new URL(url).pathname, init.signal);
    },
    ...options,
  };
  return {
    calls, revoke() { allowed = false; },
    run: build => runBuilderDownloads(config, (read, signal) =>
      build(path => read(path.startsWith("/") ? origin + path : path), signal)),
  };
}

test("active builder fetches only exact job references and never dispatches a redirect target", async () => {
  const f = fixture("material-pdf", ["/good.pdf", "/redirect.pdf", "https://example.invalid/wrong.pdf",
    "/not-a-pdf.png"], path => path === "/redirect.pdf"
    ? Response.redirect(origin + "/elsewhere.pdf")
    : new Response(pdf, { headers: { "content-type": "application/pdf" } }));
  await f.run(async read => {
    const { bytes } = await read("/good.pdf");
    assert.equal(new TextDecoder().decode(bytes), pdf);
    for (const [path, reason] of [["/redirect.pdf", "redirect"], ["https://example.invalid/wrong.pdf", "destination"],
      ["/not-a-pdf.png", "destination"], ["/unassigned.pdf", "destination"]]) {
      await assert.rejects(read(path), { resourceFailure: reason });
    }
  });
  assert.deepEqual(f.calls, [origin + "/good.pdf", origin + "/redirect.pdf"]);
  await assert.rejects(f.run(async () => {}), { resourceFailure: "authority" });
});

test("in-use image adapter preserves bytes and concurrency for both quiz formats", async () => {
  const paths = Array.from({ length: 10 }, (_, index) => "/" + index + ".png");
  let active = 0, peak = 0;
  const f = fixture("export-image", paths, async () => {
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    return new Response(png, { headers: { "content-type": "image/png" } });
  });
  await f.run(async read => {
    const images = await Promise.all(paths.map(read));
    assert.ok(images.every(image => image.mediaType === "image/png" && image.bytes.length === png.length));
  });
  assert.equal(peak, 3);
  assert.equal(f.calls.length, paths.length);
});

test("selective invalidation reports only unavailable references and keeps retries bounded", async () => {
  const invalidated = [];
  const f = fixture("material-pdf", ["/expired.pdf", "/retry.pdf", "/redirect.pdf"], path => {
    if (path === "/expired.pdf") return new Response(null, { status: 403 });
    if (path === "/retry.pdf") return new Response(null, { status: 503 });
    return Response.redirect(origin + "/elsewhere.pdf");
  }, { onUnavailable: url => invalidated.push(url) });
  await f.run(async read => {
    await assert.rejects(read("/expired.pdf"), { resourceFailure: "reference-unavailable" });
    await assert.rejects(read("/retry.pdf"), { resourceFailure: "retryable-http" });
    await assert.rejects(read("/redirect.pdf"), { resourceFailure: "redirect" });
  });
  assert.deepEqual(invalidated, [origin + "/expired.pdf"]);
  assert.deepEqual(f.calls, ["/expired.pdf", "/retry.pdf", "/retry.pdf", "/redirect.pdf"].map(path => origin + path));
});

test("source retirement prevents delivery of bytes received after revocation", async () => {
  const f = fixture("material-pdf", ["/good.pdf"], () => {
    f.revoke();
    return new Response(pdf, { headers: { "content-type": "application/pdf" } });
  });
  let received = false;
  await assert.rejects(f.run(async read => {
    await read("/good.pdf");
    received = true;
  }), { resourceFailure: "revoked" });
  assert.equal(received, false);
  assert.equal(f.calls.length, 1);
});

test("active budget stops before requesting a 257th resource and rejects oversized image declarations", async () => {
  const paths = Array.from({ length: 257 }, (_, index) => "/" + index + ".png");
  const f = fixture("export-image", paths, path => new Response(png, { headers: {
    "content-type": "image/png", "content-length": String(path === "/0.png" ? 8 * 1024 * 1024 + 1 : png.length),
  } }));
  await f.run(async read => {
    await assert.rejects(read(paths[0]), { resourceFailure: "budget-bytes" });
    for (const path of paths.slice(1, -1)) await read(path);
    await assert.rejects(read(paths.at(-1)), { resourceFailure: "budget" });
  });
  assert.equal(f.calls.length, 256);
});

test("lost publication reply leaves the operation fenced instead of releasing it", async () => {
  const { readFile } = await import("node:fs/promises");
  const vm = await import("node:vm");
  const script = await readFile(new URL("../builder-operation.js", import.meta.url), "utf8");
  const commands = [];
  const runtime = {
    sendMessage(message, callback) {
      commands.push(message.type);
      runtime.lastError = message.type === "PEGASO_COMMIT_BUILD" ? { message: "closed" } : null;
      callback({ accepted: !runtime.lastError });
      runtime.lastError = null;
    },
  };
  const realm = vm.createContext({ crypto, chrome: { runtime } });
  vm.runInContext(script, realm);
  const { commit, release } = realm.PlumePilotBuilderOperation;
  assert.equal(await commit("first"), false);
  assert.equal((await release("first")).accepted, false);
  assert.deepEqual(commands, ["PEGASO_COMMIT_BUILD"]);
});

test("uncertain parser cleanup survives cancellation after the actual build settles", async () => {
  const controller = new AbortController();
  const started = Promise.withResolvers();
  const cleanup = Promise.withResolvers();
  const f = fixture("material-pdf", [], () => assert.fail("Unexpected download"), { signal: controller.signal });
  const result = f.run(async () => {
    started.resolve();
    await cleanup.promise;
    throw Object.assign(new Error("Synthetic cleanup failure"), { name: "ParserCleanupError" });
  });
  let settled = false;
  const checked = assert.rejects(result.finally(() => { settled = true; }), { name: "ParserCleanupError" });
  await started.promise;
  controller.abort();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  cleanup.resolve();
  await checked;
});
