(() => {
  "use strict";

  const THEME_KEY = "themePreference";
  const VISUAL_STYLE_KEY = "visualStyle";
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const settings = { [THEME_KEY]: "system", [VISUAL_STYLE_KEY]: "standard", extensionTheme: null, studywingAchievements: null };

  function applyTheme() {
    const active = globalThis.PlumePilotThemes.resolve(settings, systemTheme.matches);
    const visualStyle = globalThis.PlumePilotThemes.normalizeStyle(settings[VISUAL_STYLE_KEY]);
    document.documentElement.dataset.studywingTheme = active.appearance;
    document.documentElement.dataset.extensionTheme = active.id;
    document.documentElement.dataset.visualStyle = visualStyle;
    document.documentElement.style.colorScheme = active.appearance;
  }

  applyTheme();
  chrome.storage.local.get(settings, (result) => {
    Object.assign(settings, result);
    applyTheme();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    let changed = false;
    for (const key of Object.keys(settings)) {
      if (changes[key]) {
        settings[key] = changes[key].newValue;
        changed = true;
      }
    }
    if (changed) applyTheme();
  });
  systemTheme.addEventListener("change", applyTheme);
})();
