import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { createResourceDestinations } from "../authority/resource-destinations.mjs";
import { createResourceAdmission, resourceBudget } from "../authority/resource-admission.mjs";
import { createResourceDownloads } from "../authority/resource-downloads.mjs";

const origin = "https://materials.example";
const cdn = "https://cdn.example";
const scope = {
  owner: { partition: { mode: "normal", id: "synthetic" }, platform: "pegaso", accountId: "test",
    sessionId: "session", courseId: "course", tabId: 7, frameId: 0, documentId: "document", visitId: "visit" },
  type: "material-pdf", operationId: "operation", jobId: "job",
};
const rules = ["material-pdf", "export-image"].flatMap(type => [
  { type, platform: "pegaso", host: "materials.example", path: "/course/", initial: true, redirectFrom: ["materials.example"] },
  { type, platform: "pegaso", host: "cdn.example", path: "/files/", initial: false, redirectFrom: ["materials.example", "cdn.example"] },
]);
const encode = value => new TextEncoder().encode(value);
const pdf = size => "%PDF-" + "x".repeat(size - 10) + "%%EOF";
const response = (body, headers = {}, status = 200) =>
  new Response(body, { status, headers });

function setup({ actualScope = scope, adapter, history = new Set(), attemptMs = 10_000 } = {}) {
  const operation = new AbortController();
  const calls = [];
  let visible = true, current = actualScope, expiresAt = Date.now() + 120_000;
  let reference = id => origin + "/course/" + id;
  let grantSignal = new AbortController();
  const admission = createResourceAdmission({
    destinations: createResourceDestinations(rules),
    async readGrant({ resourceId }) {
      if (!visible) return null;
      return { ...current, resourceId, url: reference(resourceId), expiresAt, signal: grantSignal.signal };
    },
  });
  const downloads = createResourceDownloads({
    admission,
    async claimOperation({ owner, operationId }) {
      // The shared fixture stands in for the existing broker's durable claim.
      const key = [owner.partition.mode, owner.partition.id, operationId].join(":");
      if (history.has(key)) return null;
      history.add(key);
      return { deadline: Date.now() + 120_000, attemptMs, signal: operation.signal };
    },
    transport(url, options) {
      calls.push({ url, options });
      return adapter ? adapter(url, options, calls.length) : response(pdf(20));
    },
  });
  const run = (execute, options) => downloads.run(actualScope, execute, options);
  return { downloads, run, calls, operation, visibility(value) { visible = value; },
    current(value) { current = value; }, refer(value) { reference = value; },
    expire(value) { expiresAt = value; }, revoke() { grantSignal.abort(); },
    renew() { grantSignal = new AbortController(); expiresAt += 1000; },
  };
}

const ignore = () => {};
const limits = (overrides = {}, type = "material-pdf") => ({ ...resourceBudget(type),
  resourceBytes: 32, batchBytes: 128, resources: 4, concurrency: 2, ...overrides });

test("loopback performs only independently checked hops with isolated request defaults", async t => {
  const hits = [];
  const server = createServer((request, reply) => {
    hits.push({ path: request.url, cookie: request.headers.cookie, referer: request.headers.referer });
    if (request.url === "/course/asset") reply.writeHead(302, { Location: cdn + "/files/asset" }).end();
    else reply.writeHead(200, { "Content-Type": "application/pdf" }).end(pdf(20));
  });
  server.listen(0, "127.0.0.1");
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, "listening");
  const loopback = "http://127.0.0.1:" + server.address().port;
  const mock = setup({ adapter(url, options) {
    const target = new URL(url);
    assert.ok([origin, cdn].includes(target.origin));
    assert.deepEqual({ ...options, signal: null }, { method: "GET", credentials: "omit", referrerPolicy: "no-referrer",
      cache: "no-store", redirect: "manual", signal: null });
    return fetch(loopback + target.pathname, options);
  } });
  let borrowed;
  const result = await mock.run(async ({ download }) => {
    mock.refer(() => "https://unlisted.example/course/asset");
    assert.equal((await download("denied", ignore)).reason, "destination");
    assert.equal(hits.length, 0);
    mock.refer(id => origin + "/course/" + id);
    return download("asset", data => {
      borrowed = data.chunks;
      assert.equal(Buffer.concat(data.chunks).toString(), pdf(20));
      assert.equal(data.mediaType, "application/pdf");
    });
  });
  assert.equal(result.status, "partial");
  assert.deepEqual(result.value, { ok: true, mediaType: "application/pdf", length: 20 });
  assert.deepEqual(result.usage, { bytes: 20, resources: 2, failures: 1 });
  assert.deepEqual(hits.map(item => item.path), ["/course/asset", "/files/asset"]);
  assert.ok(hits.every(item => !item.cookie && !item.referer));
  assert.equal(borrowed.length, 0);
});

const twoSlabPdf = () => response(encode(pdf(64 * 1024 + 16)));

test("successful cleanup detaches every view after the consumer removes entries", async () => {
  const mock = setup({ adapter: twoSlabPdf });
  let retained;
  const result = await mock.run(({ download }) => download("asset", ({ chunks }) => {
    retained = chunks.splice(0, chunks.length);
    assert.deepEqual(retained.map(view => view.byteLength), [64 * 1024, 16]);
  }));
  assert.equal(result.value?.ok, true, JSON.stringify(result));
  assert.deepEqual(retained.map(view => view.byteLength), [0, 0]);
});

test("replacement and reordering do not change which buffers the pipeline owns", async () => {
  const mock = setup({ adapter: twoSlabPdf });
  const replacement = Uint8Array.of(42);
  let first, last;
  const result = await mock.run(({ download }) => download("asset", ({ chunks }) => {
    [first, last] = chunks;
    chunks.reverse();
    chunks[1] = replacement;
    Object.freeze(chunks);
  }));
  assert.equal(result.value?.ok, true, JSON.stringify(result));
  assert.equal(first.byteLength, 0);
  assert.equal(last.byteLength, 0);
  assert.equal(replacement[0], 42);
});

test("an already transferred buffer does not interrupt cleanup of the remaining loans", async () => {
  const mock = setup({ adapter: twoSlabPdf });
  let transferred, retained;
  const result = await mock.run(({ download }) => download("asset", ({ chunks }) => {
    const first = chunks[0].buffer;
    retained = chunks[1];
    transferred = structuredClone(first, { transfer: [first] });
    assert.equal(chunks[0].byteLength, 0);
    assert.equal(retained.byteLength, 16);
  }));
  assert.equal(result.value?.ok, true, JSON.stringify(result));
  assert.equal(retained.byteLength, 0);
  assert.equal(new Uint8Array(transferred)[0], 37);
});

test("cancellation detaches removed views while the asynchronous consumer is still pending", async () => {
  const mock = setup({ adapter: twoSlabPdf });
  const external = new AbortController();
  const started = Promise.withResolvers(), finish = Promise.withResolvers();
  const downloadResult = Promise.withResolvers();
  const pending = mock.run(async ({ download }) => {
    downloadResult.resolve(await download("asset", ({ chunks }) => {
      started.resolve(chunks.splice(0, chunks.length));
      return finish.promise;
    }));
  }, { signal: external.signal });
  const retained = await started.promise;
  try {
    external.abort();
    assert.equal((await pending).reason, "cancelled");
    assert.equal((await downloadResult.promise).reason, "cancelled");
    assert.deepEqual(retained.map(view => view.byteLength), [0, 0]);
  } finally { finish.resolve(); }
});

for (const [label, adapter, expected] of [
  ["opaque", () => ({ status: 0, type: "opaqueredirect", headers: new Headers() }), "opaque-redirect"],
  ["unlisted redirect", () => response(null, { location: "https://unlisted.example/files/asset" }, 302), "redirect"],
  ["partial status", () => response(pdf(20), {}, 206), "response-status"],
  ["unreported type", () => response(pdf(20), { "Content-Type": "text/html" }), "response-format"],
  ["incomplete PDF", () => response(encode("%PDF-truncated"), { "Content-Type": "application/pdf" }), "response-format"],
  ["short body", () => response(encode(pdf(20)), { "Content-Length": "25" }), "response-incomplete"],
]) {
  test(label + " is rejected before delivering content", async () => {
    const mock = setup({ adapter });
    const result = await mock.run(({ download }) => download("asset", () => assert.fail()), { limits: limits() });
    assert.equal(result.value.reason, expected);
    assert.equal(result.status, "partial");
    assert.equal(mock.calls.length, 1);
  });
}

test("decoded consumer bytes, rather than a small declared size, enforce the live limit", async () => {
  let cancelled = false;
  const mock = setup({ adapter() {
    const body = new ReadableStream({
      pull(controller) { controller.enqueue(new Uint8Array(20)); },
      cancel() { cancelled = true; },
    }, { highWaterMark: 0 });
    return response(body, { "Content-Length": "5", "Content-Encoding": "gzip" });
  } });
  const result = await mock.run(({ download }) => download("asset", () => assert.fail()), { limits: limits() });
  assert.equal(result.value.reason, "budget-bytes");
  assert.equal(result.usage.bytes, 40);
  assert.ok(cancelled);
});

test("large declared identity length rejects early, while encoded length is only wire metadata", async () => {
  let mock = setup({ adapter: () => response(encode(pdf(20)), { "Content-Length": "100" }) });
  let result = await mock.run(({ download }) => download("asset", () => assert.fail()), { limits: limits() });
  assert.equal(result.value.reason, "budget-bytes");
  assert.equal(result.usage.bytes, 0);
  mock = setup({ adapter: () => response(encode(pdf(20)), { "Content-Length": "100", "Content-Encoding": "gzip" }) });
  result = await mock.run(({ download }) => download("asset", ignore), { limits: limits() });
  assert.ok(result.value.ok);
  assert.equal(result.usage.bytes, 20);
});

test("global count and byte ledger survives renewal and cannot be split into a new job", async () => {
  const mock = setup({ adapter: () => response(encode(pdf(20))) });
  const result = await mock.run(async ({ download }) => {
    assert.ok((await download("first", ignore)).ok);
    mock.renew();
    assert.equal((await download("second", ignore)).reason, "budget-bytes");
    assert.equal((await download("third", ignore)).reason, "budget");
  }, { limits: limits({ resourceBytes: 24, batchBytes: 30, resources: 2 }) });
  assert.deepEqual(result.usage, { bytes: 40, resources: 2, failures: 2 });
  assert.equal((await mock.downloads.run({ ...scope, jobId: "second-job" }, () => assert.fail())).reason, "authority");
  assert.equal(mock.calls.length, 2);
});

test("concurrency reserves slots synchronously and duplicate resource calls stay inert", async () => {
  const mock = setup({ adapter: () => response(encode(pdf(20))) });
  const result = await mock.run(async ({ download }) => {
    const first = download("one", ignore), second = download("two", ignore);
    assert.equal((await download("three", ignore)).reason, "busy");
    assert.equal((await download("one", ignore)).reason, "duplicate");
    assert.ok((await first).ok);
    assert.ok((await second).ok);
    assert.equal((await download("three", ignore)).reason, "budget");
  }, { limits: limits({ resources: 2 }) });
  assert.equal(result.usage.bytes, 40);
  assert.equal(mock.calls.length, 2);
});

test("partial bytes from the first transfer attempt remain charged on retry", async () => {
  const mock = setup({ adapter(url, options, attempt) {
    if (attempt === 2) return response(encode(pdf(20)));
    let sent = false;
    return response(new ReadableStream({
      pull(controller) {
        if (sent) controller.error(Error("synthetic transport break"));
        else controller.enqueue(new Uint8Array(12));
        sent = true;
      },
    }, { highWaterMark: 0 }));
  } });
  const result = await mock.run(({ download }) => download("asset", () => assert.fail()),
    { limits: limits({ resourceBytes: 24, batchBytes: 28 }) });
  assert.equal(result.value.reason, "budget-bytes");
  assert.equal(result.usage.bytes, 32);
  assert.equal(mock.calls.length, 2);
});

test("one scoped reference refresh can retry without resetting the hop count or accounting", async () => {
  let mock;
  mock = setup({ adapter(url, options, attempt) {
    if (attempt === 1) return response(null, { location: cdn + "/files/asset" }, 302);
    if (attempt === 2) {
      mock.refer(() => origin + "/course/fresh");
      return response(null, {}, 403);
    }
    return response(null, { location: cdn + "/files/asset" }, 302);
  } });
  const result = await mock.run(({ download }) => download("asset", ignore), { limits: limits({ redirects: 1 }) });
  assert.equal(result.value.reason, "budget-redirects");
  assert.equal(mock.calls.length, 3);
  assert.equal(result.usage.resources, 1);
});

for (const mode of ["cancel", "revoke", "timeout", "expired"]) {
  test(mode + " interrupts a stalled resource and releases its stream", async () => {
    const started = Promise.withResolvers();
    const external = new AbortController();
    let cancelled = false;
    const mock = setup({ attemptMs: mode === "timeout" ? 30 : 10_000,
      adapter() {
        started.resolve();
        return response(new ReadableStream({ cancel() { cancelled = true; } }));
      } });
    if (mode === "expired") mock.expire(Date.now() + 50);
    const pending = mock.run(({ download }) => download("asset", () => assert.fail()), { signal: external.signal });
    await started.promise;
    if (mode === "cancel") external.abort();
    if (mode === "revoke") mock.revoke();
    const result = await pending;
    assert.equal((result.value ?? result).reason, { cancel: "cancelled", revoke: "revoked", timeout: "timeout", expired: "expired" }[mode]);
    assert.ok(cancelled);
    assert.equal(mock.calls.length, 1);
  });
}

test("new authorizations and temporary loss are checked before dispatch and after transfer", async () => {
  let mock;
  mock = setup({ adapter() {
    mock.current({ ...scope, owner: { ...scope.owner, accountId: "different" } });
    return response(encode(pdf(20)));
  } });
  const result = await mock.run(async ({ download }) => {
    mock.visibility(false);
    assert.equal((await download("unbound", ignore)).reason, "authority");
    assert.equal(mock.calls.length, 0);
    mock.visibility(true);
    return download("asset", () => assert.fail());
  });
  assert.equal(result.value.reason, "authority");
  assert.equal(result.usage.bytes, 20);
  assert.equal(mock.calls.length, 1);
});

test("terminating an operation fences a late transport response and cancels its body", async () => {
  const started = Promise.withResolvers(), returned = Promise.withResolvers(), cancelled = Promise.withResolvers();
  const mock = setup({ adapter() { started.resolve(); return returned.promise; } });
  const pending = mock.run(({ download }) => download("asset", () => assert.fail()));
  await started.promise;
  mock.operation.abort();
  assert.equal((await pending).reason, "revoked");
  returned.resolve(response(new ReadableStream({ cancel() { cancelled.resolve(); } })));
  await cancelled.promise;
  assert.equal(mock.calls.length, 1);
});

test("a replacement coordinator cannot replay an old operation or share private ownership", async () => {
  const history = new Set();
  const mock = setup({ history, adapter: () => response(encode(pdf(20))) });
  assert.ok((await mock.run(({ download }) => download("asset", ignore))).ok);
  const replacement = setup({ history });
  assert.equal((await replacement.run(() => assert.fail())).reason, "authority");
  const privateScope = { ...scope, owner: { ...scope.owner, partition: { mode: "private", id: "synthetic" } } };
  const deniedPrivate = await replacement.downloads.run(privateScope, ({ download }) => download("asset", ignore));
  assert.equal(deniedPrivate.value.reason, "authority");
  assert.equal(replacement.calls.length, 0);
  const independent = setup({ history, actualScope: { ...scope, operationId: "new" }, adapter: () => response(encode(pdf(20))) });
  assert.ok((await independent.run(({ download }) => download("asset", ignore))).value.ok);
});

for (const [format, bytes] of [
  ["image/jpeg", [255, 216, 255, 17, 255, 217]],
  ["image/png", [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
    ...Array(17).fill(0), 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]],
]) {
  test(format + " signature and terminator remain subject to a matching media type", async () => {
    const mock = setup({ actualScope: { ...scope, type: "export-image" }, adapter: () =>
      response(Uint8Array.from(bytes), { "Content-Type": format }) });
    const result = await mock.run(({ download }) => download("asset", data => assert.equal(data.mediaType, format)));
    assert.equal(result.value.mediaType, format);
  });
}

test("dispatch admission is single-use and refuses expired or foreign permits", async () => {
  const { owner, jobId, operationId, type } = scope;
  const request = { owner, jobId, operationId, type, resourceId: "asset" };
  const grant = new AbortController();
  let time = 10;
  const admission = createResourceAdmission({ destinations: createResourceDestinations(rules), now: () => time,
    async readGrant() { return { ...request, url: origin + "/course/asset", signal: grant.signal, expiresAt: 20 }; } });
  const permit = await admission.initial(request);
  assert.equal(admission.consume({ ...permit }).reason, "authority");
  assert.ok(admission.consume(permit).ok);
  assert.equal(admission.consume(permit).reason, "authority");
  const another = await admission.initial(request);
  time = 20;
  assert.equal(admission.consume(another).reason, "expired");
});

for (const [count, batchKiB] of [[58, 66], [44, 132]]) {
  test("scaled representative export preserves " + count + " resources in order", async () => {
    let calls = 0;
    const total = batchKiB * 1024;
    const sizes = [Math.floor(total / 8), ...Array(count - 1).fill(Math.floor((total - Math.floor(total / 8)) / (count - 1)))];
    sizes[count - 1] += total - sizes.reduce((sum, size) => sum + size, 0);
    const mock = setup({ adapter: () => response(encode(pdf(sizes[calls++]))) });
    const consumed = [];
    const result = await mock.run(async ({ download }) => {
      for (let index = 0; index < count; index += 1) {
        assert.ok((await download("document-" + index, data => consumed.push(data.length))).ok);
      }
    });
    assert.deepEqual(consumed, sizes);
    assert.deepEqual(result.usage, { bytes: total, resources: count, failures: 0 });
  });
}
