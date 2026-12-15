import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const background = readFileSync(new URL("../background.js", import.meta.url), "utf8");
const commissionState = readFileSync(new URL("../commission-state.js", import.meta.url), "utf8");
const extension = "chrome-extension://fixture/";
const course = "https://lms.pegaso.multiversity.click/videolezioni/synthetic";
const operationKey = "pegasoActiveOperation";
const synthetic = {
  courseTitle: "Synthetic course",
  materials: [{ chapter: "Chapter one", url: "https://example.invalid/synthetic.pdf", cacheKey: "synthetic:1" }],
  missing: [],
};

function fixture({ noDocumentId = false, missingTabUrl = false } = {}) {
  const events = [];
  const local = {};
  const session = {};
  const tabs = new Map();
  let active;
  let nextTab = 10;
  let listener, removed, installed;
  let failCreate = false;
  let failUpdate = false;
  let failRemove = false;
  let now = Date.now();

  function tab(tabId, { url = course, incognito = false, cookieStoreId } = {}) {
    const value = { id: tabId, windowId: incognito ? 2 : 1, incognito, cookieStoreId, url,
      token: crypto.randomUUID(), documentId: crypto.randomUUID(),
      commissionGeneration: crypto.randomUUID(), academicGeneration: crypto.randomUUID() };
    tabs.set(tabId, value);
    return value;
  }
  tab(1);
  tab(2);
  tab(3, { incognito: true });
  tab(4, { cookieStoreId: "firefox-container-1" });
  active = 1;

  const browserTab = value => {
    if (!value) return undefined;
    const { token, documentId, ...metadata } = value;
    if (missingTabUrl && metadata.url.startsWith("https:")) delete metadata.url;
    return metadata;
  };
  const chrome = {
    runtime: {
      id: "fixture",
      getURL: path => extension + path,
      onInstalled: { addListener(callback) { installed = callback; } },
      onMessage: { addListener(callback) { listener = callback; } },
    },
    storage: {
      local: {
        async get(key, done) {
          const result = structuredClone(typeof key === "string" ? { [key]: local[key] }
            : key ? Object.fromEntries(Object.entries(key).map(([field, value]) => [field, local[field] ?? value])) : local);
          done?.(result);
          return result;
        },
        async remove(keys) { for (const key of [keys].flat()) delete local[key]; },
        async set(values, done) { Object.assign(local, structuredClone(values)); done?.(); },
      },
      session: {
        async get(key) { return structuredClone(key === null ? session : { [key]: session[key] }); },
        async set(values) { Object.assign(session, structuredClone(values)); },
        async remove(keys) { for (const key of [keys].flat()) delete session[key]; },
      },
    },
    tabs: {
      onRemoved: { addListener(callback) { removed = callback; } },
      async get(tabId) {
        if (!tabs.has(tabId)) throw Error("missing");
        return browserTab(tabs.get(tabId));
      },
      async query(_options, done) {
        if (done) return done([...tabs.values()].map(browserTab));
        return [browserTab(tabs.get(active))];
      },
      sendMessage(tabId, message, target, respond) {
        const to = tabs.get(tabId);
        if (!to || (target.documentId && target.documentId !== to.documentId)) {
          respond();
          return;
        }
        if (message.type === "PEGASO_OPERATION_DOCUMENT") {
          respond({ token: to.token, url: to.url,
            commissionGeneration: to.commissionGeneration, academicGeneration: to.academicGeneration });
          return;
        }
        if (message.type === "PEGASO_CLEAR_COMMISSION_MEMORY") {
          to.commissionGeneration = crypto.randomUUID();
          events.push([message.type, tabId]);
          respond({ accepted: true });
          return;
        }
        assert.equal(message.academicGeneration, to.academicGeneration);
        assert.equal(message.documentToken, to.token);
        assert.equal(message.documentUrl, to.url);
        events.push([message.type, tabId]);
        respond({ accepted: true });
      },
      async create({ url, openerTabId }) {
        events.push(["create", openerTabId]);
        if (failCreate) throw Error("Unopened");
        const { incognito, cookieStoreId } = tabs.get(openerTabId);
        return browserTab(tab(nextTab++, { url, incognito, cookieStoreId }));
      },
      async update(tabId, { url }) {
        if (failUpdate) {
          if (failRemove) tabs.get(tabId).url = url;
          throw Error("Navigation failed");
        }
        tabs.get(tabId).url = url;
        events.push(["open", tabId]);
      },
      async remove(tabId) {
        if (failRemove) throw Error("Close failed");
        const value = tabs.get(tabId);
        tabs.delete(tabId);
        removed(tabId, { windowId: value?.windowId });
        events.push(["close", tabId]);
      },
    },
  };
  const boot = () => vm.runInNewContext(commissionState + "\n" + background, { chrome, crypto, URL, console,
    Date: class extends Date { static now() { return now; } }, setTimeout: (...args) => setTimeout(...args).unref() });
  boot();

  const popup = { id: "fixture", url: extension + "popup.html", incognito: false };
  function sender(tabId, extra = {}) {
    const value = tabs.get(tabId);
    return { id: "fixture", frameId: 0, url: value.url, tab: browserTab(value),
      ...(!noDocumentId && { documentId: value.documentId }), ...extra };
  }
  function message(type, data, from = 1, extra = {}) {
    const source = typeof from === "number" ? sender(from) : from;
    const proof = typeof from === "number" ? { documentToken: tabs.get(from).token } : {
      popupWindowId: tabs.get(active)?.windowId, popupIncognito: tabs.get(active)?.incognito,
    };
    return new Promise(resolve => {
      assert.equal(listener({ type: "PEGASO_" + type, ...proof, ...data }, { ...source, ...extra },
        response => resolve(structuredClone(response))), true);
    });
  }
  return {
    message, sender, popup, events, local, session, tabs, tab, boot,
    active(tabId) { active = tabId; },
    fail({ create, update, remove }) { failCreate = create; failUpdate = update; failRemove = remove; },
    async install(reason) {
      installed({ reason });
      await new Promise(resolve => setImmediate(resolve));
    },
    advance(ms) { now += ms; },
    async close(tabId, windowClosing = false) {
      if (!windowClosing) return chrome.tabs.remove(tabId);
      tabs.delete(tabId);
      removed(tabId, { isWindowClosing: true });
    },
  };
}

async function start(f, from = 1) {
  const response = await f.message("START_EXPORT", { format: "materials" }, from);
  assert.equal(response.accepted, true);
  assert.equal(response.operation.kind, "materials");
  return response.operation.id;
}
const open = (f, operationId, from = 1, payload = synthetic) =>
  f.message("OPEN_EXPORT_BUILDER", { format: "materials", operationId, payload }, from);
const release = (f, operationId, from = 1) => f.message("RELEASE_OPERATION", { operationId }, from);
const jobs = f => Object.keys(f.session).filter(key => key.startsWith("pegasoExportJob:"));

test("popup selection and floating sender reach the real collection dispatcher", async () => {
  const f = fixture({ missingTabUrl: true });
  assert.equal((await f.message("START_EXPORT", { format: "materials", sourceTabId: 2 }, f.popup)).accepted, false);
  assert.equal((await f.message("START_EXPORT", { format: "materials" }, { ...f.popup, url: extension + "other.html" })).accepted, false);
  assert.deepEqual(f.events, []);
  const operationId = await start(f, f.popup);
  assert.equal((await f.message("GET_OPERATION", {}, f.popup)).operation.id, operationId);
  assert.equal((await f.message("GET_OPERATION", {}, 2)).operation, null);
  assert.deepEqual(f.events, [["PEGASO_COLLECT_COURSE_MATERIALS", 1]]);
  assert.ok(!JSON.stringify(f.local).includes(operationId), "local notifications carry no operation ID");
  await release(f, operationId);
  const sameProfile = await start(f, 2);
  assert.notEqual(sameProfile, operationId);
  await release(f, sameProfile, 2);
  f.active(3);
  assert.equal((await f.message("START_EXPORT", { format: "materials" }, f.popup)).accepted, false);
  assert.notEqual(await start(f, { ...f.popup, incognito: undefined }), sameProfile);
});

test("wrong owner, frame, extension, partition, missing IDs and unsupported patches leave state untouched", async () => {
  const f = fixture();
  const operationId = await start(f);
  const old = structuredClone(f.session);
  const validPatch = { message: "Synthetic progress" };
  for (const [command, input, from, extra] of [
    ["UPDATE_OPERATION", { operationId, patch: validPatch }, 1, { id: "other-extension" }],
    ["RELEASE_OPERATION", { operationId }, 1, { frameId: 1 }],
    ["RELEASE_OPERATION", {}, 1],
    ["RELEASE_OPERATION", { operationId }, 2],
    ["CANCEL_EXPORT", { operationId }, 3],
    ["CANCEL_EXPORT", { operationId }, 4],
    ["OPEN_EXPORT_BUILDER", { operationId, format: "materials", payload: synthetic }, 2],
    ["UPDATE_OPERATION", { operationId, patch: { ...validPatch, sourceTabId: 2 } }, 1],
    ["UPDATE_OPERATION", { operationId, patch: { ...validPatch, phase: "building" } }, 1],
    ["UPDATE_OPERATION", { operationId, patch: { message: "a".repeat(1501) } }, 1],
  ]) assert.equal((await f.message(command, input, from, extra)).accepted, false, command);
  assert.deepEqual(f.session, old);
  assert.deepEqual(f.events, [["PEGASO_COLLECT_COURSE_MATERIALS", 1]]);
  assert.equal((await f.message("UPDATE_OPERATION", { operationId, patch: validPatch })).operation.message, validPatch.message);
});

test("obsolete reload and SPA visit cannot change the prior operation", async () => {
  for (const noDocumentId of [false, true]) {
    const f = fixture({ noDocumentId });
    const operationId = await start(f);
    const before = f.sender(1);
    const token = f.tabs.get(1).token;
    f.tabs.get(1).url = course + "/another";
    assert.equal((await release(f, operationId)).accepted, false);
    f.tab(1);
    assert.equal((await f.message("RELEASE_OPERATION", { operationId, documentToken: token }, before)).accepted, false);
    assert.equal(f.session[operationKey].id, operationId);
    assert.equal((await f.message("SOURCE_PAGE_READY", {})).accepted, true);
    assert.equal(f.session[operationKey], undefined);
    assert.notEqual(await start(f), operationId);
  }
});

test("handoff assigns one builder with one claim and preserves both format choices", async () => {
  const f = fixture();
  const operationId = await start(f);
  const [first, duplicate] = await Promise.all([open(f, operationId), open(f, operationId)]);
  assert.equal(first.accepted, true);
  assert.equal(duplicate.duplicate, true);
  const builderId = first.operation.builderTabId;
  assert.equal(f.events.filter(([type]) => type === "create").length, 1);
  f.tab(8, { url: f.tabs.get(builderId).url });
  assert.equal((await f.message("CLAIM_EXPORT_JOB", {}, 8)).accepted, false);
  assert.equal((await release(f, operationId)).accepted, false);
  const { job } = await f.message("CLAIM_EXPORT_JOB", {}, builderId);
  assert.equal(job.courseTitle, synthetic.courseTitle);
  assert.equal(f.session[jobs(f)[0]].payload, undefined);
  assert.equal((await f.message("CLAIM_EXPORT_JOB", {}, builderId)).accepted, false);
  assert.equal((await release(f, job.operationId, builderId)).accepted, true);

  for (const kind of ["pdf", "epub"]) {
    const build = await f.message("ACQUIRE_OPERATION", { kind }, builderId);
    assert.equal(build.operation.kind, kind);
    const buildId = build.operation.id;
    assert.equal((await f.message("BEGIN_BUILD", { operationId: buildId }, builderId)).accepted, true);
    assert.equal((await f.message("BEGIN_BUILD", { operationId: buildId }, builderId)).accepted, false);
    assert.equal((await f.message("VALIDATE_BUILD", { operationId: buildId }, builderId)).accepted, true);
    assert.equal((await f.message("INVALIDATE_MATERIAL_CACHE", { operationId: buildId, cacheKeys: ["unrelated"] }, builderId)).accepted, false);
    assert.equal((await f.message("INVALIDATE_MATERIAL_CACHE", { operationId: buildId, cacheKeys: ["synthetic:1"] }, builderId)).accepted, true);
    assert.equal((await f.message("COMMIT_BUILD", { operationId: buildId }, builderId)).accepted, true);
    assert.equal((await f.message("COMMIT_BUILD", { operationId: buildId }, builderId)).accepted, false);
    assert.equal((await release(f, buildId, builderId)).accepted, true);
  }

  f.tab(builderId, { url: f.tabs.get(builderId).url });
  assert.equal((await f.message("ACQUIRE_OPERATION", { kind: "pdf" }, builderId)).accepted, false);
  await f.close(builderId);
  await f.message("GET_OPERATION", {});
  assert.deepEqual(jobs(f), []);
});

test("failed create and failed navigation clean only their reservation", async () => {
  for (const failure of [{ create: true }, { update: true }]) {
    const f = fixture();
    f.session["pegasoExportJob:unrelated"] = { builder: { tabId: 400 } };
    const operationId = await start(f);
    f.fail(failure);
    assert.equal((await open(f, operationId)).accepted, false);
    assert.deepEqual(jobs(f), ["pegasoExportJob:unrelated"]);
    assert.equal(f.session[operationKey], undefined);
    assert.equal(f.events.filter(([type]) => type === "open").length, 0);
    f.fail({});
    const replacement = await start(f);
    assert.equal((await open(f, replacement)).accepted, true);
    assert.equal((await release(f, operationId)).accepted, false);
    assert.equal(f.session[operationKey].id, replacement);
  }
});

test("cancel fences handoff and a new export starts only after the collector releases", async () => {
  const f = fixture();
  const operationId = await start(f);
  assert.equal((await f.message("CANCEL_EXPORT", { operationId }, f.popup)).operation.phase, "stopping");
  assert.equal((await f.message("START_EXPORT", { format: "materials" })).accepted, false);
  assert.equal((await release(f, operationId)).accepted, true);
  assert.notEqual(await start(f), operationId);
});

test("worker restart preserves ownership and expiry denies publication without clearing active work", async () => {
  const f = fixture({ noDocumentId: true });
  const operationId = await start(f);
  const builderId = (await open(f, operationId)).operation.builderTabId;
  assert.equal((await f.message("CLAIM_EXPORT_JOB", {}, builderId)).accepted, true);
  const begin = await f.message("BEGIN_BUILD", { operationId }, builderId);
  assert.equal(begin.accepted, true);
  assert.equal(begin.until - f.session[operationKey].startedAt, 120000);
  f.boot();
  assert.equal((await f.message("BEGIN_BUILD", { operationId }, builderId)).accepted, false);
  assert.equal((await open(f, operationId)).duplicate, true);
  assert.equal((await f.message("VALIDATE_BUILD", { operationId }, builderId)).accepted, true);
  f.advance(120000);
  assert.equal((await f.message("VALIDATE_BUILD", { operationId }, builderId)).accepted, false);
  assert.equal((await f.message("START_EXPORT", { format: "materials" })).accepted, false);
  assert.equal(f.session[operationKey].id, operationId);
  await f.close(builderId);
  assert.notEqual(await start(f), operationId);
  assert.equal(f.events.filter(([type]) => type === "open").length, 1);
});

test("restart in opening clears the local reservation without redispatch", async () => {
  const f = fixture();
  const operationId = await start(f);
  const jobKey = "pegasoExportJob:interrupted";
  f.session[operationKey] = { ...f.session[operationKey], phase: "opening", jobKey };
  f.boot();
  assert.equal((await open(f, operationId)).accepted, false);
  assert.equal(f.session[operationKey].id, operationId);
  assert.notEqual(await start(f), operationId);
  assert.ok(!f.events.some(([type]) => type === "create"));
});

test("source loss fences the builder while its operation still exists", async () => {
  const f = fixture();
  const operationId = await start(f);
  const builderId = (await open(f, operationId)).operation.builderTabId;
  assert.equal((await f.message("CLAIM_EXPORT_JOB", {}, builderId)).accepted, true);
  await f.close(1);
  assert.equal((await f.message("VALIDATE_BUILD", { operationId }, builderId)).accepted, false);
  assert.equal((await f.message("START_EXPORT", { format: "materials" }, 2)).accepted, false);
  assert.equal(f.session[operationKey].id, operationId);
  assert.equal((await release(f, operationId, builderId)).accepted, true);
  assert.notEqual(await start(f, 2), operationId);
});

test("definitive rejection clears only the collecting operation and accepts a new collection", async () => {
  const f = fixture();
  const operationId = await start(f);
  assert.deepEqual(await open(f, operationId, 1, { ...synthetic, materials: [{}] }),
    { accepted: false, outcome: "invalid-collection" });
  assert.equal(f.session[operationKey], undefined);
  assert.deepEqual(jobs(f), []);
  assert.equal(f.events.filter(([type]) => type === "create").length, 0);
  const next = await start(f);
  assert.equal((await open(f, operationId)).accepted, false);
  assert.equal(f.session[operationKey].id, next);
  assert.equal((await open(f, next)).accepted, true);
});

test("cancel racing with the completed collection prevents builder opening", async () => {
  const f = fixture();
  const operationId = await start(f);
  await f.message("CANCEL_EXPORT", { operationId }, f.popup);
  assert.deepEqual(await open(f, operationId), { accepted: false, outcome: "collection-cancelled" });
  assert.equal(f.session[operationKey], undefined);
  assert.equal(f.events.some(([type]) => type === "create"), false);
});

test("an unverified builder close after navigation was attempted remains fenced", async () => {
  const f = fixture();
  const operationId = await start(f);
  f.fail({ update: true, remove: true });
  assert.deepEqual(await open(f, operationId), { accepted: false });
  assert.equal(f.session[operationKey].phase, "opening");
  f.boot();
  assert.equal((await f.message("START_EXPORT", { format: "materials" })).accepted, false);
  assert.equal((await f.message("CLAIM_EXPORT_JOB", {}, f.session[operationKey].builder.tabId)).accepted, false);
});

test("upgrade removes recognized retired local records and leaves unrelated and session state", async () => {
  const f = fixture();
  const legacyId = crypto.randomUUID();
  const legacyKey = "pegasoExportJob:" + crypto.randomUUID();
  const orphanKey = "pegasoExportJob:" + crypto.randomUUID();
  const unknownKey = "pegasoExportJob:" + crypto.randomUUID();
  const preserved = { preferences: { language: "en" }, commissionExams: [{ exam: 1 }],
    studywingAchievements: { earned: true }, studywingXp: 45, [unknownKey]: { unrelated: true },
    "pegasoExportJob:literal": { format: "pdf", operationId: legacyId, materials: [], courseTabId: 1 } };
  Object.assign(f.local, structuredClone(preserved), {
    [operationKey]: { id: legacyId, jobKey: legacyKey, sourceTabId: 1, kind: "materials",
      phase: "building", startedAt: Date.now() },
    [legacyKey]: { ...synthetic, format: "materials", operationId: legacyId, courseTabId: 1 },
    [orphanKey]: { format: "tests", operationId: crypto.randomUUID(), courseTabId: 2, tests: [] },
  });
  const active = await start(f);
  await f.install("install");
  assert.ok(f.local[legacyKey]);
  const notification = f.local.pegasoOperationChanged;
  await f.install("update");
  await f.install("update");
  assert.deepEqual(f.local, { ...preserved, pegasoOperationChanged: notification });
  assert.equal(f.session[operationKey].id, active);
  assert.deepEqual(jobs(f), []);
});

test("large material collections preserve optional metadata, order and missing rows", async () => {
  const f = fixture();
  const operationId = await start(f);
  const materials = Array.from({ length: 1200 }, (_, index) => ({
    ...synthetic.materials[0], chapter: "Ch " + (index + 1), section: index ? null : "Section",
    chapterTitle: index ? undefined : "Title", lessonNumber: index + 1, order: index, fromCache: true,
  }));
  const payload = { ...synthetic, materials, missing: [{ chapter: "Skipped", reason: "Unavailable", lessonNumber: 1201 }] };
  const response = await open(f, operationId, 1, payload);
  const claim = await f.message("CLAIM_EXPORT_JOB", {}, response.operation.builderTabId);
  assert.deepEqual(claim.job, { ...payload, operationId });
});

test("quiz handoff preserves images on questions and answers and nullable metadata", async () => {
  const f = fixture();
  const operationId = (await f.message("START_TEST_EXPORT", {})).operation.id;
  const images = Array.from({ length: 4 }, (_, i) => ({ url: "https://example.invalid/" + i, title: "" }));
  const question = { id_question: "1", question: "α", images, lessonTitle: "Lesson", paragraph: "",
    difficulty: null, correctPosition: null, answers: [{ id_answer: 1, answer: "β", images },
      { id_answer: 2, answer: "γ", images: [] }] };
  const payload = { courseTitle: "Synthetic quiz", tests: [{ chapter: "Quiz", section: null,
    lessonNumber: 1, order: 0, testId: 20, questions: [question] }], missing: [{ chapter: "Missing", reason: "Unavailable" }] };
  const response = await f.message("OPEN_EXPORT_BUILDER", { operationId, format: "tests", payload });
  assert.equal(response.accepted, true);
  assert.deepEqual((await f.message("CLAIM_EXPORT_JOB", {}, response.operation.builderTabId)).job,
    { ...payload, operationId });
});

test("collection limits reject the whole payload and explain the rejection", async () => {
  const material = synthetic.materials[0];
  for (const payload of [
    { ...synthetic, materials: Array.from({ length: 1201 }, () => material) },
    { ...synthetic, materials: [{ ...material, chapterTitle: "a".repeat(1501) }] },
    { ...synthetic, materials: [{ ...material, cacheKey: "a".repeat(257) }] },
    { ...synthetic, materials: Array.from({ length: 1200 }, () => ({ ...material, url: "a".repeat(1500) })) },
    { ...synthetic, missing: [{ chapter: "Missing", reason: "a".repeat(1501) }] },
  ]) {
    const f = fixture();
    assert.deepEqual(await open(f, await start(f), 1, payload), { accepted: false, outcome: "collection-limit" });
    assert.equal(f.session[operationKey], undefined);
    assert.deepEqual(jobs(f), []);
  }
});

const platformId = "pegaso";
const exam = { exam_id: 1, title_exam: "Synthetic exam", vote: 27, status: 1 };
const claim = (f, tab = 1) => f.message("COMMISSION_CHECK_CLAIM", { platformId, commissionGeneration: f.tabs.get(tab).commissionGeneration }, tab);
const observe = (f, leaseId, tab = 1, exams = [exam]) =>
  f.message("COMMISSION_PAYLOAD_STORE", { platformId, leaseId, exams }, tab);
const getObservation = (f, tab = 1) => f.message("COMMISSION_OBSERVATION_GET", {}, tab);

test("commission history requires opt-in and only the live top-level lease can update it", async () => {
  const f = fixture();
  f.local.commissionExams = [{ ...exam, title_exam: "Historical record" }];
  assert.equal((await claim(f)).accepted, false);
  assert.equal((await getObservation(f)).commissionExams, undefined);
  f.local.commissionCheckEnabled = true;
  assert.equal((await getObservation(f, f.popup)).commissionExams[0].title_exam, "Historical record");
  assert.equal((await f.message("COMMISSION_CHECK_CLAIM", { platformId }, 1, { frameId: 1 })).accepted, false);
  assert.equal((await f.message("COMMISSION_CHECK_CLAIM", { platformId: "utsr" })).accepted, false);
  assert.equal((await f.message("COMMISSION_CHECK_CLAIM", { platformId, commissionGeneration: crypto.randomUUID() })).accepted, false);
  assert.equal((await observe(f, crypto.randomUUID())).accepted, false);
  const grant = await claim(f);
  assert.equal(grant.accepted, true);
  assert.equal((await claim(f, 2)).nextCheckAt, grant.expiresAt);
  assert.equal((await observe(f, grant.leaseId, 2)).accepted, false);
  assert.equal((await observe(f, grant.leaseId, 1, Array(201).fill(exam))).accepted, false);
  const committed = await observe(f, grant.leaseId);
  assert.equal(committed.accepted, true);
  assert.equal((await observe(f, grant.leaseId)).accepted, false);
  assert.equal((await claim(f, 2)).nextCheckAt, committed.capturedAt + 600000);
  f.boot();
  f.advance(600001);
  assert.equal((await getObservation(f, f.popup)).commissionExams[0].title_exam, exam.title_exam);
  assert.equal((await claim(f, 2)).accepted, true);
  assert.deepEqual((await getObservation(f, 3)).commissionExams, []);
  assert.deepEqual((await getObservation(f, 4)).commissionExams, []);
  assert.equal(JSON.stringify(f.session).includes(exam.title_exam), false);
});

test("existing snapshots, update badges and sound survive upgrade and background restart", async () => {
  const f = fixture();
  const waiting = { ...exam, commission: "in attesa" };
  Object.assign(f.local, {
    commissionCheckEnabled: true,
    commissionExamTrackingInitialized: true,
    commissionExams: [waiting],
    commissionExamSnapshots: { 1: JSON.stringify(waiting) },
    commissionUnseenExamIds: [9],
    plumepilotPlayedSoundEvents: { "commission:legacy:42": 100 },
  });
  const unrelatedSoundHistory = structuredClone(f.local.plumepilotPlayedSoundEvents);
  await f.install("update");
  assert.deepEqual((await getObservation(f)).commissionUnseenExamIds, [9]);
  f.tab(6, { url: "https://example.invalid/" });
  f.active(6);
  assert.deepEqual((await getObservation(f, f.popup)).commissionExams, [waiting]);
  const accepted = { ...exam, commission: "accettato" };
  const lease = await claim(f);
  const updated = await observe(f, lease.leaseId, 1, [accepted]);
  assert.equal(updated.soundEventId, "commission:" + lease.leaseId);
  assert.deepEqual(f.local.plumepilotPlayedSoundEvents, unrelatedSoundHistory);
  f.boot();
  assert.deepEqual((await getObservation(f)).commissionUnseenExamIds, ["pegaso:1"]);
  assert.equal((await observe(f, lease.leaseId)).accepted, false);
  assert.equal((await f.message("COMMISSION_MARK_SEEN", {}, 1, { frameId: 1 })).accepted, false);
  assert.equal((await f.message("COMMISSION_MARK_SEEN", {}, f.popup)).accepted, true);
  const history = await getObservation(f);
  assert.deepEqual(history.commissionUnseenExamIds, []);
  assert.equal(history.commissionExams[0].commission, "accettato");
  f.advance(600001);
  assert.equal((await observe(f, (await claim(f)).leaseId, 1, [accepted])).soundEventId, null);
  f.advance(600001);
  const loaded = { ...accepted, result: "caricato-promosso" };
  assert.equal((await observe(f, (await claim(f)).leaseId, 1, [loaded])).soundEventId, null);
  assert.deepEqual((await getObservation(f)).commissionUnseenExamIds, ["pegaso:1"]);
  assert.equal((await getObservation(f)).commissionExams[0].result, loaded.result);
  assert.deepEqual(f.local.plumepilotPlayedSoundEvents, unrelatedSoundHistory);
});

test("rotation, expiry and explicit deletion fence late results and preserve separate histories", async () => {
  const f = fixture();
  f.local.commissionCheckEnabled = true;
  f.local.visualStyle = "gaming";
  f.local.commissionExamSnapshots = { synthetic: true };
  const old = await claim(f);
  f.tabs.get(1).commissionGeneration = crypto.randomUUID();
  assert.equal((await observe(f, old.leaseId)).accepted, false);
  const normal = await claim(f);
  const privateLease = await claim(f, 3);
  assert.equal((await observe(f, privateLease.leaseId, 3, [{ ...exam, title_exam: "Private exam" }])).accepted, true);
  assert.equal((await observe(f, (await claim(f, 4)).leaseId, 4, [{ ...exam, title_exam: "Container exam" }])).accepted, true);
  await f.message("CLEAR_COMMISSION_MEMORY_ALL_TABS", {}, f.popup);
  assert.equal((await observe(f, normal.leaseId)).accepted, false);
  assert.deepEqual((await getObservation(f)).commissionExams, []);
  assert.equal(f.local.commissionExamSnapshots, undefined);
  assert.equal(f.local.visualStyle, "gaming");
  assert.equal(f.local.commissionCheckEnabled, true);
  assert.equal(JSON.stringify(f.local).includes("Private exam"), false);
  f.boot();
  assert.equal((await getObservation(f, 3)).commissionExams[0].title_exam, "Private exam");
  assert.equal((await getObservation(f, 4)).commissionExams[0].title_exam, "Container exam");
  await f.close(3, true);
  await getObservation(f);
  assert.equal(Object.keys(f.session).some(key => key.startsWith("commissionHistory:")), false);
  const expired = await claim(f);
  f.advance(45001);
  assert.equal((await observe(f, expired.leaseId)).accepted, false);
  const valid = await claim(f);
  assert.equal((await observe(f, valid.leaseId)).accepted, true);
});

test("an academic context retirement fences an assigned builder without manufacturing a result", async () => {
  const f = fixture();
  const operationId = await start(f);
  const builderId = (await open(f, operationId)).operation.builderTabId;
  assert.equal((await f.message("CLAIM_EXPORT_JOB", {}, builderId)).accepted, true);
  const begun = await f.message("BEGIN_BUILD", { operationId }, builderId);
  assert.equal(begun.deadline - begun.until, 28 * 60 * 1000);
  assert.equal((await f.message("RENEW_BUILD", { operationId }, builderId)).accepted, false);
  for (let count = 0; count < 16; count++) {
    f.advance(60000);
    assert.equal((await f.message("RENEW_BUILD", { operationId }, builderId)).accepted, true);
  }
  assert.equal((await f.message("VALIDATE_BUILD", { operationId }, builderId)).accepted, true);
  f.tabs.get(1).academicGeneration = crypto.randomUUID();
  assert.equal((await f.message("VALIDATE_BUILD", { operationId }, builderId)).accepted, false);
  assert.equal(f.session[operationKey].id, operationId);
  assert.equal((await release(f, operationId, builderId)).accepted, true);
});

test("the aggregated history keeps distinct rows for identical exam IDs on different platforms", async () => {
  const f = fixture();
  f.local.commissionCheckEnabled = true;
  f.tab(5, { url: course.replace("pegaso.multiversity.click", "mercatorum.multiversity.click") });
  const a = await claim(f);
  const b = await f.message("COMMISSION_CHECK_CLAIM", { platformId: "mercatorum", commissionGeneration: f.tabs.get(5).commissionGeneration }, 5);
  assert.ok(a.accepted && b.accepted);
  assert.equal((await observe(f, a.leaseId)).accepted, true);
  assert.equal((await f.message("COMMISSION_PAYLOAD_STORE", {
    platformId: "mercatorum", leaseId: b.leaseId, exams: [{ ...exam, title_exam: "Second university" }],
  }, 5)).accepted, true);
  const history = (await getObservation(f, 5)).commissionExams;
  assert.deepEqual(history.map(row => [row.platformId, row.title_exam]),
    [["pegaso", exam.title_exam], ["mercatorum", "Second university"]]);
});

test("construction deadline does not slide and a claimed collection expires after three hours", async () => {
  const f = fixture();
  const operationId = await start(f);
  const builderId = (await open(f, operationId)).operation.builderTabId;
  assert.equal((await f.message("CLAIM_EXPORT_JOB", {}, builderId)).accepted, true);
  const initial = await f.message("BEGIN_BUILD", { operationId }, builderId);
  for (let count = 0; count < 29; count++) {
    f.advance(60000);
    const renewal = await f.message("RENEW_BUILD", { operationId }, builderId);
    assert.equal(renewal.accepted, true);
    assert.equal(renewal.deadline, initial.deadline);
  }
  assert.equal((await f.message("VALIDATE_BUILD", { operationId }, builderId)).accepted, true);
  f.advance(60000);
  assert.equal((await f.message("COMMIT_BUILD", { operationId }, builderId)).accepted, false);
  assert.equal(f.session[operationKey].id, operationId);
  await release(f, operationId, builderId);
  f.advance(150 * 60000);
  assert.equal((await f.message("ACQUIRE_OPERATION", { kind: "pdf" }, builderId)).accepted, false);
});
