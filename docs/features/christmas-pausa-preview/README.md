# Pausa? · Natale / Christmas

Schermate di partite sintetiche allo stesso istante in Chromium 154. Standard e Gaming sono stati acquisiti dalla base XMAS-01. Le varianti Natale mostrano gli stessi sprite e lo stesso livello con gli sfondi invernali.

Screenshots from the same point in a scripted flight in Chromium 154. Standard and Gaming come from the XMAS-01 baseline. The Christmas variants show the same sprites and level against the winter scenes.

| Stile / Style | Chiaro / Light | Scuro / Dark |
| --- | --- | --- |
| Standard | [EN](standard-light.png) | [EN](standard-dark.png) |
| Gaming | [IT](gaming-light.png) | [IT](gaming-dark.png) |
| Natale / Christmas | [IT](christmas-light.png) | [IT](christmas-dark.png) |

## Misure / Measurements

Una sessione per variante, 270 frame di riscaldamento e 900 frame misurati con la stessa sequenza di comandi. I tempi indicano il lavoro CPU del callback, inclusi aggiornamento del gioco e invio dei comandi Canvas. L’heap JS è rilevato dopo GC con `Runtime.getHeapUsage`. Il browser usa timer a risoluzione limitata. Questi contatori descrivono CPU e V8 nel fixture e la stima RGBA copre le immagini decodificate.

Each variant ran 270 warm-up frames and 900 timed frames with the same input sequence. Timing measures the frame callback’s CPU work, including game updates and Canvas command submission. `Runtime.getHeapUsage` reports JavaScript heap after GC. The fixture measures CPU and V8 with browser timer granularity. Decoded graphics use the separate RGBA estimate.

| Stile / Style | Aspetto / Appearance | Media CPU / CPU mean (ms) | CPU p95 (ms) | JS heap (bytes) | Asset attivi / Active assets (bytes) |
| --- | --- | ---: | ---: | ---: | ---: |
| Standard | Light | 0.494 | 0.200 | 2,350,380 | 3,352 |
| Gaming | Light | 0.269 | 0.200 | 2,349,528 | 3,352 |
| Christmas | Light | 0.069 | 0.200 | 2,342,036 | 8,123 |
| Standard | Dark | 0.267 | 0.200 | 2,360,200 | 3,385 |
| Gaming | Dark | 0.338 | 0.200 | 2,359,352 | 3,385 |
| Christmas | Dark | 0.077 | 0.200 | 2,341,896 | 8,788 |

Tutti i campioni hanno raccolto 12 dispense, 2 test e 1 obiettivo, con 71 secondi sul timer. L’heap durante i cambi di aspetto era 1.751.708 byte prima e 1.808.128 dopo tre cambi. Il fixture ha registrato il rilascio dei quattro sfondi sostituiti durante l’intera prova, inclusa l’uscita da Natale. [Risultati grezzi](performance.json)

Every sample finished with 12 handouts, 2 quizzes, 1 objective, and 71 seconds left. The switching scenario measured 1,751,708 bytes of JS heap before and 1,808,128 after three appearance changes. The fixture recorded four released background sources across that scenario, including the switch out of Christmas. [Raw measurements](performance.json)

I due PNG invernali totalizzano 10.174 byte. La variante attiva aggiunge circa 0,37 MiB di pixel RGBA, rispetto a circa 0,04 MiB per gli sprite originali. Due sfondi possono coesistere durante un cambio, per circa 0,73 MiB di pixel RGBA aggiuntivi. Canvas e memoria interna del browser sono distinti da queste stime.

The winter PNGs total 10,174 bytes. The active variant adds about 0.37 MiB of RGBA pixels over about 0.04 MiB for the original sprites. During a switch, two winter images can temporarily coexist at about 0.73 MiB of additional RGBA pixels. Canvas and browser-internal memory are separate from these estimates.

Rigenera schermate e misure con `scripts/check-pausa-christmas-browser.mjs` passando i percorsi a Playwright, Chromium, al checkout base tramite `--baseline-root` e alla cartella di destinazione tramite `--output-dir`. [Guida ai temi](../theme-system.md)

Regenerate screenshots and measurements with `scripts/check-pausa-christmas-browser.mjs`. Pass the Playwright and Chromium paths, a baseline checkout through `--baseline-root`, and the destination through `--output-dir`. [Theme guide](../theme-system.md)
