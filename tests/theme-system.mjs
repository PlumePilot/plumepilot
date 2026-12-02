import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const context = vm.createContext({});
vm.runInContext(read("theme-catalogue.js"), context);
vm.runInContext(read("achievements.js"), context);
const themes = context.PlumePilotThemes;
const achievements = context.StudyWingAchievements;
for (const definition of themes.THEMES) assert.equal(themes.isAvailable(definition, null), true);
assert.equal(themes.THEMES.length, 2, "Only complete Standard/Gaming definitions are shipped");
const state = { totalExp: 75, unlockedCosmeticIds: ["bar:parchment"] };
const before = JSON.stringify(state);
for (const set of achievements.REWARD_SETS) {
  for (const kind of ["bar", "launcher"]) {
    assert.equal(themes.rewardAvailable(set, kind, state), state.totalExp >= set[`${kind}Threshold`]);
  }
}
assert.equal(themes.rewardAvailable(achievements.REWARD_SETS[1], "bar", { totalExp: 0, unlockedCosmeticIds: ["bar:parchment"] }), true);
assert.equal(achievements.normalizeCosmetics({ barStyle: "parchment", launcherStyle: "demon" }, state).barStyle, "parchment");
assert.equal(achievements.normalizeCosmetics({ barStyle: "parchment", launcherStyle: "demon" }, state).launcherStyle, "arcane");
const seasonal = { id: "synthetic-seasonal", style: "standard", availability: "free", variants: {
  light: { pausa: { assets: { plume: "assets/test-light.png" }, palette: { sky: "#ffffff" } } },
  dark: { pausa: { assets: { plume: "assets/test-dark.png" }, background: "assets/missing.png" } },
} };
const catalogue = [...themes.THEMES, seasonal];
for (const appearance of ["light", "dark"]) {
  const active = themes.resolve({ extensionTheme: seasonal.id, themePreference: appearance, studywingAchievements: state }, false, catalogue);
  assert.equal(active.id, seasonal.id);
  assert.equal(active.appearance, appearance);
  assert.equal(active.cosmetics.assets.plume, `assets/test-${appearance}.png`);
}
assert.equal(JSON.stringify(state), before, "Free theme resolution preserves progression exactly");
assert.equal(themes.resolve({ extensionTheme: "unknown", visualStyle: "gaming", themePreference: "invalid" }, true).id, "gaming");
assert.equal(themes.resolve({ themePreference: "invalid", visualStyle: "invalid" }, true).appearance, "dark");
assert.equal(themes.resolve({ extensionTheme: "locked" }, false, [...catalogue, { id: "locked", availability: "exp", threshold: 100 }]).id, "standard");

// Exercise the real appearance listener in two independently stored page contexts.
const listeners = [];
function page(settings) {
  const media = { matches: false, addEventListener(_type, callback) { this.change = callback; } };
  const sandbox = vm.createContext({
    document: { documentElement: { dataset: {}, style: {} } },
    window: { matchMedia: () => media },
    chrome: { storage: { local: { get(defaults, callback) { callback({ ...defaults, ...settings }); } },
      onChanged: { addListener(callback) { listeners.push(callback); } } } },
  });
  vm.runInContext(read("theme-catalogue.js"), sandbox);
  vm.runInContext(read("theme.js"), sandbox);
  return { sandbox, media, root: sandbox.document.documentElement };
}
const saved = { themePreference: "dark", visualStyle: "gaming", studywingAchievements: state };
const main = page(saved), other = page(saved);
for (const current of [main, other]) assert.equal(current.root.dataset.studywingTheme, "dark");
for (const listener of listeners) listener({ themePreference: { newValue: "light" } }, "local");
for (const current of [main, other]) assert.equal(current.root.dataset.studywingTheme, "light");
// Test the floating menu's actual apply function against the same settings.
const floatingSource = read("floating-menu.js");
vm.runInContext(`const settings = ${JSON.stringify(saved)}; const systemTheme = { matches: false };
const host = { dataset: {} }; const progressOverlayHost = { dataset: {} };
${floatingSource.slice(floatingSource.indexOf("  function applyTheme()"), floatingSource.indexOf("  function normalizeVisualStyle"))}
applyTheme(); globalThis.floatingHost = host;`, context);
assert.equal(context.floatingHost.dataset.studywingTheme, "dark");
assert.equal(context.floatingHost.dataset.extensionTheme, main.root.dataset.extensionTheme);

const images = [];
context.Image = class { set src(value) { this.source = value; images.push(value); } };
vm.runInContext(read("pausa/theme.js"), context);
const adapter = context.PlumePilotPausaTheme;
const active = themes.resolve({ extensionTheme: seasonal.id, themePreference: "dark" }, false, catalogue);
const config = adapter.configuration(active);
assert.equal(config.assets.plume.source, "assets/test-dark.png");
assert.equal(config.assets.plume.fallback, "assets/mascot-idle-dark.png");
const image = adapter.loadImage(config.assets.plume.source, config.assets.plume.fallback);
image.onerror();
assert.equal(image.source, config.assets.plume.fallback);
assert.equal(image.onerror, null, "Missing fallback cannot loop");
const invalid = adapter.configuration({ id: "synthetic", appearance: "light", cosmetics: {
  assets: { plume: "https://example.com/image.png", pencil: "assets/../../secret.png" },
  palette: { sky: "url(https://example.com)" }, speed: 500, score: 100,
} });
assert.equal(invalid.assets.plume.source, "../assets/gaming/mascot-idle-light.png");
assert.equal(invalid.assets.pencil.source, "assets/enemy-pencil.png");
assert.equal(invalid.palette.sky, "#a9def5");
assert.equal(invalid.speed, undefined);
assert.equal(invalid.score, undefined);
assert.equal(JSON.stringify(state), before);
console.log("PASS: theme availability, legacy EXP rewards, appearance synchronization, local Pausa cosmetics and resource fallback");
