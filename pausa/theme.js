(() => {
  "use strict";
  const ORIGINAL_ASSETS = Object.freeze({
    plume: Object.freeze({ light: "../assets/gaming/mascot-idle-light.png", dark: "assets/mascot-idle-dark.png" }),
    dispensa: "assets/collect-book.png", test: "assets/collect-test.png", obiettivo: "assets/collect-obj.png",
    books: "assets/enemy-books.png", cloud: "assets/enemy-cloud.png", pencil: "assets/enemy-pencil.png",
  });
  const PALETTES = Object.freeze({
    light: Object.freeze({ sky: "#a9def5", celestial: "#ffdb70", clouds: "#d5ecfa", ground: "#83bfc2" }),
    dark: Object.freeze({ sky: "#1c2449", celestial: "#fff1c7", clouds: "#29375d", ground: "#4a5d82" }),
  });
  const MAX_SNOW_PARTICLES = 40;
  // Only packaged paths can become image sources. Paths are relative to pausa/.
  function localResource(value, fallback) {
    if (typeof value !== "string" || !/^(?:\.\.\/)?(?:assets|pausa\/assets)\/[a-zA-Z0-9_./-]+\.(?:png|webp|jpg|mp3|wav)$/.test(value) ||
      value.replace(/^\.\.\//, "").split("/").includes("..")) return fallback;
    return value;
  }
  function configuration(active) {
    const custom = active.cosmetics || {};
    const assets = {};
    for (const [name, original] of Object.entries(ORIGINAL_ASSETS)) {
      const fallback = name === "plume" ? original[active.appearance] : original;
      assets[name] = Object.freeze({ source: localResource(custom.assets?.[name], fallback), fallback });
    }
    const palette = { ...PALETTES[active.appearance] };
    for (const key of Object.keys(palette)) {
      if (/^#[\da-f]{6}$/i.test(custom.palette?.[key])) palette[key] = custom.palette[key];
    }
    const snow = custom.snow;
    const sleigh = custom.sleigh;
    const sleighSource = localResource(sleigh?.source, null);
    return Object.freeze({ id: active.id, appearance: active.appearance,
      assets: Object.freeze(assets), palette: Object.freeze(palette),
      background: localResource(custom.background, null),
      celestial: localResource(custom.celestial, null),
      snow: Number.isInteger(snow?.count) && snow.count > 0 && /^#[\da-f]{8}$/i.test(snow.color)
        ? Object.freeze({ count: Math.min(snow.count, MAX_SNOW_PARTICLES), color: snow.color }) : null,
      sleigh: sleighSource && Number.isFinite(sleigh.start) && sleigh.start >= 0 &&
        Number.isFinite(sleigh.duration) && sleigh.duration > 0
        ? Object.freeze({ source: sleighSource, start: sleigh.start, duration: sleigh.duration }) : null,
    });
  }
  function loadImage(source, fallback, onSettled) {
    const image = new Image();
    const finish = () => {
      image.onload = null;
      image.onerror = null;
      onSettled?.();
    };
    image.onload = finish;
    image.onerror = () => {
      if (fallback && source !== fallback) {
        image.onerror = finish;
        image.src = fallback;
      } else {
        finish();
      }
    };
    image.src = source;
    return image;
  }
  globalThis.PlumePilotPausaTheme = Object.freeze({ configuration, loadImage });
})();
