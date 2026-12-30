import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const source = read("floating-menu.js");
const section = (start, end) => {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a, start);
  return source.slice(a, b);
};
const messages = {
  it: "Impossibile avviare l’operazione. Ricarica la pagina del corso e riprova.",
  en: "Could not start the operation. Reload the course page and try again.",
};

function fixture(lang, result, initial = null, statusResult = { accepted: true, operation: null }) {
  const calls = [], plays = [];
  const control = () => ({ dataset: {}, disabled: false, textContent: "", hidden: false, open: false, setAttribute() {} });
  const ui = Object.fromEntries([
    "turbo", "turboLabel", "objectives", "objectivesLabel", "materials", "materialsLabel",
    "testCollection", "testCollectionLabel", "findFirstIncomplete", "activeOperationBanner",
    "coursePanel", "status", "materialsSprite", "testCollectionSprite", "panel", "launcher",
    "recovery", "recoverySummary", "close", "dismissLastNotification",
    "lastNotification", "lastNotificationText", "lastNotificationTime",
  ].map(key => [key, control()]));
  ui.status.dataset.error = "false";
  let pendingCallback;
  const runtime = {
    id: "fixture-extension",
    sendMessage(message, callback) {
      calls.push(message);
      const reply = message.type === "PEGASO_GET_OPERATION" ? statusResult : result;
      if (reply === "throw") throw new Error("Extension context invalidated.");
      if (reply === "pending") { pendingCallback = callback; return; }
      queueMicrotask(() => {
        if (reply === "lastError") runtime.lastError = { message: "Receiving end does not exist." };
        if (reply === "invalidLastError") runtime.lastError = { message: "Extension context invalidated." };
        if (reply === "getter") Object.defineProperty(runtime, "lastError", {
          configurable: true, get() { throw new Error("Extension context invalidated."); },
        });
        callback(["lastError", "invalidLastError", "getter"].includes(reply) ? undefined : reply);
        delete runtime.lastError;
      });
    },
  };
  const window = {}; window.top = window;
  const context = vm.createContext({
    ui, host: { dataset: {} }, window, chrome: { runtime }, extensionId: runtime.id, settings: { pegasoActiveOperation: initial },
    placePanel() {}, lastNotification: null,
    menuUx: { updateExportBlockHint() {}, applyActionLayout() {}, operationProgressText: op => op.message },
    actionAnimations: { play: sprite => plays.push(sprite), operationChanged() {} },
    clearTimeout() {}, setTimeout() {}, feedbackTimer: null,
  });
  vm.runInContext(read("language.js") + "\n" + read("language-ui.js"), context);
  vm.runInContext(`
    PlumePilotLanguage.set(${JSON.stringify(lang)});
    const language = PlumePilotLanguage;
    const t = PlumePilotLanguage.translate;
    const localized = PlumePilotLanguage.text;
    globalThis[Symbol.for("studywing.bridge.instance")] = { operationDocument: "synthetic-proof" };
  `, context);
  vm.runInContext([
    section("  function floatingContextAvailable(", "  function claimFloatingAchievement("),
    section("  function operationLabel(", "  function showFloatingAchievementFeedback("),
    section("  function setFeedback(", "  function flameLevelForLimit("),
    section("  function renderOperation(", "  function formatExamDate("),
    section("  let exportRequestPending", "  function writeSetting("),
  ].join("\n"), context);
  context.renderOperation();
  return { context, ui, calls, plays, runtime, complete: reply => pendingCallback(reply) };
}

function assertRecovery(f, lang, invalidated) {
  assert.equal(f.ui.recovery.open, invalidated);
  assert.equal(f.ui.recovery.dataset.invalidated === "true", invalidated);
  assert.equal(f.ui.recoverySummary.hidden, invalidated);
  assert.equal(f.context.host.dataset.plumepilotRecoveryState === "invalidated", invalidated);
  if (!invalidated) {
    assert.equal(f.ui.status.textContent, messages[lang]);
    assert.equal(f.ui.status.dataset.error, "true");
  } else {
    assert.equal(f.ui.panel.hidden, false);
    assert.equal(f.context.settings.pegasoActiveOperation, null);
  }
}

for (const lang of ["it", "en"]) {
  for (const kind of ["materials", "tests"]) {
    const action = kind === "materials" ? "toggleMaterialsExport" : "toggleTestExport";
    const button = kind === "materials" ? "materials" : "testCollection";
    const startType = kind === "materials" ? "PEGASO_START_EXPORT" : "PEGASO_START_TEST_EXPORT";
    for (const [label, result] of [
      ["dispatcher denial", { accepted: false }], ["missing response", undefined],
      ["synchronous invalidation", "throw"], ["callback lastError", "lastError"],
      ["invalidated callback lastError", "invalidLastError"],
      ["invalidated callback getter", "getter"],
    ]) {
      test(`${lang}/${kind} start: ${label}`, async () => {
        const f = fixture(lang, result);
        await f.context[action]();
        assert.equal(f.ui[button].disabled, false);
        assert.equal(f.ui.activeOperationBanner.hidden, true);
        assertRecovery(f, lang, ["throw", "getter", "invalidLastError"].includes(result));
        assert.deepEqual(f.calls.map(m => m.type), [startType]);
        assert.equal(f.calls[0].documentToken, "synthetic-proof");
        assert.equal(f.calls[0].requestSource, "floating-menu");
        if (kind === "materials") assert.equal(f.calls[0].format, "materials");
        assert.equal(f.plays.length, 0);
      });
    }
    const collection = { id: "current", kind, phase: "collecting", message: "Active collection" };
    test(`${lang}/${kind}: existing operation remains authoritative`, async () => {
      const operation = { ...collection, phase: "building" };
      const f = fixture(lang, { accepted: false, operation });
      await f.context[action]();
      assert.equal(f.ui[button].disabled, true);
      assert.equal(f.ui.activeOperationBanner.hidden, false);
      assert.equal(f.ui.status.dataset.error, "false");
      assert.equal(f.plays.length, 0);
      assert.deepEqual(f.calls.map(m => m.type), [startType]);
    });
    test(`${lang}/${kind}: accepted start and normal status change`, async () => {
      const f = fixture(lang, { accepted: true, operation: collection }, null, { accepted: true, operation: collection });
      f.context.setFeedback(messages[lang], true);
      await f.context[action]();
      assert.deepEqual(f.calls.map(m => m.type), [startType]);
      assert.equal(f.plays.length, 1);
      await f.context.refreshOperation();
      assert.equal(f.ui.activeOperationBanner.hidden, false);
      assert.equal(f.ui[button].disabled, false);
      assert.equal(f.ui.status.dataset.error, "false");
    });
    for (const [label, result, expectedCalls] of [
      ["denial", { accepted: false }, ["PEGASO_CANCEL_EXPORT", "PEGASO_GET_OPERATION"]],
      ["invalidation", "throw", ["PEGASO_CANCEL_EXPORT"]],
      ["lastError", "lastError", ["PEGASO_CANCEL_EXPORT"]],
      ["invalidated lastError", "invalidLastError", ["PEGASO_CANCEL_EXPORT"]],
      ["missing response", undefined, ["PEGASO_CANCEL_EXPORT"]],
      ["invalidated callback getter", "getter", ["PEGASO_CANCEL_EXPORT"]],
    ]) {
      test(`${lang}/${kind} cancellation: ${label}`, async () => {
        const f = fixture(lang, result, collection, { accepted: false });
        await f.context[action]();
        assert.deepEqual(f.calls.map(m => m.type), expectedCalls);
        assert.equal(f.calls[0].operationId, collection.id);
        assert.equal(f.ui[button].disabled, false);
        assert.equal(f.ui.activeOperationBanner.hidden, true);
        assertRecovery(f, lang, ["throw", "getter", "invalidLastError"].includes(result));
        assert.equal(f.plays.length, 0);
      });
    }
    test(`${lang}/${kind}: cancellation denied but collection still active`, async () => {
      const f = fixture(lang, { accepted: false }, collection, { accepted: true, operation: collection });
      await f.context[action]();
      assert.equal(f.ui.activeOperationBanner.hidden, false);
      assert.equal(f.ui.status.textContent, messages[lang]);
      assert.deepEqual(f.calls.map(m => m.type), ["PEGASO_CANCEL_EXPORT", "PEGASO_GET_OPERATION"]);
    });
    test(`${lang}/${kind}: accepted cancellation unchanged`, async () => {
      const f = fixture(lang, { accepted: true }, collection);
      await f.context[action]();
      assert.deepEqual(f.calls.map(m => m.type), ["PEGASO_CANCEL_EXPORT"]);
      assert.equal(f.ui.status.dataset.error, "false");
      assert.equal(f.plays.length, 0);
    });
    test(`${lang}/${kind}: lost runtime ID before click prevents any submission`, async () => {
      const f = fixture(lang, { accepted: true });
      delete f.runtime.id;
      await f.context[action]();
      assertRecovery(f, lang, true);
      assert.equal(f.calls.length, 0);
      assert.equal(f.ui[button].disabled, false);
    });
    test(`${lang}/${kind}: pending callback never creates a false busy state or duplicates`, async () => {
      const f = fixture(lang, "pending");
      const pending = f.context[action]();
      assert.equal(f.ui[button].disabled, false);
      assert.equal(f.ui.activeOperationBanner.hidden, true);
      assert.equal(f.ui.status.textContent, "");
      await f.context[action]();
      assert.equal(f.calls.length, 1);
      delete f.runtime.id;
      await f.context[action]();
      assertRecovery(f, lang, true);
      assert.equal(f.calls.length, 1);
      // A late callback still cannot rearm the stale UI.
      f.complete({ accepted: false });
      await pending;
      assertRecovery(f, lang, true);
      assert.equal(f.calls.length, 1);
    });

  }
}

test("live click proceeds; invalidated click is blocked before the old action handler", () => {
  const f = fixture("it", { accepted: false });
  let blocked = 0;
  let stopped = 0;
  const event = element => ({
    composedPath: () => [element], preventDefault: () => blocked++, stopImmediatePropagation: () => stopped++,
  });
  f.context.guardFloatingContext(event(f.ui.materials));
  assert.equal(blocked, 0);
  delete f.runtime.id;
  f.context.guardFloatingContext(event(f.ui.materials));
  assert.equal(blocked, 1);
  assert.equal(stopped, 1);
  assertRecovery(f, "it", true);
  assert.equal(f.calls.length, 0);
  for (const nativeOrLocal of [f.ui.recovery, f.ui.dismissLastNotification, f.ui.close]) {
    f.context.guardFloatingContext(event(nativeOrLocal));
  }
  assert.equal(blocked, 1, "native recovery/dismissal and local close must not be prevented");
});

test("notification state follows the native disclosure without calling the runtime", () => {
  const f = fixture("it", null);
  f.context.lastNotification = { message: "Fixture", level: "info", createdAt: 1 };
  f.context.renderLastNotification();
  assert.equal(f.ui.lastNotification.open, true);
  assert.equal(f.ui.lastNotification.hidden, false);
  f.ui.lastNotification.open = false;
  f.context.onLastNotificationToggle({ currentTarget: f.ui.lastNotification });
  assert.equal(f.context.lastNotification, null);
  assert.equal(f.ui.lastNotification.hidden, true);
  f.context.lastNotification = { message: "Next", level: "success", createdAt: 2 };
  f.context.renderLastNotification();
  f.context.onLastNotificationToggle({ currentTarget: f.ui.lastNotification });
  assert.equal(f.ui.lastNotification.open, true);
  assert.equal(f.context.lastNotification.message, "Next");
  assert.equal(f.calls.length, 0);
});

test("native HTML fallback and notification dismissal do not require a click handler", () => {
  assert.match(source, /<details class="context-recovery"[^>]*>\s*<summary>Menu non risponde\?<\/summary>\s*<p>Impossibile avviare l’operazione\. Ricarica la pagina del corso e riprova\.<\/p>\s*<\/details>\s*<nav class="menu-tabs"/);
  assert.match(source, /\.context-recovery\[open\] ~ :is\(\.menu-tabs, \.ux-operation-banner, \.body\)/);
  assert.match(source, /<details class="last-notification"[^>]*>\s*<summary class="last-notification-dismiss"/);
  assert.match(source, /\.last-notification:not\(\[open\]\) \{ display: none !important; \}/);
  assert.doesNotMatch(source, /dismissLastNotification\.addEventListener\("click"/);
  assert.match(source, /host\.dataset\.plumepilotRecovery = "2"/);
  assert.match(read("language-ui.js"), /"Menu non risponde\?": "Menu not responding\?"/);
});
