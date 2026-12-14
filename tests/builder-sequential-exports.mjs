import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import vm from "node:vm";

const load = path => readFile(new URL("../" + path, import.meta.url));
const png = Uint8Array.from(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0voAAAAASUVORK5CYII=", "base64",
));
const image = { url: "https://fixture.cloudfront.net/chart.png", title: "Synthetic chart" };
const tick = () => new Promise(resolve => setImmediate(resolve));

async function fixture(kind = "tests") {
  class Element {
    style = {};
    dataset = {};
    disabled = false;
    addEventListener(_event, listener) { this.listener = listener; }
    click() { if (!this.disabled) return this.listener?.(); }
    appendChild() {}
    remove() {}
    replaceChildren() {}
  }
  const elements = new Map();
  const document = {
    body: new Element(),
    documentElement: new Element(),
    createElement: () => new Element(),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    },
  };
  document.documentElement.dataset.visualStyle = "gaming";
  const buttons = ["downloadPdf", kind === "tests" ? "downloadHtml" : "downloadEpub"]
    .map(id => document.getElementById(id));
  buttons.forEach(button => { button.disabled = true; });
  const job = {
    courseTitle: "Synthetic", operationId: "collection",
    tests: [{ section: "Synthetic", chapterTitle: "1 - Synthetic", lessonNumber: 1, order: 0, testId: 1, questions: [{
      question: "Synthetic question?", correctPosition: 1, images: [image], answers: [{ answer: "Yes" }, { answer: "No" }],
    }] }],
    materials: [{ url: "https://fixture.cloudfront.net/material.pdf", chapter: "Synthetic" }],
  };
  const downloads = [];
  const releases = [];
  const achievements = [];
  let claims = 0;
  let reads = 0;
  let loseCommit = false;
  const chrome = { runtime: {
    getURL: path => path,
    getManifest: () => ({ version: "test" }),
    sendMessage(message, reply) {
      switch (message.type) {
        case "PEGASO_CLAIM_EXPORT_JOB":
          return reply({ job });
        case "PEGASO_ACQUIRE_OPERATION":
          return reply({ accepted: true, operation: { id: "export-" + ++claims } });
        case "PEGASO_RELEASE_OPERATION":
          if (message.operationId === job.operationId) return reply({ accepted: true });
          releases.push({ id: message.operationId, reply });
          break;
        case "PEGASO_COMMIT_BUILD":
          return reply(loseCommit ? undefined : { accepted: true });
        case "STUDYWING_ACHIEVEMENT_CLAIM":
          achievements.push(reply);
          break;
        case "PEGASO_UPDATE_OPERATION":
          return reply({ accepted: true });
        default:
          assert.fail("Unexpected operation message");
      }
    },
  } };
  class LocalURL extends URL {
    static createObjectURL(blob) { downloads.push(blob); return "blob:synthetic"; }
    static revokeObjectURL() {}
  }
  const materialResult = suffix => ({
    bytes: Uint8Array.of(1), filename: "synthetic." + suffix, included: job.materials, failures: [],
  });
  const realm = vm.createContext({
    document, chrome, console, crypto, URL: LocalURL, URLSearchParams, Blob, Uint8Array, ArrayBuffer, btoa,
    location: { search: "?job=test" }, AbortController, TextDecoder, TextEncoder, clearTimeout,
    setTimeout: (callback, ms) => ms >= 5000 ? 0 : setTimeout(callback, ms),
    fetch: async path => {
      assert.match(path, /^(offline-quiz-runtime\.js|vendor\/standard_fonts\/LiberationSans-(Regular|Bold)\.ttf)$/);
      return new Response(await load(path));
    },
    PegasoPdfCore: { buildCoursePdf: async () => materialResult("pdf") },
    buildCourseEpub: async () => materialResult("epub"),
  });
  if (kind === "tests") {
    for (const path of ["vendor/pdf-lib.js", "vendor/fontkit.umd.js"]) vm.runInContext((await load(path)).toString(), realm);
  }
  vm.runInContext((await load("builder-operation.js")).toString(), realm);
  realm.PlumePilotBuilderOperation = {
    ...realm.PlumePilotBuilderOperation,
    async run(_operationId, _type, _resources, build) {
      return build(async url => {
        assert.equal(url, image.url);
        reads++;
        return { bytes: png, mediaType: "image/png" };
      }, new AbortController().signal);
    },
  };
  const script = (await load(kind === "tests" ? "test-builder.js" : "materials-builder.js")).toString()
    .replace(/^import .*;\n/, "");
  vm.runInContext(script, realm);
  await tick();
  return {
    downloads, releases, buttons, achievements, document,
    claims: () => claims, reads: () => reads,
    loseCommit: () => { loseCommit = true; },
  };
}

async function untilRelease(f, count) {
  for (let turn = 0; turn < 200 && f.releases.length < count; turn++) await delay(5);
  assert.equal(f.releases.length, count, f.document.getElementById("status").textContent);
}

for (const [label, order] of [["PDF to HTML", [0, 1]], ["HTML to PDF", [1, 0]]]) {
  test(label + " remains disabled through release and accepts the next immediate click", async () => {
    const f = await fixture();
    const [first, second] = order.map(index => f.buttons[index]);
    const work = first.click();
    await untilRelease(f, 1);
    assert.equal(f.downloads.length, 1, f.document.getElementById("status").textContent);
    assert.ok(f.buttons.every(button => button.disabled));
    second.click();
    assert.equal(f.claims(), 1);
    f.releases[0].reply({ accepted: true });
    await work;
    assert.ok(f.buttons.every(button => !button.disabled));

    const next = second.click();
    f.achievements[0]?.({ accepted: true, awardedExp: 1 });
    await untilRelease(f, 2);
    assert.ok(f.buttons.every(button => button.disabled), "A late achievement reply must not unlock an export");
    f.releases[1].reply({ accepted: true });
    await next;
    assert.deepEqual(f.downloads.map(blob => blob.type),
      order.map(index => index ? "text/html;charset=utf-8" : "application/pdf"), f.document.getElementById("status").textContent);
    assert.equal(f.reads(), 2, "Each export needs its own image read after local cleanup");
  });
}

test("a missing publication acknowledgement leaves the quiz controls fenced", async () => {
  const f = await fixture();
  f.loseCommit();
  await f.buttons[1].click();
  assert.ok(f.buttons.every(button => button.disabled));
  assert.equal(f.downloads.length, 0);
  assert.equal(f.releases.length, 0);
});

test("the materials chooser waits for release and stays fenced when release is unconfirmed", async () => {
  const f = await fixture("materials");
  const work = f.buttons[0].click();
  await untilRelease(f, 1);
  assert.ok(f.buttons.every(button => button.disabled));
  f.releases[0].reply({ accepted: true });
  await work;
  assert.ok(f.buttons.every(button => !button.disabled));

  const next = f.buttons[1].click();
  await untilRelease(f, 2);
  f.releases[1].reply(undefined);
  await next;
  assert.ok(f.buttons.every(button => button.disabled));
  assert.match(f.document.getElementById("status").textContent, /Chiudi la finestra/);
});

test("a missing publication acknowledgement cannot send a release from the materials chooser", async () => {
  const f = await fixture("materials");
  f.loseCommit();
  const work = f.buttons[0].click();
  await tick();
  assert.equal(f.releases.length, 0);
  await work;
  assert.equal(f.downloads.length, 0);
  assert.ok(f.buttons.every(button => button.disabled));
});
