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
  const control = () => ({ dataset: {}, disabled: false, textContent: "" });
  const ui = Object.fromEntries([
    "turbo", "turboLabel", "objectives", "objectivesLabel", "materials", "materialsLabel",
    "testCollection", "testCollectionLabel", "findFirstIncomplete", "activeOperationBanner",
    "coursePanel", "status", "materialsSprite", "testCollectionSprite",
  ].map(key => [key, control()]));
  const runtime = {
    sendMessage(message, callback) {
      calls.push(message);
      const reply = message.type === "PEGASO_GET_OPERATION" ? statusResult : result;
      if (reply === "throw") throw new Error("Extension context invalidated.");
      queueMicrotask(() => {
        if (reply === "lastError") runtime.lastError = { message: "Receiving end does not exist." };
        if (reply === "getter") Object.defineProperty(runtime, "lastError", {
          configurable: true, get() { throw new Error("Extension context invalidated."); },
        });
        callback(reply === "lastError" || reply === "getter" ? undefined : reply);
        delete runtime.lastError;
      });
    },
  };
  const window = {}; window.top = window;
  const context = vm.createContext({
    ui, window, chrome: { runtime }, settings: { pegasoActiveOperation: initial },
    menuUx: { updateExportBlockHint() {}, applyActionLayout() {}, operationProgressText: op => op.message },
    actionAnimations: { play: sprite => plays.push(sprite), operationChanged() {} },
    clearTimeout() {}, setTimeout() {}, feedbackTimer: null,
  });
  vm.runInContext(read("language.js") + "\n" + read("language-ui.js"), context);
  vm.runInContext(`
    PlumePilotLanguage.set(${JSON.stringify(lang)});
    const t = PlumePilotLanguage.translate;
    const localized = PlumePilotLanguage.text;
    globalThis[Symbol.for("studywing.bridge.instance")] = { operationDocument: "synthetic-proof" };
  `, context);
  vm.runInContext([
    section("  function runtimeMessage(", "  function claimFloatingAchievement("),
    section("  function operationLabel(", "  function showFloatingAchievementFeedback("),
    section("  function setFeedback(", "  function formatNotificationTime("),
    section("  function renderOperation(", "  function formatExamDate("),
    section("  async function requestExport(", "  function writeSetting("),
  ].join("\n"), context);
  context.renderOperation();
  return { context, ui, calls, plays };
}

for (const lang of ["it", "en"]) {
  for (const kind of ["materials", "tests"]) {
    const action = kind === "materials" ? "toggleMaterialsExport" : "toggleTestExport";
    const button = kind === "materials" ? "materials" : "testCollection";
    const startType = kind === "materials" ? "PEGASO_START_EXPORT" : "PEGASO_START_TEST_EXPORT";
    for (const [label, result] of [
      ["dispatcher denial", { accepted: false }], ["missing response", undefined],
      ["synchronous invalidation", "throw"], ["callback lastError", "lastError"],
      ["invalidated callback getter", "getter"],
    ]) {
      test(`${lang}/${kind} start: ${label}`, async () => {
        const f = fixture(lang, result);
        await f.context[action]();
        assert.equal(f.ui[button].disabled, false);
        assert.equal(f.ui.activeOperationBanner.hidden, true);
        assert.equal(f.ui.status.textContent, messages[lang]);
        assert.equal(f.ui.status.dataset.error, "true");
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
        assert.equal(f.ui.status.textContent, messages[lang]);
        assert.equal(f.ui.status.dataset.error, "true");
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
  }
}
