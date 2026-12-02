import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const option = (name) => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const playwright = option("playwright");
const executablePath = option("browser");
if (!playwright || !executablePath) throw new Error("Pass --playwright=/path/to/playwright/index.mjs and --browser=/path/to/chromium");
const { chromium } = await import(pathToFileURL(playwright));
const root = fileURLToPath(new URL("../", import.meta.url));
const baseline = option("baseline-root") || root;
const output = option("output-dir") || "/tmp/plumepilot-pausa-christmas";
const origin = "https://plumepilot-pausa-fixture.test";
const types = { ".css": "text/css", ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webp": "image/webp" };
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true, args: ["--no-sandbox", "--js-flags=--expose-gc"] });

async function game(source, settings, missing = null) {
  const context = await browser.newContext({ viewport: { width: 1080, height: 610 }, reducedMotion: "reduce", colorScheme: "light" });
  const requests = [];
  const errors = [];
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    requests.push(url.pathname);
    if (url.pathname === missing) return route.fulfill({ status: 404 });
    const filename = path.resolve(source, `.${url.pathname}`);
    try {
      await route.fulfill({ body: await readFile(filename), contentType: types[path.extname(filename)] });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await route.fulfill({ status: 404 });
    }
  });
  await context.addInitScript(settings => {
    const listeners = [];
    window.releasedWinterImages = [];
    const removeAttribute = HTMLImageElement.prototype.removeAttribute;
    HTMLImageElement.prototype.removeAttribute = function (name) {
      if (name === "src" && this.src.includes("/assets/christmas/winter-")) {
        window.releasedWinterImages.push(new URL(this.src).pathname);
      }
      removeAttribute.call(this, name);
    };
    window.chrome = { runtime: {}, storage: { local: {
      get(defaults, callback) { queueMicrotask(() => callback({ ...defaults, ...settings })); },
    }, onChanged: { addListener(listener) { listeners.push(listener); } } } };
    window.applyPreferences = values => {
      const changes = {};
      for (const [key, newValue] of Object.entries(values)) {
        changes[key] = { oldValue: settings[key], newValue };
        settings[key] = newValue;
      }
      for (const listener of listeners) listener(changes, "local");
    };
    let nextFrame;
    let frameIndex = 0;
    const flapFrames = new Set([0, 23, 47]);
    window.requestAnimationFrame = callback => { nextFrame = callback; return 1; };
    window.advanceGame = (count, flap = false) => {
      const durations = [];
      const begin = performance.now();
      for (let frame = 0; frame < count; frame++) {
        // Start falling before the first flap, then alternate 23- and
        // 24-frame intervals to keep the deterministic flight near mid-field.
        if (flap && frameIndex >= 12 && flapFrames.has((frameIndex - 12) % 70)) {
          window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
        }
        const start = performance.now();
        nextFrame(1000 + frameIndex++ * (1000 / 60));
        durations.push(performance.now() - start);
      }
      return { durations, meanMs: (performance.now() - begin) / count };
    };
    window.skyPixel = () => [...document.querySelector("canvas").getContext("2d").getImageData(0, 0, 1, 1).data];
  }, settings);
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${origin}/pausa/index.html`);
  await page.locator("#card button").first().waitFor();
  return { context, page, requests, errors };
}

const original = {
  light: [169, 222, 245, 255], dark: [28, 36, 73, 255],
};
const christmas = {
  light: [155, 201, 218, 255], dark: [22, 38, 66, 255],
};

async function verifySky(page, pixels) {
  await page.evaluate(() => window.advanceGame(1));
  assert.deepEqual(await page.evaluate(() => window.skyPixel()), pixels);
}

async function measure(test) {
  const cdp = await test.context.newCDPSession(test.page);
  await test.page.evaluate(() => { window.gc(); });
  const { usedSize } = await cdp.send("Runtime.getHeapUsage");
  await cdp.detach();
  return Math.round(usedSize);
}

async function runScenario(source, id, appearance) {
  const test = await game(source, {
    visualStyle: id === "gaming" ? "gaming" : "standard",
    extensionTheme: id === "christmas" ? id : null,
    themePreference: appearance, plumePilotLanguage: id === "standard" ? "en" : "it",
  });
  try {
    await test.page.locator(`html[data-extension-theme="${id}"][data-theme="${appearance}"]`).waitFor({ state: "attached" });
    await verifySky(test.page, (id === "christmas" ? christmas : original)[appearance]);
    const winterRequests = test.requests.filter(url => url.includes("/assets/christmas/winter-"));
    assert.deepEqual(winterRequests, id === "christmas" ? [`/pausa/assets/christmas/winter-${appearance}.png`] : []);
    await test.page.locator("#card button").first().click();
    await test.page.evaluate(() => window.advanceGame(270, true));
    await test.page.locator(".shell").screenshot({ path: path.join(output, `${id}-${appearance}.png`) });
    const timing = await test.page.evaluate(() => window.advanceGame(900, true));
    const heapBytes = await measure(test);
    const sorted = timing.durations.sort((a, b) => a - b);
    const p95Ms = sorted[Math.floor(sorted.length * 0.95)];
    const state = await test.page.locator(".hud").innerText();
    assert.deepEqual(test.errors, []);
    return { id, appearance, heapBytes, meanMs: timing.meanMs, p95Ms, state };
  } finally {
    await test.context.close();
  }
}

async function checkSwitching() {
  const test = await game(root, { themePreference: "system", extensionTheme: "christmas" });
  const { page } = test;
  try {
    await page.locator('html[data-extension-theme="christmas"][data-theme="light"]').waitFor({ state: "attached" });
    await page.locator("#card button").first().click();
    await page.evaluate(() => window.advanceGame(210, true));
    const before = await page.locator("#time").textContent();
    const heapBeforeBytes = await measure(test);
    for (const colorScheme of ["dark", "light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({ state: "attached" });
      await verifySky(page, christmas[colorScheme]);
      assert.equal(await page.locator("#time").textContent(), before);
    }
    const heapAfterBytes = await measure(test);
    for (const visualStyle of ["standard", "gaming"]) {
      await page.evaluate(style => window.applyPreferences({ extensionTheme: null, visualStyle: style }), visualStyle);
      await page.locator(`html[data-extension-theme="${visualStyle}"]`).waitFor({ state: "attached" });
      await verifySky(page, original.dark);
    }
    await page.keyboard.press("p");
    const pausedAt = await page.locator("#time").textContent();
    assert.equal(await page.locator("#overlay").isVisible(), true);
    await page.evaluate(() => window.advanceGame(90));
    assert.equal(await page.locator("#time").textContent(), pausedAt);
    await page.keyboard.press("p");
    assert.equal(await page.locator("#overlay").isHidden(), true);
    assert.equal(test.requests.filter(url => url.endsWith("collect-book.png")).length, 1, "Shared sprites stay loaded across theme changes");
    const releasedImages = await page.evaluate(() => window.releasedWinterImages);
    assert.deepEqual(releasedImages, ["light", "dark", "light", "dark"].map(name => `/pausa/assets/christmas/winter-${name}.png`));
    assert.deepEqual(test.errors, []);
    return { heapBeforeBytes, heapAfterBytes, releasedImages };
  } finally {
    await test.context.close();
  }
}

async function checkMissingBackground() {
  const test = await game(root, { extensionTheme: "christmas", themePreference: "light" }, "/pausa/assets/christmas/winter-light.png");
  try {
    await test.page.locator('html[data-extension-theme="christmas"]').waitFor({ state: "attached" });
    await verifySky(test.page, original.light);
    assert.deepEqual(test.errors, []);
  } finally {
    await test.context.close();
  }
}

try {
  const results = [];
  for (const appearance of ["light", "dark"]) {
    const standard = await runScenario(baseline, "standard", appearance);
    const gaming = await runScenario(baseline, "gaming", appearance);
    const festive = await runScenario(root, "christmas", appearance);
    assert.equal(festive.state, gaming.state);
    // The HUD is numeric in both interface languages.
    assert.equal(festive.state, standard.state);
    results.push(standard, gaming, festive);
  }
  const switching = await checkSwitching();
  await checkMissingBackground();
  const report = { chromium: browser.version(), framesPerSample: 900, results, switching };
  await writeFile(path.join(output, "performance.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  console.log("PASS: original and festive screenshots, equivalent deterministic flight, local asset selection, live theme changes and missing background fallback");
} finally {
  await browser.close();
}
