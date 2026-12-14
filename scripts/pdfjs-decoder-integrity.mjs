import { createHash } from "node:crypto";

const version = "6.5.438";
export const pdfjsModules = Object.freeze({
  "vendor/pdf.mjs": "cbabeebf4df66f3fe736f2fa2792d332e019a878b0aa88d5e2be17d439079de4",
  "vendor/pdf.worker.mjs": "43710009ea26bfbcb615524946e46e3aaf8ad927514f5e465e8ff6d18044ffe9",
});
const auditedImports = new Map([
  ["vendor/pdf.mjs", [
    "import(",
    "      /*webpackIgnore: true*/",
    "      /*@vite-ignore*/",
    "      this.workerSrc)",
  ].join("\n")],
  ["vendor/pdf.worker.mjs", [
    "import(",
    "    /*webpackIgnore: true*/",
    "    /*@vite-ignore*/",
    "    `${WasmImage.#wasmUrl}${this._noWasmFilename}`)",
  ].join("\n")],
]);
const decoderDirectory = "vendor/wasm/";
const decoders = [
  ["jbig2_nowasm_fallback.js", "70150223396487e1ccfef7eac61fc780074ad7fcc9e843b702a8a3bc23107494"],
  ["openjpeg_nowasm_fallback.js", "2855f1590e7fd7abbbf204cd13a5c09d30c92fe2c9313fb72b64aa763fe8b4f3"],
];
const licenses = [
  ["LICENSE_JBIG2", "9e66b7f1b934a28b37f3bc4dac97915de1674271e79a0a88182a18ed9731b4d1"],
  ["LICENSE_OPENJPEG", "a6af136f3e15038a666b61f376612a07d9a4e48cb7c01adbf3e33b3f14ab49b6"],
  ["LICENSE_PDFJS_JBIG2", "aad3cce09842e00e9e11ad5e8fef8cc02fbc3a3768fe2f007443b9cee37aaee5"],
  ["LICENSE_PDFJS_OPENJPEG", "717fc62da03292dbb4dd0c8280bd4ce7bb8550dcf31d772bc93455fb50313425"],
];
const approvedPaths = new Set(decoders.map(([name]) => decoderDirectory + name));
const decoderNames = new Set(decoders.map(([name]) => name));

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const hasPinnedVersion = bytes => bytes.includes(`* pdfjsVersion = ${version}\n`);

export async function verifyOfficialPdfjsDecoders(zip, label) {
  const found = Object.keys(zip.files).filter(name =>
    decoderNames.has(name.split(/[\\/]/).at(-1).toLowerCase()));
  for (const name of found) {
    if (!approvedPaths.has(name) || zip.file(name)?.unsafeOriginalName !== name) {
      throw new Error(`${label}: percorso decoder PDF.js inatteso: ${name}.`);
    }
  }

  for (const [name, checksum] of Object.entries(pdfjsModules)) {
    const entry = zip.file(name);
    if (!entry || entry.unsafeOriginalName !== name) {
      throw new Error(`${label}: coppia PDF.js ${version} non riconosciuta: ${name}.`);
    }
    const bytes = await entry.async("nodebuffer");
    if (!hasPinnedVersion(bytes) || digest(bytes) !== checksum) {
      throw new Error(`${label}: coppia PDF.js ${version} non riconosciuta: ${name}.`);
    }
  }

  for (const [basename, checksum] of [...decoders, ...licenses]) {
    const name = decoderDirectory + basename;
    const entry = zip.file(name);
    if (!entry || entry.unsafeOriginalName !== name || digest(await entry.async("nodebuffer")) !== checksum) {
      throw new Error(`${label}: decoder PDF.js mancante o alterato, o licenza inattesa: ${name}.`);
    }
  }

  return new Set(approvedPaths);
}

export function rejectsFirefoxDynamicImport(name, source) {
  const findings = [...source.matchAll(/\bimport\s*\(\s*(?!["'`])/g)];
  if (!findings.length) return false;
  const audited = auditedImports.get(name);
  // Only the audited occurrence can pass. Every other import remains subject
  // to the same scan, including in these two pinned modules.
  return findings.length !== 1 || !audited ||
    !source.startsWith(audited, findings[0].index) ||
    !hasPinnedVersion(source) || digest(source) !== pdfjsModules[name];
}

export function rejectsMinifiedJavaScript(name, source, verifiedDecoders) {
  if (!name.endsWith(".js") || verifiedDecoders.has(name)) return false;
  if (/\/\/[#@]\s*sourceMappingURL\s*=/.test(source)) return true;
  const normalized = source.replace(/\/\*[\s\S]*?\*\/|\/\/.+/g, "");
  const lines = normalized.split("\n").slice(0, 29);
  if (!lines.length) return false;
  const indented = lines.filter(line => /^\s+/.test(line)).length;
  const huge = lines.filter(line => line.length >= 500).length;
  return (indented / (lines.length + 1)) * 100 < 20 || huge > 4;
}
