import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { pdfjsModules, rejectsFirefoxDynamicImport, rejectsMinifiedJavaScript, verifyOfficialPdfjsDecoders } from "./pdfjs-decoder-integrity.mjs";

const require = createRequire(import.meta.url);
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const JSZip = require(path.join(root, "vendor", "jszip.js"));
const releaseDirectory = path.resolve(root, process.argv[2] || "release");
const expectedBrowsers = ["chrome", "firefox", "edge"];
const expectedEdgeLocales = ["en", "it"];
const sourceManifest = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8"));
const expectedVersion = sourceManifest.version;
const generatedChecksums = [];

function releaseDefinition(source) {
  const context = vm.createContext({});
  vm.runInContext(source, context, { timeout: 1000 });
  return JSON.parse(JSON.stringify(context.PlumePilotWhatsNew));
}

async function validateWhatsNew(zip, browser) {
  const entry = zip.file("whats-new.js");
  if (!entry) throw new Error(`${browser}: Novità mancanti.`);
  const actual = releaseDefinition(await entry.async("string"));
  const expected = releaseDefinition(await readFile(path.join(root, "whats-new.js"), "utf8"));
  if (actual.RELEASE.version !== expectedVersion || JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${browser}: Novità/versione non corrispondono alla definizione sorgente.`);
  }
  if (!actual.RELEASE.title || !actual.RELEASE.summary ||
      !actual.RELEASE.items.length || actual.RELEASE.items.some((item) => !item.title || !item.text)) {
    throw new Error(`${browser}: testo delle Novità incompleto.`);
  }
}
const expectedReadableVendorChecksums = new Map([
  ["vendor/pdf-lib.js", "bb3ee8ff88640cd6f91da2febd8fefa2d537cab5f8ef852500c52241b6cf7514"],
  ["vendor/fontkit.umd.js", "d60739f02b41b636ee0cc2fb79ba589958144f9240e585dbc19e6a3b08d82825"],
  ["vendor/jszip.js", "e2e1be5c22d3f15b0b89e676d3eede94644529996d9898a6b1587c9908a78506"],
]);
const pdfLibSourceMapChecksum = new Map([
  ["vendor/pdf-lib.js.map", "5e870f05e5370d5734bf90eed82a30fdc550e814cdfdaa24a7d98e34fd65e3e0"],
]);
// Used only after the exact upstream file hashes are checked. The exceptions
// apply to a single constructor site and only to the constructor scan.
const auditedFirefoxConstructors = new Map([
  // JSZip 3.10.1 calls its legacy setImmediate shim with a function.
  ["vendor/jszip.js", `callback = new Function("" + callback);`],
  // Fontkit 1.1.1 selects native Function.prototype.bind on supported Firefox.
  ["vendor/fontkit.umd.js", `bound = Function('binder', 'return function (' + boundArgs.join(',') + '){ return binder.apply(this,arguments); }')(binder);`],
]);
const licenseFiles = [
  "LICENSE",
  "THIRD_PARTY_NOTICES.md",
  "assets/fonts/OFL.txt",
  "assets/fonts/STIX-OFL.txt",
  "vendor/fontkit-LICENSE.txt",
  "vendor/jszip-LICENSE.md",
  "vendor/pdf-lib-LICENSE.md",
  "vendor/pdfjs-LICENSE.txt",
  "vendor/standard_fonts/LICENSE_FOXIT",
  "vendor/standard_fonts/LICENSE_LIBERATION",
];

function assertLicenseFiles(zip, label) {
  for (const filename of licenseFiles) {
    if (!zip.file(filename)) throw new Error(`${label}: licenza o avviso mancante: ${filename}.`);
  }
}

function assertNoMinifiedJavaScript(names, label) {
  const minified = names.filter((name) => /(?:^|\/)\S+\.min\.(?:js|mjs)$/i.test(name));
  if (minified.length) {
    throw new Error(`${label}: JavaScript minificato inatteso: ${minified.join(", ")}.`);
  }
}

async function assertFirefoxReviewSafe(zip, names, verifiedDecoders) {
  const findings = [];
  for (const name of names.filter((entry) => /\.(?:js|mjs|html)$/i.test(entry))) {
    const source = await zip.file(name).async("string");
    const auditedConstructor = auditedFirefoxConstructors.get(name);
    const constructorSource = auditedConstructor ? source.replace(auditedConstructor, "") : source;
    const checks = [
      ["eval call", /\beval\s*\(/],
      ["Chromium offscreen API", /\bchrome\.offscreen\b/],
    ];
    for (const [label, pattern] of checks) {
      if (pattern.test(source)) findings.push(`${name}: ${label}`);
    }
    if (/\b(?:new\s+)?Function\s*\(/.test(constructorSource)) findings.push(`${name}: Function constructor`);
    if (rejectsFirefoxDynamicImport(name, source)) findings.push(`${name}: dynamic import`);
    // Both pdf-lib 1.17.1 and this local source map have already been hash-checked.
    const minificationSource = name === "vendor/pdf-lib.js"
      ? source.replace("\n//# sourceMappingURL=pdf-lib.js.map", "")
      : source;
    if (rejectsMinifiedJavaScript(name, minificationSource, verifiedDecoders)) {
      findings.push(`${name}: AMO unknown/minified heuristic`);
    }
    if (!name.startsWith("vendor/") && /\.innerHTML\s*=\s*`[^`]*\$\{/s.test(source)) {
      findings.push(`${name}: dynamic innerHTML template`);
    }
  }
  if (findings.length) {
    throw new Error(`Firefox: costrutti non review-safe:\n- ${findings.join("\n- ")}`);
  }
}

async function assertChecksums(zip, expectedChecksums, label) {
  for (const [filename, expectedChecksum] of expectedChecksums) {
    const entry = zip.file(filename);
    if (!entry) throw new Error(`${label}: file leggibile mancante: ${filename}.`);
    const bytes = await entry.async("nodebuffer");
    const checksum = createHash("sha256").update(bytes).digest("hex");
    if (checksum !== expectedChecksum) throw new Error(`${label}: checksum inatteso: ${filename}.`);
  }
}

function referencedManifestFiles(manifest) {
  const references = new Set();
  for (const value of Object.values(manifest.icons || {})) references.add(value);
  for (const value of Object.values(manifest.action?.default_icon || {})) references.add(value);
  if (manifest.action?.default_popup) references.add(manifest.action.default_popup);
  if (manifest.background?.service_worker) references.add(manifest.background.service_worker);
  for (const value of manifest.background?.scripts || []) references.add(value);
  for (const script of manifest.content_scripts || []) {
    for (const value of script.js || []) references.add(value);
    for (const value of script.css || []) references.add(value);
  }
  for (const resourceGroup of manifest.web_accessible_resources || []) {
    for (const value of resourceGroup.resources || []) references.add(value);
  }
  return references;
}

function assertHtmlReferences(zip, name, source, browser) {
  const page = new URL(name, "https://extension.invalid/");
  const scripts = source.matchAll(/<script\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/gi);
  const links = source.matchAll(/<link\b[^>]*\shref\s*=\s*["']([^"']+)["']/gi);
  for (const [, reference] of [...scripts, ...links]) {
    const url = new URL(reference, page);
    if (url.origin !== page.origin || !zip.file(decodeURIComponent(url.pathname.slice(1)))) {
      throw new Error(`${browser}: risorsa HTML mancante o esterna in ${name}: ${reference}.`);
    }
  }
}

function validateBrowserManifest(manifest, browser) {
  if (manifest.version !== expectedVersion) throw new Error(`${browser}: versione inattesa ${manifest.version}.`);
  if ([...manifest.description].length > 132) throw new Error(`${browser}: description troppo lunga.`);
  if (browser === "firefox") {
    if (manifest.permissions?.includes("offscreen")) throw new Error("Firefox: permesso offscreen inatteso.");
    const gecko = manifest.browser_specific_settings?.gecko;
    if (gecko?.id !== "plumepilot@fabiofloris") throw new Error("Firefox: ID errato.");
    if (gecko?.strict_min_version !== "140.0") throw new Error("Firefox: versione minima errata.");
    if (manifest.browser_specific_settings?.gecko_android?.strict_min_version !== "142.0") {
      throw new Error("Firefox Android: versione minima errata.");
    }
    const permissions = gecko?.data_collection_permissions?.required || [];
    const expected = ["authenticationInfo", "websiteContent", "websiteActivity"];
    if (JSON.stringify(permissions) !== JSON.stringify(expected)) throw new Error("Firefox: dichiarazione dati errata.");
    if (!manifest.background?.scripts || manifest.background?.service_worker) throw new Error("Firefox: background errato.");
    const expectedBackgroundScripts = ["theme-catalogue.js", "achievements.js", "commission-state.js", "sound-settings.js", "whats-new.js", "background.js"];
    if (JSON.stringify(manifest.background.scripts) !== JSON.stringify(expectedBackgroundScripts)) {
      throw new Error("Firefox: commission-state.js deve precedere background.js (dipendenze background incomplete o fuori ordine).");
    }
  } else {
    if (!manifest.permissions?.includes("offscreen")) throw new Error(`${browser}: permesso offscreen mancante.`);
    if (!manifest.background?.service_worker || manifest.background?.scripts) throw new Error(`${browser}: background errato.`);
    if (manifest.browser_specific_settings) throw new Error(`${browser}: configurazione Gecko presente.`);
    if (browser === "edge") {
      if (manifest.name !== "__MSG_extensionName__") throw new Error("Edge: nome localizzato assente.");
      if (manifest.description !== "__MSG_extensionDescription__") throw new Error("Edge: descrizione localizzata assente.");
      if (manifest.action?.default_title !== "__MSG_extensionName__") throw new Error("Edge: titolo azione localizzato assente.");
      if (manifest.default_locale !== "it") throw new Error("Edge: lingua predefinita errata.");
    }
  }
}

for (const browser of expectedBrowsers) {
  const filename = `plumepilot-v${expectedVersion}-${browser}.zip`;
  const bytes = await readFile(path.join(releaseDirectory, filename));
  generatedChecksums.push(`${createHash("sha256").update(bytes).digest("hex")}  ${filename}`);
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
  assertNoMinifiedJavaScript(names, browser);
  const verifiedDecoders = await verifyOfficialPdfjsDecoders(zip, browser);
  if (!zip.file("manifest.json")) throw new Error(`${browser}: manifest.json non è alla radice.`);
  if (names.some((name) => /(?:^|\/)(?:docs|scripts|release|test|tests|security|node_modules)\//.test(name) ||
    /^(?:plumepilot|studywing)-v/.test(name))) {
    throw new Error(`${browser}: struttura o file di sviluppo inattesi.`);
  }
  for (const forbidden of ["AGENTS.md", "exam-alert-test.js", "README.md", "CHANGELOG.md", "INSIDE_PLUMEPILOT.md", "PRIVACY.md", "icons/icon-512.png", "vendor/fontkit-README.md"]) {
    if (zip.file(forbidden)) throw new Error(`${browser}: file ridondante incluso: ${forbidden}.`);
  }
  const manifest = JSON.parse(await zip.file("manifest.json").async("string"));
  validateBrowserManifest(manifest, browser);
  if (manifest.content_scripts?.some((entry) => entry.js?.includes("exam-alert-test.js"))) {
    throw new Error(`${browser}: scorciatoia temporanea N ancora registrata.`);
  }
  await validateWhatsNew(zip, browser);
  await assertChecksums(zip, expectedReadableVendorChecksums, browser);
  if (browser === "firefox") {
    await assertChecksums(zip, pdfLibSourceMapChecksum, browser);
    await assertFirefoxReviewSafe(zip, names, verifiedDecoders);
  }
  if (browser === "edge") {
    const packagedLocales = [...new Set(names.flatMap((name) => {
      const match = name.match(/^_locales\/([^/]+)\/messages\.json$/);
      return match ? [match[1]] : [];
    }))].sort();
    if (JSON.stringify(packagedLocales) !== JSON.stringify([...expectedEdgeLocales].sort())) {
      throw new Error(`Edge: localizzazioni inattese: ${packagedLocales.join(", ") || "nessuna"}.`);
    }
    for (const locale of expectedEdgeLocales) {
      const localeFile = zip.file(`_locales/${locale}/messages.json`);
      if (!localeFile) throw new Error(`Edge: localizzazione ${locale} mancante.`);
      const messages = JSON.parse(await localeFile.async("string"));
      if (!messages.extensionName?.message || !messages.extensionDescription?.message) {
        throw new Error(`Edge: metadati incompleti per la localizzazione ${locale}.`);
      }
      const messageKeys = Object.keys(messages).sort();
      if (JSON.stringify(messageKeys) !== JSON.stringify(["extensionDescription", "extensionName"])) {
        throw new Error(`Edge: chiavi di localizzazione inattese per ${locale}.`);
      }
    }
  } else if (names.some((name) => name.startsWith("_locales/"))) {
    throw new Error(`${browser}: localizzazioni Edge incluse per errore.`);
  }
  for (const reference of referencedManifestFiles(manifest)) {
    const found = reference.includes("*")
      ? names.some((name) => path.posix.matchesGlob(name, reference))
      : zip.file(reference);
    if (!found) throw new Error(`${browser}: file manifest mancante: ${reference}.`);
  }
  for (const name of names.filter((entry) => /\.(?:js|mjs|html)$/i.test(entry) && !entry.startsWith("vendor/"))) {
    const source = await zip.file(name).async("string");
    if (/\beval\s*\(|\bnew\s+Function\s*\(/.test(source)) throw new Error(`${browser}: codice dinamico in ${name}.`);
    if (/<script[^>]+src=["']https?:\/\//i.test(source)) throw new Error(`${browser}: script remoto in ${name}.`);
    if (name.endsWith(".html")) assertHtmlReferences(zip, name, source, browser);
  }
  assertLicenseFiles(zip, browser);
  for (const pdfjsFile of Object.keys(pdfjsModules)) {
    const source = await zip.file(pdfjsFile).async("string");
    if (/scriptTag|ActiveXObject|NullProtoObjectViaActiveX/.test(source)) {
      throw new Error(`${browser}: codice di compatibilità PDF.js legacy inatteso: ${pdfjsFile}.`);
    }
  }
  for (const legacyPdfjsFile of ["vendor/pdf.min.mjs", "vendor/pdf.worker.min.mjs"]) {
    if (zip.file(legacyPdfjsFile)) throw new Error(`${browser}: bundle PDF.js legacy/minificato inatteso: ${legacyPdfjsFile}.`);
  }
  console.log(`${filename}: OK (${names.length} file, manifest alla radice)`);
}

const sourceFilename = `plumepilot-v${expectedVersion}-source.zip`;
const sourceBytes = await readFile(path.join(releaseDirectory, sourceFilename));
generatedChecksums.push(`${createHash("sha256").update(sourceBytes).digest("hex")}  ${sourceFilename}`);
const sourceZip = await JSZip.loadAsync(sourceBytes);
const sourceNames = Object.keys(sourceZip.files).filter((name) => !sourceZip.files[name].dir);
assertNoMinifiedJavaScript(sourceNames, "Sorgente AMO");
await verifyOfficialPdfjsDecoders(sourceZip, "Sorgente AMO");
for (const forbidden of ["AGENTS.md", "exam-alert-test.js", "INSIDE_PLUMEPILOT.md", "scripts/build-inside-plumepilot.mjs"]) {
  if (sourceZip.file(forbidden)) throw new Error(`Sorgente AMO: documentazione pubblica inattesa ${forbidden}.`);
}
for (const required of [
  "manifest.json",
  "AMO_SOURCE_README.md",
  "THIRD_PARTY_NOTICES.md",
  "scripts/build-release.mjs",
  "scripts/validate-release.mjs",
  "scripts/pdfjs-decoder-integrity.mjs",
  "whats-new.js",
]) {
  if (!sourceZip.file(required)) throw new Error(`Sorgente AMO: file mancante ${required}.`);
}
const sourceReadme = await sourceZip.file("AMO_SOURCE_README.md").async("string");
if (!sourceReadme.includes(`PlumePilot ${expectedVersion}`) || !sourceReadme.includes(`plumepilot-v${expectedVersion}-firefox.zip`)) {
  throw new Error("Sorgente AMO: versione o nome del pacchetto non allineati al manifest.");
}
if (Object.keys(sourceZip.files).some((name) => name === ".git" || /(?:^|\/)(?:\.git|release|node_modules|security|test|tests)\//.test(name))) {
  throw new Error("Sorgente AMO: contiene metadati o file di sviluppo, release o dipendenze installate.");
}
await assertChecksums(sourceZip, expectedReadableVendorChecksums, "Sorgente AMO");
await assertChecksums(sourceZip, pdfLibSourceMapChecksum, "Sorgente AMO");
assertLicenseFiles(sourceZip, "Sorgente AMO");
console.log(`${sourceFilename}: OK`);

const expectedArchives = new Set([
  ...expectedBrowsers.map((browser) => `plumepilot-v${expectedVersion}-${browser}.zip`),
  sourceFilename,
]);
const unexpectedArchives = (await readdir(releaseDirectory)).filter(
  (name) => name.endsWith(".zip") && !expectedArchives.has(name),
);
if (unexpectedArchives.length) throw new Error(`Archivi inattesi: ${unexpectedArchives.join(", ")}`);

const checksumManifest = await readFile(path.join(releaseDirectory, "SHA256SUMS.txt"), "utf8");
if (checksumManifest !== `${generatedChecksums.join("\n")}\n`) {
  throw new Error("SHA256SUMS.txt non coincide con gli archivi validati.");
}
console.log("SHA256SUMS.txt: OK");
