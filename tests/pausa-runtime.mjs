import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// A small canvas/DOM smoke test catches runtime mistakes without relying on a
// browser installation. Manual playtesting still decides whether flight feels good.
function runGame(seasonal = false, reducedMotion = false) {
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
let frameTime = 0;
const celestialSamples = new Map();
const sleighSamples = new Map();
const renderedBackgrounds = new Set();
const hitboxOutlines = [];
const pencilPositions = [];
const canvasContext = new Proxy({}, {
  get(_target, property) {
    if (property === "strokeRect") return (...args) => hitboxOutlines.push(args);
    if (property === "drawImage") return (...args) => {
      if (args[0].url?.endsWith("/sleigh.png")) {
        assert.equal(sleighSamples.has(frameTime), false, "Only one sleigh may be drawn per frame");
        sleighSamples.set(frameTime, args.slice(1));
        return;
      }
      if (args[0].url?.match(/christmas\/(sun|moon)\.png$/)) {
        const [image, left, top, width, height] = args;
        celestialSamples.set(frameTime, [image.url, left + width / 2, top + height / 2]);
        return;
      }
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
  Image: class {
    complete = true;
    get naturalWidth() {
      if (this.url?.endsWith("/sleigh.png")) return 108;
      return this.url?.endsWith("/moon.png") ? 35 : this.url?.endsWith("/sun.png") ? 41 : 64;
    }
    get naturalHeight() { return this.url?.endsWith("/sleigh.png") ? 19 : this.naturalWidth; }
    set src(value) { this.url = value; }
  },
  matchMedia: query => ({ matches: reducedMotion && query.includes("reduced-motion"), addEventListener() {} }),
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
  local: { get(defaults, callback) { callback({ ...defaults, extensionTheme: "christmas", themePreference: "light" }); } },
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
  if (seasonal && now === 44_000) {
    storageChanged({ themePreference: { newValue: "light" } }, "local");
    assert.equal(sandbox.document.documentElement.dataset.theme, "light");
  }
  frameTime = now;
  const frame = nextFrame; assert.equal(typeof frame, "function"); frame(now);
}
assert.equal(element("card").children[0].textContent, "Ecco come è andata");
assert.deepEqual([...renderedBackgrounds], seasonal ? ["assets/christmas/winter-light.png", "assets/christmas/winter-dark.png"] : []);
if (seasonal) {
  assert.deepEqual(celestialSamples.get(0), ["assets/christmas/sun.png", 884, 94]);
  assert.equal(celestialSamples.get(2500)[0], "assets/christmas/moon.png");
  assert.deepEqual(celestialSamples.get(45_000), ["assets/christmas/sun.png", 488, 77]);
  assert.deepEqual(celestialSamples.get(90_050), ["assets/christmas/sun.png", 92, 94]);
} else {
  assert.equal(celestialSamples.size, 0);
}
assert.ok(pencilPositions.length > 10);
assert.ok(pencilPositions[5] < pencilPositions[0] - 50, "Pencil must travel left while rotating");
assert.ok(draws > 100, "Sprite render branch was not exercised");
assert.ok(hitboxOutlines.length > 100);
assert.equal(hitboxOutlines[0][2], 38);
assert.equal(hitboxOutlines[0][3], 44);
if (seasonal && !reducedMotion) {
  assert.equal(sleighSamples.has(32_000), false);
  assert.ok(sleighSamples.get(33_000)[0] > 744);
  assert.ok(sleighSamples.get(37_500)[0] < sleighSamples.get(33_000)[0]);
  assert.ok(sleighSamples.get(42_500)[0] < 0);
  assert.equal(sleighSamples.has(43_100), false);
} else {
  assert.equal(sleighSamples.size, 0);
}
return { outlines: hitboxOutlines, pencils: pencilPositions, draws,
  summary: element("card").children[1].innerHTML };
}
const original = runGame();
assert.deepEqual(runGame(true), original, "Environmental effects preserve gameplay results and collision geometry");
assert.deepEqual(runGame(true, true), original, "Reduced motion also preserves gameplay results and collision geometry");
console.log("Pausa? runtime smoke: original and Christmas cosmetics reach identical gameplay outcomes.");
