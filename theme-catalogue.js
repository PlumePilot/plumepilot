(() => {
  "use strict";

  const THEMES = Object.freeze([
    Object.freeze({ id: "standard", style: "standard", availability: "free", labels: Object.freeze({ it: "Standard", en: "Standard" }) }),
    Object.freeze({ id: "gaming", style: "gaming", availability: "free", labels: Object.freeze({ it: "Gaming", en: "Gaming" }) }),
    Object.freeze({
      id: "christmas", style: "standard", availability: "free",
      labels: Object.freeze({ it: "Natale", en: "Christmas" }),
      variants: Object.freeze({
        light: Object.freeze({ pausa: Object.freeze({
          background: "assets/christmas/winter-light.png",
          celestial: "assets/christmas/sun.png",
          snow: Object.freeze({ count: 26, color: "#fffdf1a6" }),
        }) }),
        dark: Object.freeze({ pausa: Object.freeze({
          background: "assets/christmas/winter-dark.png",
          celestial: "assets/christmas/moon.png",
          snow: Object.freeze({ count: 26, color: "#bed9eee0" }),
          sleigh: Object.freeze({ source: "assets/christmas/sleigh.png", start: 32, duration: 11 }),
        }) }),
      }),
    }),
  ]);

  function normalizeAppearance(value) {
    return value === "light" || value === "dark" ? value : "system";
  }
  function normalizeStyle(value) {
    return value === "gaming" ? "gaming" : "standard";
  }
  function isAvailable(definition, state = {}) {
    if (definition?.availability === "free") return true;
    if (definition?.availability !== "exp") return false;
    return (Array.isArray(state?.unlockedCosmeticIds) ? state.unlockedCosmeticIds : []).includes(definition.rewardId) ||
      (Number.isFinite(definition.threshold) && Number(state?.totalExp || 0) >= definition.threshold);
  }
  function resolve(settings = {}, systemDark = false, catalogue = THEMES) {
    const style = normalizeStyle(settings.visualStyle);
    const requested = settings.extensionTheme || style;
    const definition = catalogue.find((theme) => theme.id === requested);
    const theme = isAvailable(definition, settings.studywingAchievements)
      ? definition : THEMES.find((entry) => entry.id === style);
    const preference = normalizeAppearance(settings.themePreference);
    const appearance = preference === "system" ? (systemDark ? "dark" : "light") : preference;
    return Object.freeze({ id: theme.id, style: normalizeStyle(theme.style), appearance,
      cosmetics: theme.variants?.[appearance]?.pausa || {} });
  }
  function rewardAvailable(set, kind, state) {
    return isAvailable({ availability: "exp", rewardId: `${kind}:${set.id}`, threshold: set[`${kind}Threshold`] }, state);
  }

  function selectionPreferences(id) {
    if (id === "christmas") return { extensionTheme: id };
    if (id === "standard" || id === "gaming") return { extensionTheme: null, visualStyle: id };
    return null;
  }

  globalThis.PlumePilotThemes = Object.freeze({ THEMES, normalizeAppearance, isAvailable, resolve, rewardAvailable, selectionPreferences });
})();
