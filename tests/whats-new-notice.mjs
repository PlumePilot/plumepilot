import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const manifest = JSON.parse(read("manifest.json"));
const writes = [];
let onInstalled;
const context = vm.createContext({
  chrome: {
    runtime: {
      getManifest: () => manifest,
      onInstalled: { addListener: (callback) => { onInstalled = callback; } },
      onMessage: { addListener() {} },
    },
    tabs: { onRemoved: { addListener() {} }, onActivated: { addListener() {} } },
    storage: {
      local: {
        set: (values) => writes.push({ ...values }),
        get: (_key, callback) => callback({}),
      },
    },
  },
});
for (const script of ["whats-new.js", "language.js", "language-ui.js", "background.js"]) {
  vm.runInContext(read(script), context);
}
const api = context.PlumePilotWhatsNew;
const release = api.RELEASE;
assert.equal(manifest.version, release.version);

const language = context.PlumePilotLanguage;
// Validate the current release contract without tying every future release to
// the previous release's specific content.
assert.ok(typeof release.title === "string" && release.title.trim());
assert.ok(typeof release.summary === "string" && release.summary.trim());
assert.ok(Array.isArray(release.items) && release.items.length > 0);
for (const { title, text } of release.items) {
  assert.ok(typeof title === "string" && title.trim());
  assert.ok(typeof text === "string" && text.trim());
}
assert.equal(new Set(release.items.map(({ title }) => title)).size, release.items.length);
if (manifest.version === "2.37.0" || manifest.version === "2.37.1") {
  assert.match(release.title, /Christmas Edition/);
  assert.equal(release.summary, "È arrivato il Natale! Scopri il nuovo tema, Pausa? in versione invernale e il suono Campanelli.");
  assert.equal(release.items.length, manifest.version === "2.37.1" ? 9 : 8);
  for (const title of [
    "Un nuovo tema natalizio",
    "Plume in veste natalizia",
    "Una Pausa? tra la neve",
    "Un nuovo suono: Campanelli",
    "Animazioni Gaming più fluide",
    "Esiti degli esami più organizzati",
    "Esportazioni migliorate",
    "Sicurezza rafforzata",
  ]) {
    assert.ok(release.items.some(item => item.title === title), `Missing release card: ${title}`);
  }
}

if (manifest.version === "2.37.1") {
  const card = release.items.find(item => item.title === "Controllo commissione migliorato");
  assert.ok(card, "Missing commission monitoring release card");
  assert.equal(card.text, "Migliorata l'affidabilità del monitoraggio durante la navigazione. Ora puoi scegliere un intervallo di controllo di 5 o 10 minuti.");
  language.set("en");
  assert.equal(language.text(card.title), "Improved exam board monitoring");
  assert.equal(language.text(card.text), "Improved monitoring reliability while navigating the platform. You can now choose a check interval of 5 or 10 minutes.");
  language.set("it");
}

const popup = read("popup.js");
const renderSource = popup.slice(
  popup.indexOf("  function renderWhatsNewContent()"),
  popup.indexOf("  function markWhatsNewSeen()"),
);
const element = () => ({ textContent: "", append(...children) { this.children = children; } });
const fields = {
  whatsNewBannerTitle: element(), whatsNewBannerSummary: element(),
  whatsNewDialogTitle: element(), whatsNewDialogVersion: element(), whatsNewDialogSummary: element(),
  whatsNewItems: { replaceChildren(...items) { this.items = items; } },
};
Object.assign(context, fields, {
  document: { createElement: element },
  t: language.translate,
  localized: language.text,
  whatsNewApi: api,
});
vm.runInContext(renderSource, context);
for (const locale of ["it", "en"]) {
  language.set(locale);
  vm.runInContext("renderWhatsNewContent()", context);
  assert.equal(fields.whatsNewBannerTitle.textContent, locale === "en"
    ? `What’s new in PlumePilot ${release.version}`
    : `Novità in PlumePilot ${release.version}`);
  assert.equal(fields.whatsNewDialogVersion.textContent, `v${release.version}`);
  assert.equal(fields.whatsNewBannerSummary.textContent, fields.whatsNewDialogSummary.textContent);
  assert.equal(fields.whatsNewDialogTitle.textContent, language.text(release.title));
  assert.equal(fields.whatsNewItems.items.length, release.items.length);
  assert.equal(fields.whatsNewBannerSummary.textContent, language.text(release.summary));
  release.items.forEach((item, i) => {
    assert.equal(fields.whatsNewItems.items[i].children[0].textContent, language.text(item.title));
    assert.equal(fields.whatsNewItems.items[i].children[1].textContent, language.text(item.text));
  });
}
const floating = read("floating-menu.js");
const floatingScripts = manifest.content_scripts.find(({ js }) => js.includes("floating-menu.js")).js;
assert.ok(floatingScripts.indexOf("whats-new.js") < floatingScripts.indexOf("floating-menu.js"));
const floatingRender = floating.slice(floating.indexOf("  function renderFloatingWhatsNew("), floating.indexOf("  function applyMenuLanguage("));
const newsContainer = { replaceChildren(...items) { this.items = items; } };
context.newsContainer = newsContainer;
context.document.createElement = () => ({ textContent: "", append(...children) { this.children = children; } });
vm.runInContext(floatingRender, context);
for (const locale of ["it", "en"]) {
  language.set(locale);
  vm.runInContext("renderFloatingWhatsNew(newsContainer)", context);
  assert.equal(newsContainer.items[0].textContent, `${language.text(release.title)} · ${release.version}`);
  assert.equal(newsContainer.items[1].textContent, language.text(release.summary));
  assert.equal(newsContainer.items.length, release.items.length + 2);
  release.items.forEach((item, i) => {
    assert.equal(newsContainer.items[i + 2].children[0].textContent, language.text(item.title));
    assert.equal(newsContainer.items[i + 2].children[1].textContent, language.text(item.text));
  });
}
assert.notEqual(language.text(release.summary), release.summary);
for (const { title, text } of release.items) {
  assert.notEqual(language.text(title), title);
  assert.notEqual(language.text(text), text);
}

onInstalled({ reason: "install" });
assert.deepEqual(writes, []);
for (const previousVersion of ["2.36.0", ...(release.version === "2.37.1" ? ["2.37.0"] : [])]) {
  writes.length = 0;
  onInstalled({ reason: "update", previousVersion });
  assert.deepEqual(writes, [{ [api.PENDING_KEY]: release.version }]);
}

const html = read("popup.html");
assert.match(html, /id="whatsNewBanner"[^>]+hidden/);
assert.match(html, /id="whatsNewBannerTitle"><\/strong>/);
assert.match(html, /id="whatsNewBannerSummary"><\/span>/);
assert.match(html, /id="openWhatsNewFromAbout"[^>]*>Novità</);
assert.match(popup, /result\[whatsNewApi\.PENDING_KEY\] === releaseVersion/);
assert.match(popup, /result\[whatsNewApi\.LAST_SEEN_KEY\] !== releaseVersion/);
assert.match(popup, /chrome\.storage\.local\.remove\(whatsNewApi\.PENDING_KEY\)/);
assert.match(read("popup.css"), /\.whats-new-banner\[hidden\]/);
assert.ok(manifest.background.scripts.includes("whats-new.js"));

console.log("PASS: update-only banner and Preferences use the same release and summary in both languages");
