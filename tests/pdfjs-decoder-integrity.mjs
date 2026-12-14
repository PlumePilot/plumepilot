import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import {
  pdfjsModules, rejectsFirefoxDynamicImport, rejectsMinifiedJavaScript, verifyOfficialPdfjsDecoders,
} from "../scripts/pdfjs-decoder-integrity.mjs";

const require = createRequire(import.meta.url);
const JSZip = require("../vendor/jszip.js");
const decoder = "jbig2_nowasm_fallback.js";
const decoderPath = "vendor/wasm/" + decoder;
const minified = "const a=1;function b(){return a}export{b};";
const reload = async zip => JSZip.loadAsync(await zip.generateAsync({ type: "nodebuffer" }));

async function vendorZip() {
  const zip = new JSZip();
  for (const name of [...Object.keys(pdfjsModules), decoderPath, "vendor/wasm/openjpeg_nowasm_fallback.js",
    "vendor/wasm/LICENSE_JBIG2", "vendor/wasm/LICENSE_PDFJS_JBIG2",
    "vendor/wasm/LICENSE_OPENJPEG", "vendor/wasm/LICENSE_PDFJS_OPENJPEG"]) {
    zip.file(name, await readFile(new URL("../" + name, import.meta.url)));
  }
  return zip;
}

test("all archives require the same official version, even if all new files are absent", async () => {
  const zip = new JSZip();
  zip.file("vendor/pdf.mjs", "* pdfjsVersion = 5.6.205\n");
  zip.file("vendor/pdf.worker.mjs", "* pdfjsVersion = 5.6.205\n");
  await assert.rejects(verifyOfficialPdfjsDecoders(await reload(zip), "firefox"), /coppia PDF.js 6.5.438 non riconosciuta/);
});

test("copies at an unexpected path or using ZIP traversal are rejected", async () => {
  const clean = await vendorZip();
  const original = await clean.file(decoderPath).async("nodebuffer");
  for (const path of ["vendor/" + decoder, "vendor/wasm/extra/../" + decoder]) {
    const zip = await reload(clean);
    zip.file(path, original);
    await assert.rejects(verifyOfficialPdfjsDecoders(await reload(zip), "firefox"), /percorso decoder PDF.js inatteso/);
  }
  const bytes = await clean.file("vendor/pdf.mjs").async("nodebuffer");
  clean.remove("vendor/pdf.mjs");
  clean.file("vendor/other/../pdf.mjs", bytes);
  await assert.rejects(verifyOfficialPdfjsDecoders(await reload(clean), "firefox"), /coppia PDF.js 6.5.438 non riconosciuta/);
});

test("official 6.5.438 files pass every target and require exact decoder bytes and notices", async () => {
  const zip = await vendorZip();
  const archive = await reload(zip);
  for (const target of ["chrome", "edge", "firefox", "Sorgente AMO"]) {
    const verified = await verifyOfficialPdfjsDecoders(archive, target);
    assert.deepEqual([...verified], [decoderPath, "vendor/wasm/openjpeg_nowasm_fallback.js"]);
    assert.equal(rejectsMinifiedJavaScript(decoderPath, await zip.file(decoderPath).async("string"), verified), false);
    assert.equal(rejectsMinifiedJavaScript("vendor/unapproved.js", minified, verified), true);
  }
  for (const path of [decoderPath, "vendor/wasm/LICENSE_JBIG2"]) {
    const original = await zip.file(path).async("nodebuffer");
    zip.file(path, Buffer.concat([original, Buffer.from(" ")]));
    await assert.rejects(verifyOfficialPdfjsDecoders(await reload(zip), "firefox"), /mancante o alterato/);
    zip.remove(path);
    await assert.rejects(verifyOfficialPdfjsDecoders(await reload(zip), "firefox"), /mancante o alterato/);
    zip.file(path, original);
  }
});

test("both official modules must have the exact version and both digests must match", async () => {
  const zip = await vendorZip();
  for (const name of Object.keys(pdfjsModules)) {
    const original = await zip.file(name).async("string");
    zip.file(name, original + "\n");
    await assert.rejects(verifyOfficialPdfjsDecoders(await reload(zip), "firefox"), /coppia PDF.js 6.5.438 non riconosciuta/);
    zip.file(name, original.replace("pdfjsVersion = 6.5.438", "pdfjsVersion = 5.6.205"));
    await assert.rejects(verifyOfficialPdfjsDecoders(await reload(zip), "firefox"), /coppia PDF.js 6.5.438 non riconosciuta/);
    zip.file(name, original);
  }
});

test("only the two audited Firefox imports are recognized at their exact path and digest", async () => {
  for (const name of Object.keys(pdfjsModules)) {
    const original = await readFile(new URL("../" + name, import.meta.url), "utf8");
    assert.equal(rejectsFirefoxDynamicImport(name, original), false);
    assert.equal(rejectsFirefoxDynamicImport("vendor/other/" + name.split("/").at(-1), original), true);
    assert.equal(rejectsFirefoxDynamicImport(name, original + "\n"), true);
    assert.equal(rejectsFirefoxDynamicImport(name, original + "\nimport(other);"), true);
    assert.equal(rejectsFirefoxDynamicImport(name, original.replace("/*@vite-ignore*/", "/* changed */")), true);
  }
  assert.equal(rejectsFirefoxDynamicImport("unrelated.js", 'import("./local.mjs")'), false);
  assert.equal(rejectsFirefoxDynamicImport("unrelated.js", "import(other)"), true);
});
