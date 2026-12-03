# Pausa? · Neve e slitta / Snow and sleigh

Catture a 1080 × 610 in Chromium 154 da partite sintetiche. La neve è leggera in entrambe le varianti Natale. La serie della slitta mostra l’ingresso da destra, il passaggio sopra la luna e l’uscita a sinistra. Gli oggetti di gioco restano davanti alla silhouette.

These captures use scripted flights in Chromium 154 at a 1080 × 610 viewport. Both Christmas appearances have light snow. The sleigh series shows entry from the right, the crossing above the moon, and exit to the left. Gameplay objects draw in front of the silhouette.

| Stile / Style | Chiaro / Light | Scuro / Dark |
| --- | --- | --- |
| Standard | [Light](standard-light.png) | [Dark](standard-dark.png) |
| Gaming | [Light](gaming-light.png) | [Dark](gaming-dark.png) |
| Natale con neve / Christmas with snow | [Chiaro](christmas-light.png) | [Scuro](christmas-dark.png) |
| Movimento ridotto / Reduced motion | [Chiaro](christmas-light-reduced-motion.png) | [Scuro](christmas-dark-reduced-motion.png) |

[Ingresso / Entry](sleigh-entry.png) · [Centro e luna / Center and moon](sleigh-center.png) · [Uscita / Exit](sleigh-exit.png) · [Passaggio completo / Full crossing (GIF)](sleigh-crossing.gif)

## Misure / Measurements

Il fixture confronta il checkout XMAS-02 `de50f0270a951cb637f50101b7ae38bb89af8540` con XMAS-03. Usa gli stessi input a 60 Hz simulati, 1.850 frame di avvio e 900 frame misurati da circa 31 a 46 secondi di gioco. I tempi indicano il lavoro del callback CPU, inclusi aggiornamento del gioco e invio dei comandi Canvas, con la risoluzione di `performance.now()`. L’heap JS proviene da `Runtime.getHeapUsage` dopo GC. Tutte le partite complete hanno ottenuto 11 dispense, 1 test e 4 obiettivi, per 16 raccolti e 5 CFU di Plume.

The fixture compares XMAS-02 at `de50f0270a951cb637f50101b7ae38bb89af8540` with XMAS-03. It uses the same inputs at a simulated 60 Hz, with 1,850 warm-up frames and 900 timed frames from about 31 to 46 seconds of game time. Timing covers CPU work in the callback, including gameplay updates and Canvas command submission, at the resolution of `performance.now()`. JS heap comes from `Runtime.getHeapUsage` after GC. Every full run ended with 11 handouts, 1 quiz and 4 objectives, for 16 collectibles and 5 Plume credits.

| Build | Variante / Appearance | Movimento / Motion | CPU media / Mean (ms) | CPU p95 (ms) | JS heap (bytes) |
| --- | --- | --- | ---: | ---: | ---: |
| XMAS-02 | Chiaro / Light | Normale / Default | 0.046 | 0.100 | 2,388,756 |
| XMAS-03 | Chiaro / Light | Normale / Default | 0.058 | 0.200 | 2,409,712 |
| XMAS-03 | Chiaro / Light | Ridotto / Reduced | 0.040 | 0.100 | 2,400,848 |
| XMAS-02 | Scuro / Dark | Normale / Default | 0.033 | 0.100 | 2,388,688 |
| XMAS-03 | Scuro / Dark | Normale / Default | 0.047 | 0.100 | 2,421,820 |
| XMAS-03 | Scuro / Dark | Ridotto / Reduced | 0.059 | 0.100 | 2,402,776 |

Un secondo campione ha misurato 240 intervalli reali di `requestAnimationFrame` durante il passaggio della slitta. La mediana era 16,7 ms su entrambe le build e il p95 era 16,7 ms su XMAS-02 e 16,8 ms su XMAS-03. Nessun intervallo ha superato 1,5 volte la mediana. Il browser headless fornisce la cadenza dei callback, mentre i frame composti e presentati dal browser restano fuori da questa misura. [Dati grezzi](performance.json)

A separate sample measured 240 real `requestAnimationFrame` intervals during the sleigh crossing. The median was 16.7 ms on both builds, and p95 was 16.7 ms on XMAS-02 and 16.8 ms on XMAS-03. No interval exceeded 1.5 times the median. Headless measurements cover callback cadence. Composited and presented frame counts remain outside this measurement. [Raw data](performance.json)

Dopo un ciclo di avvio, sei cicli Chiaro → Scuro → Chiaro hanno aggiunto 36.564 byte di heap JS su XMAS-02 e 36.512 su XMAS-03. Il fixture ha registrato il rilascio del PNG della slitta a ogni uscita da Scuro. Gli sprite condivisi hanno mantenuto una singola richiesta durante il test. Questi contatori descrivono il fixture e V8, con variazioni da timer e GC.

After one warm-up cycle, six Light → Dark → Light cycles added 36,564 bytes of JS heap on XMAS-02 and 36,512 on XMAS-03. The fixture recorded the sleigh PNG release on each exit from Dark. Shared sprites made a single request during the test. These figures describe the fixture and V8, with variation from the timer and GC.

## Asset e stime / Assets and estimates

Il PNG GPL-3.0-only della slitta misura 108 × 19 pixel e occupa 385 byte. Lo genera `scripts/build-pausa-christmas-art.py`. Gli asset natalizi totalizzano 11.872 byte compressi, inclusi i due loghi WebP. Lo sprite aggiunge 8.208 byte decodificati secondo `larghezza × altezza × 4`. L’impronta decorativa stimata, inclusi sfondo e astro della variante attiva, è 0,373 MiB in Chiaro e 0,379 MiB in Scuro. Durante un cambio le due scene richiedono fino a circa 0,751 MiB. La neve usa rettangoli Canvas e dati JS riutilizzati. Queste stime coprono i pixel delle immagini, con la memoria interna del browser misurata separatamente quando disponibile.

The GPL-3.0-only sleigh PNG is 108 × 19 pixels and 385 bytes. It is generated by `scripts/build-pausa-christmas-art.py`. Christmas artwork totals 11,872 compressed bytes, including both WebP logos. The sleigh adds 8,208 estimated decoded bytes at `width × height × 4`. Including the backdrop and celestial sprite, the active decorative images total an estimated 0.373 MiB in Light and 0.379 MiB in Dark. Two scenes temporarily coexist at about 0.751 MiB during a switch. Snow uses Canvas rectangles and reused JS data. These estimates cover image pixels, with internal browser memory measured separately where available.

## Riproduzione / Reproduction

Esegui `scripts/check-pausa-christmas-browser.mjs` con `--playwright`, `--browser`, `--baseline-root` e `--output-dir`. Aggiungi `--record-crossing` per produrre 85 PNG del canvas in `crossing-frames/` a 7,5 fotogrammi al secondo. Converti la sequenza con FFmpeg con ridimensionamento nearest-neighbor. I pacchetti runtime escludono queste catture. [Guida ai temi](../theme-system.md)

Run `scripts/check-pausa-christmas-browser.mjs` with `--playwright`, `--browser`, `--baseline-root` and `--output-dir`. Add `--record-crossing` to write 85 canvas PNGs in `crossing-frames/` at 7.5 frames per second. Convert the sequence with FFmpeg using nearest-neighbor scaling. The runtime packages exclude these captures. [Theme guide](../theme-system.md)

## Ritocchi finali / Final polish

Nel nuovo campione la media CPU con audio disattivato è 0,042 ms in Chiaro e 0,052 ms in Scuro, con p95 di 0,1 e 0,2 ms. La mediana e il p95 della cadenza in Scuro sono 16,7 e 16,8 ms. Il fixture ha stimato tre callback mancanti su 240 intervalli. Le prove audio separate verificano la pianificazione e la cancellazione delle voci con Web Audio simulato. [Misure del nuovo campione](performance-polish.json)

In the new sample, mean CPU callback time with audio muted was 0.042 ms in Light and 0.052 ms in Dark, with p95 at 0.1 and 0.2 ms. Dark cadence median and p95 were 16.7 and 16.8 ms. The fixture estimated three missed callbacks across 240 intervals. Separate tests verified voice scheduling and cancellation with simulated Web Audio. [New sample measurements](performance-polish.json)

L’albero pesa 517 byte compressi e circa 4 KiB decodificati per copia. Gli asset natalizi totalizzano 12.389 byte. La registrazione dei campanelli pesa 13.836 byte e usa il contesto audio esistente con un solo buffer decodificato. [Intestazioni aggiornate](../christmas-theme-preview/README.md)

The tree adds 517 compressed bytes and an estimated 4 KiB decoded per copy. Christmas artwork totals 12,389 bytes. The 13,836-byte bell recording uses the existing audio context and a single decoded buffer. [Updated headers](../christmas-theme-preview/README.md)
