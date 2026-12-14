# PlumePilot — Third-party notices

PlumePilot è distribuito sotto GPL-3.0-only. I componenti elencati in questo documento rimangono soggetti alle rispettive licenze.

I checksum identificano i file della distribuzione PlumePilot 2.37.0. JSZip, Fontkit, pdf-lib e PDF.js sono copie byte per byte delle rispettive release ufficiali in tutti i pacchetti browser. I font derivati sono indicati nelle rispettive sezioni.

## pdf-lib 1.17.1

- Uso: creazione, unione e metadati dei PDF.
- Licenza: MIT.
- Progetto e release: <https://github.com/Hopding/pdf-lib/tree/v1.17.1>
- Pacchetto ufficiale: <https://www.npmjs.com/package/pdf-lib/v/1.17.1>
- Archivio npm ufficiale: <https://registry.npmjs.org/pdf-lib/-/pdf-lib-1.17.1.tgz> (`dist/pdf-lib.js`, `dist/pdf-lib.js.map`).
- File: `vendor/pdf-lib.js`.
- SHA-256: `bb3ee8ff88640cd6f91da2febd8fefa2d537cab5f8ef852500c52241b6cf7514`.
- Mappa ufficiale con i sorgenti incorporati per i revisori, inclusa nel pacchetto Firefox e nell'archivio sorgente: `vendor/pdf-lib.js.map`, SHA-256 `5e870f05e5370d5734bf90eed82a30fdc550e814cdfdaa24a7d98e34fd65e3e0`.
- Testo della licenza: `vendor/pdf-lib-LICENSE.md`.

## @pdf-lib/fontkit 1.1.1

- Uso: incorporamento dei font nei PDF dei test.
- Licenza: MIT.
- Progetto: <https://github.com/Hopding/fontkit>
- Pacchetto ufficiale: <https://www.npmjs.com/package/@pdf-lib/fontkit/v/1.1.1>
- Archivio npm ufficiale: <https://registry.npmjs.org/@pdf-lib/fontkit/-/fontkit-1.1.1.tgz> (`dist/fontkit.umd.js`).
- Sorgente leggibile della versione: cartelle `es/` e `lib/` nello stesso archivio npm 1.1.1.
- File: `vendor/fontkit.umd.js`.
- SHA-256: `d60739f02b41b636ee0cc2fb79ba589958144f9240e585dbc19e6a3b08d82825`.
- Testo della licenza: `vendor/fontkit-LICENSE.txt`.
- Metadati della release: `vendor/fontkit-package.json`.

## PDF.js 6.5.438

- Uso: lettura, estrazione e rendering locale delle dispense per EPUB tramite un worker dell’estensione.
- Distribuzione e sorgenti: [tag v6.5.438](https://github.com/mozilla/pdf.js/tree/v6.5.438), commit `0a4153349dc473ba950fc17941c5ca7eda43c1de`.
- [ZIP ufficiale standard](https://github.com/mozilla/pdf.js/releases/download/v6.5.438/pdfjs-6.5.438-dist.zip), SHA-256 `fcbe9ba21d9911843e3502adc178a7f549a524a4055f887bedc942e5490c6ba1`.
- [Tarball npm ufficiale](https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz), SHA-256 `7461aefcd27c4ef0dd76f9ca5760f09466eb6b3f934432670c12132e7b3d6faa`.
- Licenza PDF.js Apache-2.0 in `vendor/pdfjs-LICENSE.txt`. CMap Adobe con condizioni BSD in `vendor/cmaps/LICENSE`.

| File locale, identico su Chrome, Firefox ed Edge | Path nel tarball npm | SHA-256 |
| --- | --- | --- |
| `vendor/pdf.mjs` | `package/build/pdf.mjs` | `cbabeebf4df66f3fe736f2fa2792d332e019a878b0aa88d5e2be17d439079de4` |
| `vendor/pdf.worker.mjs` | `package/build/pdf.worker.mjs` | `43710009ea26bfbcb615524946e46e3aaf8ad927514f5e465e8ff6d18044ffe9` |
| `vendor/wasm/jbig2_nowasm_fallback.js` | `package/wasm/jbig2_nowasm_fallback.js` | `70150223396487e1ccfef7eac61fc780074ad7fcc9e843b702a8a3bc23107494` |
| `vendor/wasm/openjpeg_nowasm_fallback.js` | `package/wasm/openjpeg_nowasm_fallback.js` | `2855f1590e7fd7abbbf204cd13a5c09d30c92fe2c9313fb72b64aa763fe8b4f3` |

- **JBIG2 e CCITT.** Il [file generato nel tag](https://github.com/mozilla/pdf.js/blob/v6.5.438/external/jbig2/jbig2_nowasm_fallback.js) coincide con il tarball. Il [wrapper e la ricetta upstream](https://github.com/mozilla/pdf.js.jbig2/tree/d11108f08f8a979b3ff9cbc209783ab05927c37b) indicano [PDFium a `bb1f9f71`](https://pdfium.googlesource.com/pdfium/+/bb1f9f71e7b15afdd5937adf8cfe5807522b882f/). Avvisi PDFium BSD/Apache in `vendor/wasm/LICENSE_JBIG2`, licenza wrapper Apache-2.0 in `vendor/wasm/LICENSE_PDFJS_JBIG2`.
- **JPEG 2000.** Il [file generato nel tag](https://github.com/mozilla/pdf.js/blob/v6.5.438/external/openjpeg/openjpeg_nowasm_fallback.js) coincide con il tarball. Il [wrapper, le patch e la ricetta upstream](https://github.com/mozilla/pdf.js.openjpeg/tree/d5f16ba380391d4e32b51834e2e0afa796e402d8) indicano [OpenJPEG a `8314119b`](https://github.com/uclouvain/openjpeg/tree/8314119b067c0fc77834731168daaebd379fdb12). Licenze BSD a due clausole in `vendor/wasm/LICENSE_OPENJPEG` e `vendor/wasm/LICENSE_PDFJS_OPENJPEG`.

Le ricette coeve identificano sorgenti e patch, ma il digest effettivo della toolchain dei due generati non è attestato. Il packaging offline copia gli artefatti ufficiali e non ricompila i decoder. [Aggiornamento upstream dei decoder](https://github.com/mozilla/pdf.js/pull/22175)

## JSZip 3.10.1

- Uso: creazione dei pacchetti EPUB e degli archivi di release.
- Licenza: MIT oppure GPL-3.0.
- Progetto e tag: <https://github.com/Stuk/jszip/tree/v3.10.1>
- Pacchetto ufficiale: <https://www.npmjs.com/package/jszip/v/3.10.1>
- Archivio npm ufficiale: <https://registry.npmjs.org/jszip/-/jszip-3.10.1.tgz> (`dist/jszip.js`).
- File: `vendor/jszip.js`.
- SHA-256: `e2e1be5c22d3f15b0b89e676d3eede94644529996d9898a6b1587c9908a78506`.
- Avvisi di licenza: `vendor/jszip-LICENSE.md`.

## Pixelify Sans

- Uso: titoli e controlli brevi della modalità Gaming.
- Licenza: SIL Open Font License 1.1.
- Progetto: <https://github.com/eifetx/Pixelify-Sans>
- File: `assets/fonts/pixelify-sans-latin.ttf`.
- SHA-256: `d941c77301c1569ddb7b3735cc53e5e050bce22632dde64f2f7934458b6532a6`.
- Testo della licenza: `assets/fonts/OFL.txt`.

## Font standard PDF.js

I font nella cartella `vendor/standard_fonts/` provengono dalla distribuzione `pdfjs-dist` 6.5.438 e sono utilizzati localmente per il rendering e la generazione dei PDF.

- Liberation Sans: licenza in `vendor/standard_fonts/LICENSE_LIBERATION`.
- Font Foxit: licenza in `vendor/standard_fonts/LICENSE_FOXIT`.
- Sorgente della distribuzione: <https://www.npmjs.com/package/pdfjs-dist/v/6.5.438>

## PlumePilot Math — derivato da STIX Two Math 2.13b171

- Uso: copertura dei caratteri matematici Unicode nel testo XHTML degli EPUB sperimentali; il font viene incorporato una sola volta e solo se necessario.
- Licenza: SIL Open Font License 1.1.
- Progetto e versione sorgente: <https://github.com/stipub/stixfonts/tree/v2.13b171>.
- File sorgente ufficiale: `fonts/static_otf/STIXTwoMath-Regular.otf` nel tag indicato.
- SHA-256 del sorgente ufficiale: `3a5f3f26f40d5698b3c62dd085d48d6663696a3f80825aab8b553d5097518e8c`.
- File derivato incluso: `assets/fonts/plumepilot-math.otf` (440.520 byte, 2.270 punti Unicode).
- SHA-256 del derivato: `00efd7176a78925659afb5a424e8db4ec564acaa7f10451967ed022bf5c87303`.
- Modifiche: sottoinsieme dei glifi matematici e greci, rimozione delle tabelle di composizione MATH non utilizzate e rinomina della famiglia/PostScript in **PlumePilot Math**, rispettando i nomi riservati della licenza.
- Testo originale della licenza e copyright: `assets/fonts/STIX-OFL.txt`, incluso anche nell'EPUB quando il font è incorporato.
- Script leggibile di preparazione: `scripts/build-epub-math-font.py`; richiede FontTools solo come strumento offline e verifica il checksum del sorgente. La copertura effettiva del font è registrata in `epub-math-coverage.mjs` e verificata da `scripts/validate-epub-math-font.py`.

## Sleigh bells hit — Selector

- Uso volontariamente attribuito per le notifiche sonore e il minigioco Pausa?.
- File distribuito `assets/audio/sleigh-bells.mp3`.
- Titolo originale “Sleigh bells hit”, autore Selector. [Freesound](https://freesound.org/people/Selector/sounds/369506/)
- Versione adattata dal maintainer di PlumePilot per le notifiche e il minigioco, convertita in MP3 mono e ottimizzata per la distribuzione.
- Licenza dell’originale e della versione adattata CC0 1.0 Universal. [Licenza](https://creativecommons.org/publicdomain/zero/1.0/)

## Verifica per la revisione AMO

Prima di ogni invio a Firefox Add-ons occorre verificare che le copie sorgente siano identiche alle release ufficiali indicate e riportare questi collegamenti nelle **Notes for Reviewers**. Le copie sorgente della candidata PlumePilot 2.34.0 devono essere verificate con `npm pack` e `cmp` contro i percorsi elencati prima dell’upload definitivo; il pacchetto Firefox risultante deve inoltre superare lo scan review-safe di `scripts/validate-release.mjs`.
