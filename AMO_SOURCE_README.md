# PlumePilot 2.37.1 — AMO source submission

This archive is provided privately to Mozilla Add-ons reviewers. PlumePilot ships readable first-party JavaScript. The release build selects runtime files, creates the browser-specific manifest, configures the Firefox audio fallback described below, and writes deterministic ZIP archives.

## Build environment

- Recommended operating system: Ubuntu 24.04 LTS.
- Node.js: 24.x.
- npm: not required.
- Network access: not required.
- CPU architecture: architecture-independent JavaScript build.

All code and tools required by the build are included in this archive. The build script imports the bundled readable JSZip 3.10.1 distribution from `vendor/jszip.js`.

## Reproduce the Firefox package

From the root of the extracted source archive, run:

```bash
node scripts/build-release.mjs
```

The Firefox package is generated at:

```text
release/plumepilot-v2.37.1-firefox.zip
```

The output directory must not already contain ZIP files or `SHA256SUMS.txt`. To use another empty directory:

```bash
node scripts/build-release.mjs --output-dir=dist
```

## Validate the release

For the default output directory, run:

```bash
node scripts/validate-release.mjs
```

For a custom output directory, pass the path explicitly:

```bash
node scripts/validate-release.mjs dist
```

The validator checks browser-specific manifests, referenced runtime files, absence of remote scripts and dynamic first-party code, licenses, the AMO source archive structure, and all entries in `SHA256SUMS.txt`.

The ZIP writer uses a fixed timestamp, stable file ordering, DEFLATE level 9, and the UNIX platform flag. A compatible Node.js runtime therefore produces the same Firefox archive byte for byte. Compare the generated SHA-256 with the value supplied in the AMO version notes.

## Novità

Chrome, Edge, and Firefox package the same `whats-new.js` definition. The update banner and the Preferences dialog read its version and summary. The Italian and English text describes the Christmas theme and tab ornaments, winter scenery and decorative effects in Pausa?, the Sleigh bells notification sound, smoother Gaming animations, reorganized exam results with a year filter, export improvements, strengthened extension security, and improved exam board monitoring with a configurable 5- or 10-minute interval. The floating menu also reads the shared release definition.

## Firefox audio compatibility

`scripts/build-release.mjs` makes a single exact-match change to first-party `background.js` for Firefox. It selects the existing tab-based audio fallback because Firefox lacks the Chromium offscreen API. The build fails if the expected source fragment is missing or ambiguous.

The Firefox validator checks the complete archive. For JSZip 3.10.1 and Fontkit 1.1.1, it recognises one legacy constructor site each only after verifying the exact vendor path and file digest. JSZip's scheduler uses a function callback. Fontkit selects native `Function.prototype.bind` in supported Firefox versions. The application does not invoke Fontkit's eval reference. Firefox's Manifest V3 CSP remains in effect. The validator scans all other sites and both complete files for the other restricted constructs.

## Third-party libraries

JSZip 3.10.1, Fontkit 1.1.1, pdf-lib 1.17.1 and PDF.js 6.5.438 are packaged as unchanged files from official releases. The Firefox package and this source archive include pdf-lib's official source map with readable source content. All four archives contain the same PDF.js API, worker and decoder files. `THIRD_PARTY_NOTICES.md` provides, for every component:

- name and exact version;
- exact file path inside the official npm archive;
- official npm archive and readable tagged source links, or readable versioned source included in the exact npm archive;
- license and local license file;
- SHA-256 of the bundled file.

### PDF.js 6.5.438 reviewer notes

The EPUB builder uses the official PDF.js API and worker through its own packaged module worker. The application passes the worker port and a copy of the input bytes. A worker startup failure stops conversion. The application disables PDF.js renderer workers, XFA and Wasm compilation. Its decoder directory is a fixed extension URL. Only the two packaged JS decoder filenames are usable through the upstream decoder selection. A local catalog limits font and CMap reads. There is no runtime download of executable code.

The Firefox validator scans both modules. It recognizes the two audited dynamic-import constructs only at their exact path, version and SHA-256. The fake-worker import is outside the configured explicit-port path. The decoder import resolves to the fixed packaged directory. The minification heuristic recognizes the two official generated decoder files by exact path and SHA-256. Other checks still apply to all four files.

Verify the official artifacts and corresponding readable source references in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md#pdfjs-65438). The official release ZIP and npm tarball have pinned hashes. The npm provenance check verifies the distribution against the Mozilla release commit. The referenced decoder build recipes identify readable component sources and patches. The exact upstream toolchain revisions used for those released decoder bytes have not been independently established. The offline archive build copies the original files and reproduces the extension packages byte for byte. It does not rebuild the upstream decoders. Store acceptance is subject to reviewer verification.

Before submission, run `web-ext lint` on the generated Firefox 2.37.1 package and review its actual errors and warnings. Document any warnings for reviewers when relevant; a zero-warning result is not required for AMO approval. Local lint is separate from AMO's own automated and manual review.

## EPUB math font

The regional EPUB converter bundles `assets/fonts/plumepilot-math.otf`, a renamed mathematical/Greek subset derived from STIX Two Math 2.13b171 under SIL OFL 1.1. `THIRD_PARTY_NOTICES.md` records the tagged upstream source, source and derived checksums, modifications, and license location. This font is the documented exception to the unmodified third-party distributions described above.

The extension uses the packaged font locally and embeds it only when generated XHTML contains mathematical characters. It adds no permissions or runtime downloads. Python and FontTools are offline development tools, not extension dependencies; the normal release build uses the already included font.

To independently regenerate it, install FontTools, obtain the pinned upstream OTF, and run the readable script from the source root:

```bash
python scripts/build-epub-math-font.py /path/to/STIXTwoMath-Regular.otf
python scripts/validate-epub-math-font.py
```

The preparation script verifies the upstream checksum before subsetting and writes the coverage module used by the runtime. Complex formulas remain raster images; no MathML layout or equation recognition is added.

## Runtime/source separation

Browser packages contain the selected runtime, required assets and notices. This source archive additionally includes the build and validation scripts, source icon, vendor metadata and this README. Development tests and synthetic fixtures remain in the development repository. The exact exclusions are in `scripts/build-release.mjs`.
