import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// A small canvas/DOM smoke test catches runtime mistakes without relying on a
// browser installation. Manual playtesting still decides whether flight feels good.
function runGame(seasonal = false) {
const elements = new Map();
const element = (id) => {
  if (!elements.has(id)) elements.set(id, {
    textContent: "", hidden: false, children: [], listeners: {},
    setAttribute() {}, replaceChildren(...children) { this.children = children; },
    append(...children) { this.children.push(...children); },
    addEventListener(type, fn) { this.listeners[type] = fn; },
  });
  return elements.get(id);
};
let draws = 0, nextFrame = null;
const renderedBackgrounds = new Set();
const hitboxOutlines = [];
const pencilPositions = [];
const canvasContext = new Proxy({}, {
  get(_target, property) {
    if (property === "strokeRect") return (...args) => hitboxOutlines.push(args);
    if (property === "drawImage") return (...args) => {
      if (args[0].url?.includes("assets/christmas/winter-")) {
        renderedBackgrounds.add(args[0].url);
        assert.deepEqual(args.slice(1), [0, 0, 960, 400]);
        return;
      }
      draws += 1;
      if (args[0].url?.endsWith("enemy-pencil.png")) pencilPositions.push(args[5]);
    };
    return () => {};
  },
  set() { return true; },
});
element("game").width = 960;
element("game").height = 400;
element("game").getContext = () => canvasContext;
const sandbox = {
  console,
  URLSearchParams,
  Image: class { complete = true; naturalWidth = 64; set src(value) { this.url = value; } },
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  localStorage: { getItem: () => null, setItem() {} },
  document: { documentElement: { dataset: {} }, getElementById: element,
    createElement: () => ({ textContent: "", children: [], listeners: {},
      addEventListener(type, fn) { this.listeners[type] = fn; },
      append(...children) { this.children.push(...children); },
    }), addEventListener() {} },
  window: { location: { search: "?hitbox=1" }, addEventListener() {}, close() {} },
  requestAnimationFrame: (fn) => { nextFrame = fn; },
};
let storageChanged;
if (seasonal) sandbox.chrome = { storage: {
  local: { get(defaults, callback) { callback({ ...defaults, visualStyle: "gaming", themePreference: "light" }); } },
  onChanged: { addListener(callback) { storageChanged = callback; } },
} };
sandbox.globalThis = sandbox;
runInNewContext(readFileSync(new URL("../theme-catalogue.js", import.meta.url), "utf8"), sandbox);
runInNewContext(readFileSync(new URL("../pausa/theme.js", import.meta.url), "utf8"), sandbox);
runInNewContext(readFileSync(new URL("../pausa/level.js", import.meta.url), "utf8"), sandbox);
runInNewContext(readFileSync(new URL("../pausa/game.js", import.meta.url), "utf8"), sandbox);
const start = element("card").children[2].children.find((button) => button.textContent === "Inizia");
assert.ok(start);
start.listeners.click();
for (let now = 0; now < 91_000; now += 50) {
  if (seasonal && now === 2500) {
    storageChanged({ extensionTheme: { newValue: "christmas" }, themePreference: { newValue: "dark" } }, "local");
    assert.equal(sandbox.document.documentElement.dataset.theme, "dark");
  }
  if (seasonal && now === 4000) {
    storageChanged({ themePreference: { newValue: "light" } }, "local");
    assert.equal(sandbox.document.documentElement.dataset.theme, "light");
  }
  const frame = nextFrame; assert.equal(typeof frame, "function"); frame(now);
}
assert.equal(element("card").children[0].textContent, "Ecco come è andata");
assert.deepEqual([...renderedBackgrounds], seasonal ? ["assets/christmas/winter-dark.png", "assets/christmas/winter-light.png"] : []);
assert.ok(pencilPositions.length > 10);
assert.ok(pencilPositions[5] < pencilPositions[0] - 50, "Pencil must travel left while rotating");
assert.ok(draws > 100, "Sprite render branch was not exercised");
assert.ok(hitboxOutlines.length > 100);
assert.equal(hitboxOutlines[0][2], 38);
assert.equal(hitboxOutlines[0][3], 44);
return { outlines: hitboxOutlines, pencils: pencilPositions, draws,
  summary: element("card").children[1].innerHTML };
}
assert.deepEqual(runGame(true), runGame(), "Cosmetic configuration preserves the deterministic gameplay outcome and collision geometry");
console.log("Pausa? runtime smoke: original and Christmas cosmetics reach identical gameplay outcomes.");
