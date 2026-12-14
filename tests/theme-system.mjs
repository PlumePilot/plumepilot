import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const context = vm.createContext({});
vm.runInContext(read("theme-catalogue.js"), context);
vm.runInContext(read("achievements.js"), context);
const themes = context.PlumePilotThemes;
const achievements = context.StudyWingAchievements;
for (const definition of themes.THEMES) assert.equal(themes.isAvailable(definition, null), true);
const christmas = themes.THEMES.find(theme => theme.id === "christmas");
assert.equal(christmas.availability, "free");
assert.equal(christmas.labels.it, "Natale");
assert.equal(christmas.labels.en, "Christmas");
assert.equal(themes.resolve({}).id, "standard", "Legacy installations never opt in");
const legacy = { visualStyle: "gaming", themePreference: "system", gamingCosmetics: { barStyle: "parchment" } };
const festive = { ...legacy, ...themes.selectionPreferences("christmas") };
assert.equal(festive.visualStyle, "gaming");
assert.equal(festive.gamingCosmetics, legacy.gamingCosmetics);
assert.equal(themes.resolve(festive, false).id, "christmas");
assert.equal(themes.resolve(festive, false).style, "standard");
assert.equal(themes.resolve(festive, true).appearance, "dark");
assert.equal(themes.resolve({ ...festive, themePreference: "light" }, true).appearance, "light");
assert.equal(themes.resolve({ ...festive, ...themes.selectionPreferences("gaming") }).id, "gaming");
assert.equal(themes.resolve({ ...festive, ...themes.selectionPreferences("standard") }).id, "standard");
assert.equal(themes.selectionPreferences("invalid"), null);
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
${floatingSource.slice(floatingSource.indexOf("  function activeTheme()"), floatingSource.indexOf("  function canPlayMascotIdle()"))}
applyTheme(); globalThis.floatingHost = host;`, context);
assert.equal(context.floatingHost.dataset.studywingTheme, "dark");
assert.equal(context.floatingHost.dataset.extensionTheme, main.root.dataset.extensionTheme);

const images = [];
context.Image = class { set src(value) { this.source = value; images.push(value); } };
vm.runInContext(read("pausa/theme.js"), context);
const adapter = context.PlumePilotPausaTheme;
for (const appearance of ["light", "dark"]) {
  const festiveGame = adapter.configuration(themes.resolve({ extensionTheme: "christmas", themePreference: appearance }));
  const originalGame = adapter.configuration(themes.resolve({ themePreference: appearance }));
  assert.equal(festiveGame.id, "christmas");
  assert.deepEqual(festiveGame.assets, originalGame.assets);
  assert.deepEqual(festiveGame.palette, originalGame.palette);
  assert.equal(originalGame.background, null);
  assert.equal(originalGame.celestial, null);
  assert.equal(originalGame.snow, null);
  assert.equal(originalGame.sleigh, null);
  assert.equal(festiveGame.snow.count, 26);
  assert.match(festiveGame.snow.color, /^#[\da-f]{8}$/);
  assert.equal(festiveGame.background, `assets/christmas/winter-${appearance}.png`);
  const background = readFileSync(new URL(`../pausa/${festiveGame.background}`, import.meta.url));
  assert.equal(background.toString("hex", 0, 8), "89504e470d0a1a0a");
  assert.equal(background.readUInt32BE(16), 480);
  assert.equal(background.readUInt32BE(20), 200);
  assert.ok(background.length < 20_000, "Keep the pixel art PNG compact");
  assert.equal(festiveGame.celestial, `assets/christmas/${appearance === "light" ? "sun" : "moon"}.png`);
  const celestial = readFileSync(new URL(`../pausa/${festiveGame.celestial}`, import.meta.url));
  const size = appearance === "light" ? 41 : 35;
  assert.equal(celestial.readUInt32BE(16), size);
  assert.equal(celestial.readUInt32BE(20), size);
  assert.equal(celestial[25], 6, "The celestial sprite has an RGBA channel");
  if (appearance === "light") {
    assert.equal(festiveGame.sleigh, null);
  } else {
    assert.equal(festiveGame.sleigh.source, "assets/christmas/sleigh.png");
    assert.equal(festiveGame.sleigh.start, 32);
    assert.equal(festiveGame.sleigh.duration, 11);
    const sleigh = readFileSync(new URL(`../pausa/${festiveGame.sleigh.source}`, import.meta.url));
    assert.deepEqual([sleigh.readUInt32BE(16), sleigh.readUInt32BE(20), sleigh[25]], [108, 19, 6]);
    assert.ok(sleigh.length < 1024, "Keep the transparent sleigh sprite compact");
  }
}
const manifest = JSON.parse(read("manifest.json"));
const mascotHashes = {
  light: "81908c7f1f07e063233b71facc951f188126458078097b6091a8d462dfcc6438",
  dark: "5eed7640dd9ae307ba5fb64f430e78bc30a067e6af718339718fbcfdeb08d1d5",
};
for (const [appearance, expectedHash] of Object.entries(mascotHashes)) {
  const url = `assets/christmas/mascot-logo-christmas-${appearance}.webp`;
  assert.ok(manifest.web_accessible_resources.some(entry => entry.resources.includes(url)));
  const data = readFileSync(new URL(`../${url}`, import.meta.url));
  assert.equal(createHash("sha256").update(data).digest("hex"), expectedHash, "Preserve the supplied WebP bytes");
}
const active = themes.resolve({ extensionTheme: seasonal.id, themePreference: "dark" }, false, catalogue);
const config = adapter.configuration(active);
assert.equal(config.assets.plume.source, "assets/test-dark.png");
assert.equal(config.assets.plume.fallback, "assets/mascot-idle-dark.png");
const image = adapter.loadImage(config.assets.plume.source, config.assets.plume.fallback);
image.onerror();
assert.equal(image.source, config.assets.plume.fallback);
image.onerror();
assert.equal(image.onerror, null, "Missing fallback cannot loop");
assert.equal(images.length, 2, "Try each source exactly once");
const invalid = adapter.configuration({ id: "synthetic", appearance: "light", cosmetics: {
  assets: { plume: "https://example.com/image.png", pencil: "assets/../../secret.png" },
  palette: { sky: "url(https://example.com)" }, celestial: "https://example.com/moon.png", speed: 500, score: 100,
  snow: { count: 25, color: "transparent" }, sleigh: { source: "https://example.com/sleigh.png", start: 5, duration: 10 },
} });
assert.equal(invalid.assets.plume.source, "../assets/gaming/mascot-idle-light.png");
assert.equal(invalid.assets.pencil.source, "assets/enemy-pencil.png");
assert.equal(invalid.palette.sky, "#a9def5");
assert.equal(invalid.celestial, null);
assert.equal(invalid.snow, null);
assert.equal(invalid.sleigh, null);
const excessive = adapter.configuration({ id: "synthetic", appearance: "dark", cosmetics: {
  snow: { count: 200, color: "#ffffffe0" }, sleigh: { source: "assets/christmas/sleigh.png", start: 10, duration: 0 },
} });
assert.equal(excessive.snow.count, 40);
assert.equal(excessive.sleigh, null);
assert.equal(invalid.speed, undefined);
assert.equal(invalid.score, undefined);
assert.equal(JSON.stringify(state), before);
console.log("PASS: theme availability, legacy EXP rewards, appearance synchronization, local Pausa cosmetics and resource fallback");
