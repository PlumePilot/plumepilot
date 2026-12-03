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
const baseline = option("baseline-root");
if (!baseline) throw new Error("Pass --baseline-root=/path/to/XMAS-02/checkout");
const output = option("output-dir") || "/tmp/plumepilot-pausa-christmas";
const origin = "https://plumepilot-pausa-fixture.test";
const types = { ".css": "text/css", ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg" };
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true, args: ["--no-sandbox", "--js-flags=--expose-gc"] });

async function game(source, settings, { missing, reducedMotion = "reduce" } = {}) {
  const context = await browser.newContext({ viewport: { width: 1080, height: 610 }, reducedMotion, colorScheme: "light" });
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
    window.releasedChristmasImages = [];
    const removeAttribute = HTMLImageElement.prototype.removeAttribute;
    HTMLImageElement.prototype.removeAttribute = function (name) {
      if (name === "src" && this.src.includes("/pausa/assets/christmas/")) {
        window.releasedChristmasImages.push(new URL(this.src).pathname);
      }
      removeAttribute.call(this, name);
    };
    if (settings.pausaSoundEnabled) {
      window.bellAudio = [];
      window.bellDecodes = 0;
      const NativeAudioContext = window.AudioContext;
      window.AudioContext = class extends NativeAudioContext {
        async decodeAudioData(bytes) {
          const buffer = await super.decodeAudioData(bytes);
          window.bellDecodes++;
          return buffer;
        }
        createBufferSource() {
          const voice = super.createBufferSource();
          const connect = voice.connect.bind(voice);
          const start = voice.start.bind(voice);
          const stop = voice.stop.bind(voice);
          let gain, cue;
          voice.connect = node => { gain = node.gain; return connect(node); };
          voice.start = () => {
            start();
            cue = { gain: gain.value, duration: voice.buffer.duration, cancelled: false };
            window.bellAudio.push(cue);
          };
          voice.stop = () => { stop(); cue.cancelled = true; };
          return voice;
        }
      };
    }
    window.chrome = { runtime: {}, storage: { local: {
      get(defaults, callback) { queueMicrotask(() => callback({ ...defaults, ...settings })); },
      set(values) { Object.assign(settings, values); },
    }, onChanged: { addListener(listener) { listeners.push(listener); } } } };
    window.applyPreferences = values => {
      const changes = {};
      for (const [key, newValue] of Object.entries(values)) {
        changes[key] = { oldValue: settings[key], newValue };
        settings[key] = newValue;
      }
      for (const listener of listeners) listener(changes, "local");
    };
    const nativeFrame = window.requestAnimationFrame.bind(window);
    let nextFrame;
    let frameIndex = 0;
    const flapFrames = new Set([0, 23, 47]);
    window.requestAnimationFrame = callback => { nextFrame = callback; return 1; };
    const step = (now, flap) => {
      // Start falling before the first flap, then alternate 23- and
      // 24-frame intervals to keep the deterministic flight near mid-field.
      if (flap && frameIndex >= 12 && flapFrames.has((frameIndex - 12) % 70)) {
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
      }
      const callback = nextFrame;
      nextFrame = null;
      frameIndex++;
      const start = performance.now();
      callback?.(now);
      return performance.now() - start;
    };
    window.advanceGame = (count, flap = false) => {
      const durations = [];
      for (let frame = 0; frame < count; frame++) {
        durations.push(step(1000 + frameIndex * (1000 / 60), flap));
      }
      return durations;
    };
    window.sampleCadence = count => new Promise(resolve => {
      const intervals = [];
      const clock = 1000 + (frameIndex - 1) * (1000 / 60);
      let first, previous;
      const sample = now => {
        first ??= now;
        if (previous !== undefined) intervals.push(now - previous);
        step(clock + now - first, true);
        previous = now;
        if (intervals.length === count) resolve(intervals);
        else nativeFrame(sample);
      };
      nativeFrame(sample);
    });
    window.skyPixel = () => [...document.querySelector("canvas").getContext("2d").getImageData(0, 0, 1, 1).data];
    window.readLayers = () => {
      const context = document.querySelector("canvas").getContext("2d");
      const drawImage = context.drawImage;
      const fillRect = context.fillRect;
      const layers = [];
      const snow = [];
      context.drawImage = function (image, ...args) {
        layers.push({ name: new URL(image.src).pathname.split("/").at(-1), args });
        drawImage.call(this, image, ...args);
      };
      context.fillRect = function (x, y, width, height) {
        if (width <= 3 && height <= 3 && context.fillStyle.startsWith("rgba(")) {
          snow.push([x, y, width, height]);
          layers.push({ name: "snow" });
        }
        fillRect.call(this, x, y, width, height);
      };
      try {
        // Redraw the current clock value so a switch can be compared at the same instant.
        nextFrame(1000 + (frameIndex - 1) * (1000 / 60));
      } finally {
        context.drawImage = drawImage;
        context.fillRect = fillRect;
      }
      const celestial = layers.filter(layer => ["sun.png", "moon.png"].includes(layer.name));
      return {
        layers: layers.map(layer => layer.name),
        celestial: celestial.map(({ name, args: [left, top, width, height] }) =>
          [name, left + width / 2, top + height / 2]),
        sleigh: layers.filter(layer => layer.name === "sleigh.png").map(layer => layer.args),
        snow,
      };
    };
    let hidden = false;
    Object.defineProperty(document, "hidden", { get: () => hidden });
    window.setHidden = value => {
      hidden = value;
      document.dispatchEvent(new Event("visibilitychange"));
    };
    window.close = () => {};
    window.hasPendingFrame = () => Boolean(nextFrame);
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

async function runScenario(source, id, appearance, build, reducedMotion = "no-preference") {
  const test = await game(source, {
    visualStyle: id === "gaming" ? "gaming" : "standard",
    extensionTheme: id === "christmas" ? id : null,
    themePreference: appearance, plumePilotLanguage: id === "standard" ? "en" : "it",
  }, { reducedMotion });
  try {
    await test.page.locator(`html[data-extension-theme="${id}"][data-theme="${appearance}"]`).waitFor({ state: "attached" });
    await verifySky(test.page, (id === "christmas" ? christmas : original)[appearance]);
    const needsSleigh = build === "XMAS-03" && id === "christmas" && appearance === "dark" && reducedMotion !== "reduce";
    if (needsSleigh) {
      await test.page.waitForFunction(() => performance.getEntriesByType("resource").some(entry => entry.name.endsWith("/sleigh.png")));
    }
    const winterRequests = test.requests.filter(url => url.includes("/pausa/assets/christmas/")).sort();
    const expected = id === "christmas" ? [
      `/pausa/assets/christmas/${appearance === "light" ? "sun" : "moon"}.png`,
      `/pausa/assets/christmas/winter-${appearance}.png`,
    ] : [];
    if (needsSleigh) expected.push("/pausa/assets/christmas/sleigh.png");
    assert.deepEqual(winterRequests, expected.sort());
    const firstLayers = await test.page.evaluate(() => window.readLayers());
    assert.equal(firstLayers.snow.length, build === "XMAS-03" && id === "christmas" && reducedMotion !== "reduce" ? 26 : 0);
    await test.page.locator("#card button").first().click();
    await test.page.evaluate(() => window.advanceGame(270, true));
    const prefix = build === "XMAS-02" ? "xmas02-" : "";
    const suffix = reducedMotion === "reduce" ? "-reduced-motion" : "";
    await test.page.locator(".shell").screenshot({ path: path.join(output, `${prefix}${id}-${appearance}${suffix}.png`) });
    // Sample the interval that includes the dark sleigh crossing.
    await test.page.evaluate(() => window.advanceGame(1580, true));
    const timings = (await test.page.evaluate(() => window.advanceGame(900, true))).sort((a, b) => a - b);
    const heapBytes = await measure(test);
    const p95Ms = timings[Math.ceil(timings.length * 0.95) - 1];
    const meanMs = timings.reduce((sum, time) => sum + time, 0) / timings.length;
    const state = await test.page.locator(".hud").innerText();
    await test.page.evaluate(() => window.advanceGame(3000, true));
    assert.equal(await test.page.locator("#time").textContent(), "0 s");
    const result = await test.page.locator("#card").innerText();
    assert.deepEqual(test.errors, []);
    return { build, id, appearance, reducedMotion, heapBytes, meanMs, p95Ms, state, result };
  } finally {
    await test.context.close();
  }
}

async function checkSwitching(source, build) {
  const test = await game(source, { themePreference: "system", extensionTheme: "christmas" }, { reducedMotion: "no-preference" });
  const { page } = test;
  try {
    await page.locator('html[data-extension-theme="christmas"][data-theme="light"]').waitFor({ state: "attached" });
    await page.locator("#card button").first().click();
    await page.evaluate(() => window.advanceGame(210, true));
    const before = await page.locator("#time").textContent();
    const changeAppearance = async colorScheme => {
      await page.emulateMedia({ colorScheme });
      await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({ state: "attached" });
      await verifySky(page, christmas[colorScheme]);
      if (colorScheme === "dark") {
        const asset = build === "XMAS-03" ? "sleigh.png" : "moon.png";
        await page.waitForFunction(asset => performance.getEntriesByType("resource").some(entry => entry.name.endsWith(`/${asset}`)), asset);
      }
      assert.equal(await page.locator("#time").textContent(), before);
    };
    // Warm up both variants. Measure before and after the same light scene.
    await changeAppearance("dark");
    await changeAppearance("light");
    const heapBeforeBytes = await measure(test);
    for (let cycle = 0; cycle < 6; cycle++) {
      await changeAppearance("dark");
      await changeAppearance("light");
    }
    const heapAfterBytes = await measure(test);
    for (const visualStyle of ["standard", "gaming"]) {
      await page.evaluate(style => window.applyPreferences({ extensionTheme: null, visualStyle: style }), visualStyle);
      await page.locator(`html[data-extension-theme="${visualStyle}"]`).waitFor({ state: "attached" });
      await verifySky(page, original.light);
    }
    await page.keyboard.press("p");
    const pausedAt = await page.locator("#time").textContent();
    assert.equal(await page.locator("#overlay").isVisible(), true);
    await page.evaluate(() => window.advanceGame(90));
    assert.equal(await page.locator("#time").textContent(), pausedAt);
    await page.keyboard.press("p");
    assert.equal(await page.locator("#overlay").isHidden(), true);
    assert.equal(test.requests.filter(url => url.endsWith("collect-book.png")).length, 1, "Shared sprites stay loaded across theme changes");
    const releasedImages = await page.evaluate(() => window.releasedChristmasImages.map(src => src.split("/").at(-1)));
    const pair = ["winter-light.png", "sun.png", "winter-dark.png", "moon.png"];
    if (build === "XMAS-03") pair.push("sleigh.png");
    assert.deepEqual(releasedImages, [...Array.from({ length: 7 }, () => pair).flat(), "winter-light.png", "sun.png"]);
    assert.deepEqual(test.errors, []);
    return { build, measuredCycles: 6, heapBeforeBytes, heapAfterBytes, releasedImages };
  } finally {
    await test.context.close();
  }
}

async function checkCelestialProgress() {
  for (const [initial, switched] of [["light", "dark"], ["dark", "light"]]) {
    const test = await game(root, { extensionTheme: "christmas", themePreference: initial });
    const { page } = test;
    const check = async (appearance, x, y) => {
      const name = appearance === "light" ? "sun.png" : "moon.png";
      const { layers, celestial, sleigh, snow } = await page.evaluate(() => window.readLayers());
      assert.deepEqual(layers.slice(0, 2), [`winter-${appearance}.png`, name]);
      assert.deepEqual(celestial, [[name, x, y]]);
      assert.deepEqual([sleigh, snow], [[], []]);
    };
    try {
      await page.locator(`html[data-extension-theme="christmas"][data-theme="${initial}"]`).waitFor({ state: "attached" });
      await verifySky(page, christmas[initial]);
      await check(initial, 884, 94);
      await page.locator("#card button").first().click();
      await page.evaluate(() => window.advanceGame(2700, true));
      await check(initial, 488, 77);
      await page.evaluate(appearance => window.applyPreferences({ themePreference: appearance }), switched);
      await page.locator(`html[data-theme="${switched}"]`).waitFor({ state: "attached" });
      await check(switched, 488, 77);
      await page.keyboard.press("p");
      await page.evaluate(() => window.advanceGame(120));
      await check(switched, 488, 77);
      await page.keyboard.press("p");
      await page.evaluate(() => window.advanceGame(120, true));
      const { celestial } = await page.evaluate(() => window.readLayers());
      assert.ok(celestial[0][1] < 488, "The orbit resumes after pause");
      await page.evaluate(() => window.advanceGame(2700, true));
      assert.equal(await page.locator("#time").textContent(), "0 s");
      await check(switched, 92, 94);
      assert.deepEqual(test.errors, []);
    } finally {
      await test.context.close();
    }
  }
}

async function checkMissingArt(missing, expectedSky) {
  const test = await game(root, { extensionTheme: "christmas", themePreference: "light" }, { missing: `/pausa/assets/christmas/${missing}` });
  try {
    await test.page.locator('html[data-extension-theme="christmas"]').waitFor({ state: "attached" });
    await verifySky(test.page, expectedSky);
    const { celestial } = await test.page.evaluate(() => window.readLayers());
    assert.deepEqual(celestial, [], "Fallback skips the unavailable Christmas sprite");
    const center = await test.page.locator("#game").evaluate(canvas =>
      [...canvas.getContext("2d").getImageData(884, 94, 1, 1).data]);
    assert.deepEqual(center, [255, 219, 112, 255], "Fallback keeps the time indicator");
    assert.deepEqual(test.errors, []);
  } finally {
    await test.context.close();
  }
}

async function checkEnvironment() {
  const test = await game(root, { extensionTheme: "christmas", themePreference: "dark" }, { reducedMotion: "no-preference" });
  const { page } = test;
  const read = () => page.evaluate(() => window.readLayers());
  const advance = count => page.evaluate(count => window.advanceGame(count, true), count);
  const capture = name => page.locator(".shell").screenshot({ path: path.join(output, `${name}.png`) });
  const select = async (extensionTheme, themePreference, visualStyle = "standard") => {
    await page.evaluate(values => window.applyPreferences(values), { extensionTheme, themePreference, visualStyle });
    await page.locator(`html[data-extension-theme="${extensionTheme || visualStyle}"][data-theme="${themePreference}"]`).waitFor();
  };
  try {
    await page.locator('html[data-extension-theme="christmas"][data-theme="dark"]').waitFor();
    await verifySky(page, christmas.dark);
    await page.locator("#card button").first().click();
    await advance(1920);
    const before = await read();
    assert.deepEqual(before.sleigh, []);
    assert.equal(before.snow.length, 26);
    await advance(70);
    const entry = await read();
    assert.equal(entry.sleigh.length, 1);
    assert.ok(entry.sleigh[0][0] > 744 && entry.sleigh[0][0] < 960, "Sleigh enters from beyond the right edge");
    assert.notDeepEqual(entry.snow, before.snow, "Snow drifts as the clock advances");
    await capture("sleigh-entry");

    await advance(260);
    const middle = await read();
    assert.equal(middle.sleigh.length, 1);
    assert.ok(middle.sleigh[0][0] > 320 && middle.sleigh[0][0] < 430);
    assert.deepEqual(middle.sleigh[0].slice(1), [4, 216, 38]);
    assert.ok(middle.sleigh[0][1] + middle.sleigh[0][3] < middle.celestial[0][2] - 35, "The silhouette stays above the moon");
    assert.deepEqual(middle.layers.slice(0, 3), ["winter-dark.png", "moon.png", "sleigh.png"]);
    assert.deepEqual(middle.layers.slice(3, 29), Array(26).fill("snow"));
    assert.ok(middle.layers[29].includes(".png"), "Effects are behind gameplay sprites");
    await capture("sleigh-center");

    await select("christmas", "light");
    const light = await read();
    assert.deepEqual(light.sleigh, []);
    assert.deepEqual(light.snow, middle.snow);
    assert.equal(light.celestial[0][0], "sun.png");
    assert.deepEqual(light.celestial[0].slice(1), middle.celestial[0].slice(1));
    for (const style of ["standard", "gaming"]) {
      await select(null, "dark", style);
      const { sleigh, snow } = await read();
      assert.deepEqual([sleigh, snow], [[], []]);
    }
    await select("christmas", "dark");
    await page.waitForFunction(() => window.readLayers().sleigh.length === 1);
    assert.deepEqual(await read(), middle, "Returning to Christmas Dark keeps the same crossing");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => window.readLayers().snow.length === 0);
    const reduced = await read();
    assert.deepEqual(reduced.sleigh, []);
    assert.deepEqual(reduced.celestial, middle.celestial);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForFunction(() => window.readLayers().sleigh.length === 1);
    assert.deepEqual(await read(), middle);
    await page.keyboard.press("p");
    await advance(120);
    assert.deepEqual(await read(), middle, "Pausing freezes snow, sleigh and moon position");
    await page.keyboard.press("p");
    await advance(10);
    const resumed = await read();
    assert.ok(resumed.sleigh[0][0] < middle.sleigh[0][0]);
    assert.notDeepEqual(resumed.snow, middle.snow);
    assert.notDeepEqual(resumed.celestial, middle.celestial);

    const timer = await page.locator("#time").textContent();
    await page.evaluate(() => window.setHidden(true));
    await advance(120);
    const hidden = await read();
    assert.deepEqual([hidden.sleigh, hidden.snow], [[], []]);
    assert.equal(await page.locator("#time").textContent(), timer);
    await page.evaluate(() => window.setHidden(false));
    assert.deepEqual(await read(), resumed, "Returning to the paused page restores the same positions");
    await page.keyboard.press("p");

    await advance(255);
    const exit = await read();
    assert.equal(exit.sleigh.length, 1);
    assert.ok(exit.sleigh[0][0] < 0 && exit.sleigh[0][0] + 216 > 0, "Sleigh leaves across the left edge");
    await capture("sleigh-exit");
    for (const frames of [120, 600, 600, 600, 600, 600]) {
      await advance(frames);
      assert.deepEqual((await read()).sleigh, [], "Only one crossing is scheduled per level");
    }
    assert.equal(await page.locator("#time").textContent(), "0 s");
    await page.locator("#card button").last().click();
    await advance(10);
    assert.deepEqual((await read()).sleigh, [], "Replay resets the clock");
    await advance(2040);
    assert.equal((await read()).sleigh.length, 1, "The next level has its own crossing");

    await page.locator("#close").click();
    await advance(1);
    assert.equal(await page.evaluate(() => window.hasPendingFrame()), false);
    const released = await page.evaluate(() => window.releasedChristmasImages);
    assert.deepEqual(released.slice(-3).map(src => src.split("/").at(-1)), ["winter-dark.png", "moon.png", "sleigh.png"]);
    assert.deepEqual(test.errors, []);
  } finally {
    await test.context.close();
  }
}

async function checkMissingSleigh() {
  const missing = "/pausa/assets/christmas/sleigh.png";
  const test = await game(root, { extensionTheme: "christmas", themePreference: "dark" }, { missing, reducedMotion: "no-preference" });
  try {
    await test.page.locator('html[data-theme="dark"]').waitFor();
    await verifySky(test.page, christmas.dark);
    await test.page.locator("#card button").first().click();
    await test.page.evaluate(() => window.advanceGame(2250, true));
    assert.ok(test.requests.includes(missing));
    const { celestial, sleigh, snow } = await test.page.evaluate(() => window.readLayers());
    assert.deepEqual(sleigh, []);
    assert.equal(celestial[0][0], "moon.png");
    assert.equal(snow.length, 26);
    assert.deepEqual(test.errors, []);
  } finally {
    await test.context.close();
  }
}

async function checkBells() {
  const cases = [
    ["pause", async page => {
      await page.keyboard.press("p");
      await page.evaluate(() => window.advanceGame(90));
      await page.keyboard.press("p");
    }],
    ["visibility", async page => {
      await page.evaluate(() => { window.setHidden(true); window.advanceGame(90); window.setHidden(false); });
      await page.keyboard.press("p");
    }],
    ["mute", async page => {
      await page.locator("#sound").click();
      await page.locator("#sound").click();
    }],
    ["theme", async page => {
      for (const themePreference of ["light", "dark"]) {
        await page.evaluate(value => window.applyPreferences({ themePreference: value }), themePreference);
        await page.locator('html[data-theme="' + themePreference + '"]').waitFor();
      }
    }],
    ["reduced motion", async page => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.waitForFunction(() => window.bellAudio.every(voice => voice.cancelled), undefined, { polling: 20 });
      await page.emulateMedia({ reducedMotion: "no-preference" });
    }],
    ["close", page => page.locator("#close").click()],
    ["complete flight", null],
  ];
  for (const [name, interrupt] of cases) {
    const test = await game(root, { extensionTheme: "christmas", themePreference: "dark", pausaSoundEnabled: true },
      { reducedMotion: "no-preference" });
    const { page } = test;
    const advance = count => page.evaluate(count => window.advanceGame(count, true), count);
    const read = () => page.evaluate(() => window.bellAudio);
    try {
      await page.locator('html[data-theme="dark"]').waitFor();
      await verifySky(page, christmas.dark);
      await page.waitForFunction(() => performance.getEntriesByType("resource").some(entry => entry.name.endsWith("/sleigh.png")));
      await page.locator("#card button").first().click();
      await page.waitForFunction(() => window.bellDecodes === 1, undefined, { polling: 20 });
      await advance(2050);
      assert.equal((await read()).length, 0);
      await advance(4);
      const first = await read();
      assert.equal(first.length, 1);
      assert.ok(first[0].duration > 1 && first[0].duration < 1.2);
      if (interrupt) {
        await interrupt(page);
        assert.ok((await read()).every(voice => voice.cancelled), name + " cancels pending voices");
        await advance(5);
        assert.equal((await read()).length, 1, name + " does not replay the first cue");
      } else {
        await advance(450);
        const cues = await read();
        assert.equal(cues.length, 3);
        assert.ok(cues[1].gain > cues[0].gain && cues[1].gain > cues[2].gain);
        assert.ok(cues.every(cue => cue.gain < .065), "Bells stay below normal gameplay gain");
        await advance(3100);
        const result = await page.locator("#card").innerText();
        assert.match(result, /16 \/ 90/);
        await page.locator("#card button").last().click();
        await advance(2060);
        assert.equal((await read()).length, 4, "Replay has a new first cue");
      }
      assert.equal(await page.evaluate(() => window.bellDecodes), 1);
      assert.equal(test.requests.filter(url => url === "/assets/audio/sleigh-bells.mp3").length, 1);
      assert.deepEqual(test.errors, []);
    } finally {
      await test.context.close();
    }
  }
}

async function sampleCadence(source, build) {
  const test = await game(source, { extensionTheme: "christmas", themePreference: "dark" }, { reducedMotion: "no-preference" });
  try {
    await test.page.locator('html[data-theme="dark"]').waitFor();
    await verifySky(test.page, christmas.dark);
    await test.page.locator("#card button").first().click();
    await test.page.evaluate(() => window.advanceGame(1980, true));
    const intervals = await test.page.evaluate(() => window.sampleCadence(240));
    intervals.sort((a, b) => a - b);
    const medianMs = intervals[intervals.length / 2];
    return {
      build, samples: intervals.length, medianMs,
      p95Ms: intervals[Math.ceil(intervals.length * .95) - 1],
      longIntervals: intervals.filter(interval => interval > 1.5 * medianMs).length,
      estimatedMissedCallbacks: intervals.reduce((sum, interval) => sum + Math.max(0, Math.round(interval / medianMs) - 1), 0),
    };
  } finally {
    await test.context.close();
  }
}

async function captureCrossingFrames() {
  const frames = path.join(output, "crossing-frames");
  await mkdir(frames, { recursive: true });
  const test = await game(root, { extensionTheme: "christmas", themePreference: "dark" }, { reducedMotion: "no-preference" });
  try {
    await test.page.locator('html[data-theme="dark"]').waitFor();
    await verifySky(test.page, christmas.dark);
    await test.page.locator("#card button").first().click();
    await test.page.evaluate(() => window.advanceGame(1912, true));
    for (let frame = 0; frame < 85; frame++) {
      await test.page.evaluate(() => window.advanceGame(8, true));
      await test.page.locator("#game").screenshot({ path: path.join(frames, `${String(frame).padStart(3, "0")}.png`) });
    }
  } finally {
    await test.context.close();
  }
}

try {
  const results = [];
  for (const appearance of ["light", "dark"]) {
    const standard = await runScenario(root, "standard", appearance, "XMAS-03");
    const gaming = await runScenario(root, "gaming", appearance, "XMAS-03");
    const before = await runScenario(baseline, "christmas", appearance, "XMAS-02");
    const festive = await runScenario(root, "christmas", appearance, "XMAS-03");
    const reduced = await runScenario(root, "christmas", appearance, "XMAS-03", "reduce");
    // The HUD is numeric in both interface languages.
    for (const test of [standard, gaming, before, reduced]) assert.equal(festive.state, test.state);
    for (const test of [gaming, before, reduced]) assert.equal(festive.result, test.result);
    results.push(standard, gaming, before, festive, reduced);
  }
  const switching = [await checkSwitching(baseline, "XMAS-02"), await checkSwitching(root, "XMAS-03")];
  await checkCelestialProgress();
  await checkMissingArt("winter-light.png", original.light);
  await checkMissingArt("sun.png", christmas.light);
  await checkEnvironment();
  await checkMissingSleigh();
  await checkBells();
  const cadence = [await sampleCadence(baseline, "XMAS-02"), await sampleCadence(root, "XMAS-03")];
  const report = { chromium: browser.version(), framesPerSample: 900, results, cadence, switching };
  await writeFile(path.join(output, "performance.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes("--record-crossing")) await captureCrossingFrames();
  console.log("PASS: complete equivalent flights, celestial orbit, Christmas snow and sleigh, theme and motion changes, visibility, replay, closure and resource fallback");
} finally {
  await browser.close();
}
