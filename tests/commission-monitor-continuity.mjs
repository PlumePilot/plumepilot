import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const interceptorSource = read("commission-interceptor.js");
const bridgeSource = read("bridge.js");
const commissionSource = read("commission-state.js");
const backgroundSource = commissionSource + "\n" + read("background.js");
const api = "https://lms-api.prod.pegaso.multiversity.click";
const target = api + "/student/exam-online/exams-list-done";
const minute = 60_000;
const drain = () => new Promise(resolve => setImmediate(resolve));

function fixture({ firefox = false } = {}) {
  let now = 1_000_000;
  let backgroundListener, backgroundUpdated;
  const local = {}, session = {}, tabs = new Map(), timers = new Map();
  const storageListeners = [];
  const requests = [], signals = [], commands = [];
  const clock = {
    Date: class extends Date { static now() { return now; } },
    setTimeout(callback, delay) {
      const timer = {};
      timers.set(timer, { time: now + delay, callback });
      return timer;
    },
    clearTimeout(timer) { timers.delete(timer); },
  };
  async function advance(ms) {
    await drain();
    const end = now + ms;
    for (;;) {
      const next = [...timers].filter(([, timer]) => timer.time <= end).sort((a, b) => a[1].time - b[1].time)[0];
      if (!next) break;
      const [id, timer] = next;
      timers.delete(id);
      now = timer.time;
      timer.callback();
      await drain();
    }
    now = end;
    await drain();
  }
  function storage(values, emit) {
    return {
      async get(keys, done) {
        const data = keys == null ? values : Object.fromEntries(
          (typeof keys === "string" ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys))
            .map(key => [key, values[key] ?? (typeof keys === "object" ? keys[key] : undefined)]));
        const result = structuredClone(data);
        if (done) queueMicrotask(() => done(result));
        return result;
      },
      async set(update, done) {
        const changes = {};
        for (const [key, value] of Object.entries(update)) {
          if (values[key] === value) continue;
          changes[key] = { oldValue: values[key], newValue: value };
          values[key] = structuredClone(value);
        }
        if (emit && Object.keys(changes).length) {
          queueMicrotask(() => {
            signals.push(...Object.keys(changes));
            for (const listener of storageListeners) listener(changes, "local");
          });
        }
        done?.();
      },
      async remove(keys) { for (const key of [keys].flat()) delete values[key]; },
    };
  }
  const extension = "chrome-extension://fixture/";
  const chrome = {
    runtime: { id: "fixture", getURL: path => extension + path, getManifest: () => ({ version: "2.37.0" }),
      onMessage: { addListener(callback) { backgroundListener = callback; } }, onInstalled: { addListener() {} } },
    storage: { local: storage(local, true), session: storage(session, false),
      onChanged: { addListener(callback) { storageListeners.push(callback); } } },
    tabs: {
      onRemoved: { addListener() {} }, onUpdated: { addListener(callback) { backgroundUpdated = callback; } },
      async get(id) { return tabs.get(id)?.metadata; },
      async query(options, done) {
        const results = [...tabs.values()].slice(0, options?.active ? 1 : undefined).map(tab => tab.metadata);
        done?.(results);
        return results;
      },
      sendMessage(id, message, target, respond) {
        const tab = tabs.get(id);
        if (!tab || (target.documentId && target.documentId !== tab.documentId)) return respond();
        tab.listener(message, { id: "fixture" }, respond);
      },
    },
  };
  vm.runInNewContext(backgroundSource, { chrome, crypto, URL, console, ...clock });
  const reply = (message, sender) => new Promise(resolve => {
    if (!backgroundListener(message, sender, resolve)) resolve();
  });
  const observe = () => reply({ type: "PEGASO_COMMISSION_OBSERVATION_GET", popupWindowId: 1, popupIncognito: false },
    { id: "fixture", url: extension + "popup.html", incognito: false });
  let response = () => ({ status: 200, commission: "in attesa" });
  let dropResult = false;
  let dropReady = false;
  let holdClaimReply;

  function page(id, path = "/home") {
    const location = new URL("https://lms.pegaso.multiversity.click" + path);
    let listener;
    const metadata = { id, windowId: 1, incognito: false, url: location.href };
    const documentId = "fixture-document-" + id;
    tabs.set(id, { metadata, documentId, get listener() { return listener; } });
    const window = new EventTarget(), document = new EventTarget();
    document.visibilityState = "visible";
    Object.assign(window, {
      top: window, location, navigation: firefox ? undefined : new EventTarget(),
      postMessage(data) {
        if (dropReady && data.type === "STUDYWING_COMMISSION_AUTH_AVAILABLE") {
          dropReady = false;
          return;
        }
        if (dropResult && data.type === "STUDYWING_COMMISSION_EXAMS_RESPONSE") {
          dropResult = false;
          return;
        }
        queueMicrotask(() => {
          const message = new Event("message");
          Object.assign(message, { source: window, data });
          window.dispatchEvent(message);
        });
      },
      async fetch(url, options) {
        if (url !== target) {
          assert.ok(url.startsWith(api + "/"));
          const status = options?.deferredStatus ? await options.deferredStatus : options?.status ?? 200;
          return { ok: status >= 200 && status < 300, status, url };
        }
        assert.equal(options?.method, "GET");
        requests.push({ time: now, id, signal: options.signal });
        const outcome = await response();
        return {
          ok: outcome.status === 200, status: outcome.status, url,
          json: async () => ({ code: outcome.status, data: [{ exam_id: 1, title_exam: "Synthetic exam",
            date_exam: "2026-03-04", commission: outcome.commission }] }),
        };
      },
    });
    const runtime = {
      ...chrome.runtime,
      onMessage: { addListener(callback) { listener = callback; } },
      sendMessage(message, callback) {
        commands.push(message.type);
        const sender = { id: "fixture", frameId: 0, url: location.href, tab: { ...metadata },
          ...(!firefox && { documentId }) };
        const held = message.type === "PEGASO_COMMISSION_CHECK_CLAIM" ? holdClaimReply : null;
        if (held) holdClaimReply = undefined;
        void reply(message, sender).then(async response => {
          if (held) {
            held.claimed.resolve(response);
            await held.resume.promise;
          }
          callback?.(response);
        });
      },
    };
    class XMLHttpRequest extends EventTarget {
      open(_method, url) { this.responseURL = url; }
      setRequestHeader() {}
      send() { this.status ??= 200; this.dispatchEvent(new Event("loadend")); }
    }
    const context = { window, document, location, chrome: { ...chrome, runtime }, crypto, URL, Headers,
      AbortController, XMLHttpRequest, console, ...clock };
    vm.runInNewContext([commissionSource, interceptorSource, bridgeSource].join("\n"), context);
    return {
      async authenticate(value = "synthetic-session", status = 200) {
        await window.fetch(api + "/student/profile", { headers: { authorization: "Bearer " + value }, status });
        await drain();
      },
      async authenticateXhr(status = 200, bearer = "synthetic-session", path = "/student/profile") {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", api + path);
        if (bearer) xhr.setRequestHeader("Authorization", "Bearer " + bearer);
        xhr.status = status;
        xhr.send();
        await drain();
      },
      async tell(status = 200) { await window.fetch(api + "/tell", { status }); await drain(); },
      pendingAuthentication(deferredStatus) {
        return window.fetch(api + "/student/profile", {
          headers: { authorization: "Bearer synthetic-session" }, deferredStatus,
        });
      },
      async navigate(path) {
        location.pathname = path;
        metadata.url = location.href;
        backgroundUpdated(id, { url: location.href });
        if (window.navigation) window.navigation.dispatchEvent(new Event("currententrychange"));
        else window.dispatchEvent(new Event("popstate"));
        await drain();
      },
      async visible(visible) {
        document.visibilityState = visible ? "visible" : "hidden";
        document.dispatchEvent(new Event("visibilitychange"));
        await drain();
      },
    };
  }
  return { page, local, requests, signals, commands, advance, observe, now: () => now,
    setResponse(fn) { response = fn; },
    dropNextResult() { dropResult = true; },
    dropNextReady() { dropReady = true; },
    holdNextClaim() {
      const claimed = Promise.withResolvers(), resume = Promise.withResolvers();
      holdClaimReply = { claimed, resume };
      return { claimed: claimed.promise, resume: resume.resolve };
    },
    async enabled(value) { await chrome.storage.local.set({ commissionCheckEnabled: value }); await advance(0); },
    async interval(value) { await chrome.storage.local.set({ commissionCheckInterval: value }); await advance(0); },
  };
}

for (const firefox of [false, true]) {
  test(`visible session continuity and committed 10-minute observations (${firefox ? "no documentId / XHR" : "documentId / Fetch"})`, async () => {
    const f = fixture({ firefox }), source = f.page(1);
    if (firefox) await source.authenticateXhr();
    else await source.authenticate();
    await f.enabled(true);
    assert.deepEqual(f.requests.map(r => r.time), [1_000_000]);
    assert.equal((await f.observe()).commissionExams[0].title_exam, "Synthetic exam");
    await source.navigate("/videolezioni/course-one");
    await f.advance(5 * minute);
    await source.navigate("/videolezioni/course-two");
    f.setResponse(() => ({ status: 200, commission: "accettato" }));
    await f.advance(5 * minute + 250);
    assert.deepEqual((await f.observe()).commissionUnseenExamIds, ["pegaso:1"]);
    assert.ok(f.commands.includes("STUDYWING_SOUND_EVENT"));
    await f.advance(10 * minute + 250);
    assert.deepEqual(f.requests.map(r => r.time - 1_000_000), [0, 600250, 1200500]);
    assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
    assert.ok(f.signals.includes("commissionObservationChanged"));
  });
}

test("a fresh home without authenticated traffic takes no lease and wakes on successful authentication", async () => {
  const f = fixture(), source = f.page(1);
  await f.enabled(true);
  await f.advance(3 * minute);
  await source.tell();
  assert.equal(f.requests.length, 0);
  assert.equal(f.commands.filter(type => type === "PEGASO_COMMISSION_CHECK_CLAIM").length, 0);
  assert.equal((await f.observe()).commissionExamsCapturedAt, null);
  await source.authenticate("unavailable", 401);
  assert.equal(f.requests.length, 0);
  await source.authenticate();
  await f.advance(0);
  assert.equal(f.requests.length, 1);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});

test("hidden tabs resume without duplicate requests and re-enabling bypasses recent history once", async () => {
  const f = fixture(), primary = f.page(1), other = f.page(2);
  await primary.authenticate();
  await other.authenticate();
  await primary.visible(false);
  await other.visible(false);
  await f.enabled(true);
  await f.advance(12 * minute);
  assert.equal(f.requests.length, 0);
  await primary.visible(true);
  await other.visible(true);
  await f.advance(0);
  assert.equal(f.requests.length, 1);
  await f.enabled(false);
  await f.advance(2 * minute);
  await f.enabled(true);
  assert.equal(f.requests.length, 2);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});

test("transient failure retries and unauthorized responses wait for a new session", async () => {
  const f = fixture(), source = f.page(1);
  await source.authenticate();
  f.setResponse(() => ({ status: 500 }));
  await f.enabled(true);
  assert.equal(f.requests.length, 1);
  assert.equal((await f.observe()).commissionExamsCapturedAt, null);
  f.setResponse(() => ({ status: 403 }));
  await f.advance(minute);
  assert.equal(f.requests.length, 2);
  await f.advance(2 * minute);
  assert.equal(f.requests.length, 2);
  f.setResponse(() => ({ status: 200, commission: "accettato" }));
  await source.authenticate("rotated-session");
  await f.advance(0);
  assert.equal(f.requests.length, 3);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
  await source.navigate("/logout");
  await f.advance(11 * minute);
  assert.equal(f.requests.length, 3);
});

test("disabling while an API request is pending aborts transport and keeps late data out of history", async () => {
  const f = fixture(), source = f.page(1);
  await source.authenticate();
  const late = Promise.withResolvers();
  f.setResponse(() => late.promise);
  await f.enabled(true);
  assert.equal(f.requests.length, 1);
  await f.enabled(false);
  assert.equal(f.requests[0].signal.aborted, true);
  late.resolve({ status: 200, commission: "accettato" });
  await f.advance(0);
  assert.equal(f.local.commissionExamsCapturedAt, undefined);
});


test("a lost response retries only after lease expiry and commits the replacement result", async () => {
  const f = fixture(), source = f.page(1);
  await source.authenticate();
  f.dropNextResult();
  await f.enabled(true);
  await f.advance(45_000);
  assert.equal(f.requests.length, 1);
  assert.equal((await f.observe()).commissionExamsCapturedAt, null);
  await f.advance(500);
  assert.equal(f.requests.length, 2);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});

test("idle retention expires and session rotation fences a pending response", async () => {
  const f = fixture(), source = f.page(1);
  await source.authenticate();
  await f.advance(15 * minute);
  await f.enabled(true);
  assert.equal(f.requests.length, 0);
  const old = Promise.withResolvers();
  f.setResponse(() => old.promise);
  await source.authenticate();
  await f.advance(0);
  assert.equal(f.requests.length, 1);
  f.setResponse(() => ({ status: 200, commission: "accettato" }));
  await source.authenticate("replacement");
  await f.advance(0);
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[0].signal.aborted, true);
  old.resolve({ status: 200, commission: "in attesa" });
  await f.advance(0);
  assert.equal((await f.observe()).commissionExams[0].commission, "accettato");
});


test("home visibility restores ready authorization even if the readiness event was missed", async () => {
  const f = fixture({ firefox: true }), home = f.page(1);
  await f.enabled(true);
  await f.advance(minute);
  await home.visible(false);
  f.dropNextReady();
  await home.authenticateXhr();
  await home.visible(true);
  await f.advance(0);
  assert.equal(f.requests.length, 1);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
  await f.advance(10 * minute + 250);
  assert.equal(f.requests.length, 2);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});

test("returning home in the same document can re-enable monitoring with existing authorization", async () => {
  const f = fixture(), source = f.page(1, "/videolezioni/course-one");
  await source.authenticate();
  await f.enabled(true);
  assert.equal(f.requests.length, 1);
  await f.enabled(false);
  await source.navigate("/home");
  await source.tell();
  await f.advance(2 * minute);
  await f.enabled(true);
  assert.equal(f.requests.length, 2);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});

test("a fresh home document does not borrow authorization from another tab", async () => {
  const f = fixture(), old = f.page(1, "/videolezioni/course-one");
  await old.authenticate();
  await old.visible(false);
  const home = f.page(2);
  await home.tell();
  await f.enabled(true);
  assert.equal(f.requests.length, 0);
  assert.equal((await f.observe()).commissionExamsCapturedAt, null);
  await home.authenticate();
  await f.advance(0);
  assert.deepEqual(f.requests.map(({ id }) => id), [2]);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});

test("home visibility after idle expiration waits for fresh authorization and then restores cadence", async () => {
  const f = fixture(), home = f.page(1);
  await home.authenticate();
  await f.enabled(true);
  const first = (await f.observe()).commissionExamsCapturedAt;
  await home.visible(false);
  await f.advance(16 * minute);
  await home.visible(true);
  await home.tell();
  await f.advance(0);
  assert.equal(f.requests.length, 1);
  assert.equal((await f.observe()).commissionExamsCapturedAt, first);
  await home.authenticate();
  await f.advance(0);
  assert.equal(f.requests.length, 2);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
  await f.advance(10 * minute + 250);
  assert.equal(f.requests.length, 3);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});

test("authorization returning during a pending claim starts a new check without using the obsolete lease", async () => {
  const f = fixture(), home = f.page(1);
  await home.authenticate();
  const hold = f.holdNextClaim();
  await f.enabled(true);
  await hold.claimed;
  assert.equal(f.requests.length, 0);
  await home.authenticate("replacement");
  await f.advance(0);
  assert.equal(f.requests.length, 0);
  hold.resume();
  await f.advance(0);
  assert.equal(f.requests.length, 1);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});


for (const firefox of [false, true]) {
  const format = firefox ? "XHR" : "Fetch";
  test(`fresh Home can use observed authorization when another resource answers 403 (${format})`, async () => {
    const f = fixture({ firefox }), home = f.page(1);
    await f.enabled(true);
    if (firefox) await home.authenticateXhr(403);
    else await home.authenticate("synthetic-session", 403);
    await f.advance(0);
    assert.deepEqual(f.requests.map(({ time }) => time), [f.now()]);
    assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
  });

  test(`headerless Home failures must not erase the session observed on a course (${format})`, async () => {
    const f = fixture({ firefox }), source = f.page(1, "/videolezioni/course-one");
    if (firefox) await source.authenticateXhr();
    else await source.authenticate();
    await source.navigate("/home");
    if (firefox) {
      await source.authenticateXhr(401, null, "/tell");
      await source.authenticateXhr(403, null, "/tell");
    } else {
      await source.tell(401);
      await source.tell(403);
    }
    await f.enabled(true);
    assert.equal(f.requests.length, 1);
    assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
    await f.enabled(false);
    await f.advance(2 * minute);
    await f.enabled(true);
    assert.equal(f.requests.length, 2);
    assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
    await f.advance(10 * minute + 250);
    await f.advance(10 * minute + 250);
    assert.equal(f.requests.length, 4);
    assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
  });
}

test("a late current-session 401 aborts the commission request and fences its result", async () => {
  const f = fixture(), home = f.page(1);
  const provider = Promise.withResolvers(), exam = Promise.withResolvers();
  const authenticated = home.pendingAuthentication(provider.promise);
  f.setResponse(() => exam.promise);
  await f.enabled(true);
  assert.equal(f.requests.length, 1);
  provider.resolve(401);
  await authenticated;
  await f.advance(0);
  assert.equal(f.requests[0].signal.aborted, true);
  exam.resolve({ status: 200, commission: "accettato" });
  await f.advance(12 * minute);
  assert.equal(f.requests.length, 1);
  assert.equal((await f.observe()).commissionExamsCapturedAt, null);
});

test("a late 401 from an earlier credential cannot revoke the replacement", async () => {
  const f = fixture(), home = f.page(1);
  const provider = Promise.withResolvers();
  const previous = home.pendingAuthentication(provider.promise);
  await home.authenticate("replacement");
  provider.resolve(401);
  await previous;
  await f.enabled(true);
  assert.equal(f.requests.length, 1);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});


test("the shared interval uses a ten-minute default for missing and invalid preferences", async () => {
  const box = {};
  vm.runInNewContext(commissionSource, box);
  const { normalizeCheckInterval, checkIntervalMs } = box.StudyWingCommissionState;
  assert.equal(checkIntervalMs(5), 300_000);
  for (const invalid of [undefined, null, "5", NaN, -5, 0, 7, true, {}, 10.5])
    assert.equal(normalizeCheckInterval(invalid), 10);

  const f = fixture(), source = f.page(1);
  await f.interval(5);
  await source.authenticate();
  await f.enabled(true);
  await f.advance(4 * minute);
  await f.interval(7);
  await f.advance(5 * minute);
  assert.equal(f.requests.length, 1);
  await f.advance(minute + 250);
  assert.deepEqual(f.requests.map(({ time }) => time - 1_000_000), [0, 600250]);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});

test("five-minute preference yields three committed checks and stays saved while disabled", async () => {
  const f = fixture();
  await f.interval(5);
  const source = f.page(1);
  await source.authenticate();
  await f.advance(0);
  assert.equal(f.requests.length, 0);
  assert.equal(f.local.commissionCheckInterval, 5);
  await f.enabled(true);
  const first = f.now();
  await f.advance(5 * minute + 250);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
  await f.advance(5 * minute + 250);
  assert.deepEqual(f.requests.map(({ time }) => time - first), [0, 300250, 600500]);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
  await f.enabled(false);
  assert.equal(f.local.commissionCheckInterval, 5);
});

test("shortening and lengthening the interval recalculate from the last result", async () => {
  const f = fixture(), source = f.page(1);
  await source.authenticate();
  await f.enabled(true);
  const first = f.now();
  await f.advance(2 * minute);
  await f.interval(5);
  await f.advance(3 * minute + 250);
  assert.deepEqual(f.requests.map(({ time }) => time - first), [0, 300250]);
  const second = f.now();
  await f.advance(4 * minute);
  await f.interval(10);
  await f.advance(5 * minute);
  assert.equal(f.requests.length, 2);
  await f.advance(minute + 250);
  assert.equal(f.requests[2].time, second + 600250);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});

test("an overdue shorter interval starts one request across visible tabs", async () => {
  const f = fixture(), first = f.page(1), other = f.page(2);
  await first.authenticate();
  await other.authenticate();
  await f.enabled(true);
  await f.advance(6 * minute);
  const pending = Promise.withResolvers();
  f.setResponse(() => pending.promise);
  await f.interval(5);
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[1].time, f.now());
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.requests[0].time);
  pending.resolve({ status: 200, commission: "accettato" });
  await f.advance(0);
  assert.equal(f.requests.length, 2);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});

test("an interval change leaves an active request running and applies to its next check", async () => {
  const f = fixture(), source = f.page(1);
  await source.authenticate();
  const pending = Promise.withResolvers();
  f.setResponse(() => pending.promise);
  await f.enabled(true);
  assert.equal(f.requests.length, 1);
  await f.interval(5);
  assert.equal(f.requests[0].signal.aborted, false);
  assert.equal(f.requests.length, 1);
  await f.advance(10_000);
  pending.resolve({ status: 200, commission: "accettato" });
  await f.advance(0);
  const capturedAt = f.now();
  assert.equal((await f.observe()).commissionExamsCapturedAt, capturedAt);
  await f.advance(5 * minute + 250);
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[1].time, capturedAt + 300250);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});

test("explicit reactivation respects the one-minute minimum at either interval", async () => {
  const f = fixture(), source = f.page(1);
  await source.authenticate();
  await f.enabled(true);
  const first = f.now();
  await f.advance(20_000);
  await f.enabled(false);
  await f.interval(5);
  await f.advance(10_000);
  assert.equal(f.requests.length, 1);
  await f.enabled(true);
  assert.equal(f.requests.length, 1);
  await f.advance(30_000 + 250);
  assert.deepEqual(f.requests.map(({ time }) => time - first), [0, 60250]);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});


test("an interval change ignores a pending throttle response calculated for the old interval", async () => {
  const f = fixture(), source = f.page(1);
  await f.interval(5);
  await source.authenticate();
  await f.enabled(true);
  const capturedAt = f.now();
  await f.advance(2 * minute);
  const held = f.holdNextClaim();
  await f.interval(10);
  const previous = await held.claimed;
  assert.equal(previous.accepted, false);
  assert.equal(previous.nextCheckAt, capturedAt + 10 * minute);
  await f.interval(5);
  held.resume();
  await f.advance(3 * minute + 250);
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[1].time, capturedAt + 300250);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});


test("returning to the same preference still refreshes a claim calculated during a change", async () => {
  const f = fixture(), source = f.page(1);
  await source.authenticate();
  await f.enabled(true);
  await f.advance(minute);
  const held = f.holdNextClaim();
  await f.interval(5);
  assert.equal((await held.claimed).accepted, false);
  await f.interval(10);
  await f.interval(5);
  const count = f.commands.filter(type => type === "PEGASO_COMMISSION_CHECK_CLAIM").length;
  held.resume();
  await f.advance(0);
  assert.equal(f.commands.filter(type => type === "PEGASO_COMMISSION_CHECK_CLAIM").length, count + 1);
  assert.equal(f.requests.length, 1);
  await f.advance(4 * minute + 250);
  assert.equal(f.requests.length, 2);
  assert.equal((await f.observe()).commissionExamsCapturedAt, f.now());
});
