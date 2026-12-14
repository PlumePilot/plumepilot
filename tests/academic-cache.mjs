import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import vm from "node:vm";

function fixture(source) {
  const chapters = [1, 2, 3].map(lessonNumber => ({
    lessonNumber, order: lessonNumber - 1, identity: { sectionText: "Synthetic", chapterText: "Chapter " + lessonNumber },
  }));
  const posted = [];
  let reads = 0;
  let outlineWalks = 0;
  let now = Date.now();
  const lifetimes = new Map();
  const links = new Map();
  const context = vm.createContext({
    URL, setTimeout, clearTimeout, activeExportOperationId: null,
    collectingCourseMaterials: false, enabled: false, courseBatchRunning: () => false,
    t: (parts, ...values) => String.raw({ raw: parts }, ...values),
    Date: class extends Date { static now() { return now; } },
    window: { addEventListener() {}, postMessage: value => posted.push(value) },
    sections: () => [{ text: "Synthetic" }], courseTitle: () => "Synthetic",
    courseCodeFromUrl: () => "course", log(...args) { if (args.at(-1)?.name) console.error(...args); }, setExportCollectionStatus() {}, removeExportCollectionToastAfter() {},
    exportAbortError: () => Error("retired"),
    API_MATERIAL_PACING_MS: 150, API_LESSON_CACHE_FRESH_MS: 300000, TURBO_API_RESPONSE_TIMEOUT_MS: 17000,
    TURBO_API_REQUEST: "READ", turboApiRequestSequence: 0,
    API_LESSON_RETRY_DELAYS_MS: [], COURSE_INDEX_RETRY_DELAYS_MS: [],
    playbackCourseIndex: null, playbackCourseIndexCode: null,
    testSourceCache: new Map(), materialLinkCache: new Map(), materialOutlineCache: new Map(),
    lessonApiCache: new Map(), courseProgressChapters: new Map(), pendingLessonVerificationAttempts: new Map(),
    materialLinkRevision: 0,
    pendingTurboApiRequests: new Map(), pendingAcademicReads: new Map(), academicCacheGeneration: 0,
    normalizedText: value => String(value || ""),
    exportSleep: () => sleep(5), // Compressed pacing, identical on each revision.
    apiCourseOutline: async () => { outlineWalks++; await sleep(15); return chapters; },
    requestLessonWithRetry: async (_course, chapter) => {
      reads++;
      await sleep(15);
      return { ok: true, data: { material: { url: links.get(chapter) ?? "https://fixture.cloudfront.net/" + chapter +
        ".pdf?Expires=" + Math.floor((now + (lifetimes.get(chapter) ?? 120000)) / 1000) + "&Signature=synthetic" } } };
    },
  });
  context.window.top = context.window;
  const include = (first, last) => {
    const start = source.indexOf("  function " + first);
    const asyncStart = source.indexOf("  async function " + first);
    const index = start >= 0 ? start : asyncStart;
    const end = source.indexOf(last, index);
    assert.ok(index >= 0 && end > index, first);
    vm.runInContext(source.slice(index, end), context);
  };
  include("validMaterialUrl(", "  function cachedMaterialAsExport(");
  include("cachedMaterialAsExport(", "\n  async function");
  include("apiMaterialOutline(", "  function playbackCourseRouteMap(");
  include("collectCourseMaterialsViaApi(", "  function testSource");
  include("ensureExportNotCancelled(", "  async function exportSleep(");
  include("getPlaybackCourseIndex(", "  async function findNextPlaybackTargetViaApi(");
  include("turboApiRequest(", "  async function runApiTurboTests(");
  const request = context.turboApiRequest;
  context.turboApiRequest = async () => {
    reads++;
    await sleep(15);
    return { ok: true, data: { entries: chapters.map(({ lessonNumber }) => ({
      displayOrder: lessonNumber, lpId: lessonNumber, id: lessonNumber,
    })) } };
  };
  return {
    context, request, posted, lifetimes, links,
    advance: ms => { now += ms; },
    async collect(format = "epub") {
      const currentReads = reads;
      const currentWalks = outlineWalks;
      const started = performance.now();
      await context.collectCourseMaterials(format, crypto.randomUUID());
      assert.equal(posted.at(-1)?.type, "PEGASO_COURSE_MATERIALS_COLLECTED");
      assert.equal(posted.at(-1).payload.materials.length, 3);
      return { reads: reads - currentReads, outlineWalks: outlineWalks - currentWalks, ms: +(performance.now() - started).toFixed(2) };
    },
  };
}

const candidate = readFileSync(new URL("../content.js", import.meta.url), "utf8");
const f = fixture(candidate);
assert.equal((await f.collect()).reads, 4);
assert.equal((await f.collect()).reads, 0);
f.advance(95000);
assert.equal((await f.collect()).reads, 3, "links inside the expiry margin must be refreshed");
f.context.retireAcademicCache();
assert.equal((await f.collect()).reads, 4);
assert.equal(f.context.cachedResourceExpiry("https://example.invalid/a?Policy=opaque"), null);
assert.equal(f.context.cachedResourceExpiry("https://example.invalid/a?X-Amz-Date=20260102T030405Z&X-Amz-Expires=60"),
  Date.parse("2026-01-02T03:05:05Z"));
const pending = f.request("lesson", { courseCode: "course", lessonNumber: 1 });
assert.equal(pending, f.request("lesson", { courseCode: "course", lessonNumber: 1 }));
f.context.retireAcademicCache();
assert.equal((await pending).error, "REQUEST_ABORTED");
assert.equal(f.context.pendingTurboApiRequests.size, 0);
assert.equal(f.context.materialLinkCache.size, 0);

const reuse = fixture(candidate);
reuse.lifetimes.set(1, 45 * 60 * 1000);
reuse.lifetimes.set(2, 10 * 60 * 1000);
reuse.lifetimes.set(3, 45 * 60 * 1000);
assert.equal((await reuse.collect()).reads, 4);

async function cacheLifetime(source) {
  const run = fixture(source);
  run.links.set(1, "https://fixture.cloudfront.net/1.pdf");
  run.lifetimes.set(2, 35 * 60 * 1000);
  run.links.set(3, "https://fixture.cloudfront.net/3.pdf?Policy=synthetic-opaque");
  const samples = [];
  for (const [gap, format] of [[0, "epub"], [6, "pdf"], [14, "epub"], [40, "pdf"]]) {
    run.advance(gap * 60 * 1000);
    samples.push(await run.collect(format));
  }
  return { run, samples };
}

const lifetime = await cacheLifetime(candidate);
assert.deepEqual(lifetime.samples.map(sample => sample.reads), [4, 0, 0, 1]);
const opaque = lifetime.run.posted.at(-1).payload.materials[2].cacheKey;
assert.equal(lifetime.run.context.invalidateMaterialLinks("course", [opaque]), 1);
assert.equal((await lifetime.run.collect()).reads, 1);
assert.equal(lifetime.run.context.invalidateMaterialLinks("course", [opaque]), 0);
lifetime.run.context.retireAcademicCache();
assert.equal((await lifetime.run.collect()).reads, 4);

reuse.advance(6 * 60 * 1000);
assert.equal((await reuse.collect()).reads, 0, "valid signed links outlive ordinary metadata freshness");
reuse.advance(20 * 60 * 1000);
const old = reuse.posted.at(-1).payload.materials[1].cacheKey;
assert.equal((await reuse.collect()).reads, 1, "only the expired row is refreshed across consecutive builders");
assert.equal(reuse.context.invalidateMaterialLinks("course", [old]), 0, "an older builder cannot evict the replacement");
const current = reuse.posted.at(-1).payload.materials[1].cacheKey;
assert.equal(reuse.context.invalidateMaterialLinks("course", [current]), 1);
assert.equal((await reuse.collect()).reads, 1);
reuse.context.retireAcademicCache();
assert.equal((await reuse.collect()).reads, 4);
