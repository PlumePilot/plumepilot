# Temi e presentazione di Pausa?

## Fonti di verità

`theme-catalogue.js` espone `PlumePilotThemes`. Il catalogo di produzione offre Standard, Gaming e Natale, denominato Christmas in inglese. I tre stili usano gli stessi controlli per l’aspetto Sistema, Chiaro e Scuro. Natale è disponibile tutto l’anno e la sua scheda mostra entrambe le palette e il sottotitolo «Un tocco di Natale».

La preferenza `themePreference` conserva i valori `system`, `light`, `dark`. `visualStyle` conserva l’ultimo stile Standard o Gaming. Il selettore salva solo `extensionTheme: "christmas"` quando si sceglie Natale. Scegliere Standard o Gaming scrive in modo atomico il relativo `visualStyle` e azzera `extensionTheme`. Installazioni precedenti e identificatori sconosciuti continuano a usare lo stile salvato.

Il dataset `extensionTheme` identifica lo stile risolto e `studywingTheme` controlla l’aspetto chiaro/scuro. La risoluzione di Natale usa la struttura e la tipografia Standard. Il dataset `visualStyle` riflette lo stile effettivo, così i fogli di stile Gaming e il font Pixelify Sans si applicano quando è selezionato Gaming. I builder HTML, PDF ed EPUB continuano a leggere l’aspetto chiaro/scuro per la propria UI. I token festivi sono circoscritti ai menu e all’overlay.

## Palette e accessibilità

`menu-ux.css` contiene i token condivisi per le superfici crema e verde bosco, i bordi oro caldo e gli accenti rossi. Le regole corrispondono solo alla radice dell’estensione o al relativo host Shadow DOM. L’overlay usa lo stesso foglio locale. I campioni chiaro/scuro usano forme e gradienti CSS. Il menu principale, il menu fluttuante e il launcher mostrano i loghi originali forniti dal maintainer, `mascot-logo-dark-natale_281_29.webp` e `mascot-logo-light-natale_281_29.webp`. Le copie in `assets/christmas/mascot-logo-christmas-{dark,light}.webp` conservano i byte originali e sono visualizzate a 32 × 32 pixel con trasparenza e nearest-neighbor. I loghi Plume seguono le condizioni sui marchi del progetto. [Condizioni sui marchi](../../TRADEMARKS.md)

I colori delle azioni, degli stati e del focus restano distinti. I controlli nativi conservano la navigazione da tastiera e i tre formati del menu. Il tema non avvia lavori periodici. Il movimento ridotto disabilita le transizioni decorative di schede e launcher. Le fixture verificano le coppie di contrasto dei token e producono immagini per il collaudo visivo.

Le intestazioni dei due menu di Natale condividono l’albero pixel art originale `assets/christmas/header-tree.png` (PNG RGBA 32 × 32, 517 byte, GPL-3.0-only). La decorazione statica è nascosta alle tecnologie assistive. Si restringe con lo spazio disponibile e lascia il sottotitolo del popup a tutta larghezza.

## Disponibilità e progressione

`isAvailable` legge una politica `free` oppure `exp`. Una definizione EXP indica una soglia o un `rewardId` già sbloccato. Una definizione gratuita rimane disponibile indipendentemente da data ed EXP. Le funzioni leggono lo stato e restituiscono la scelta, senza modificarlo.

Le ricompense attuali riguardano barra e launcher, con identificatori `bar:<id>` e `launcher:<id>`. `achievements.js` conserva catalogo, soglie, normalizzazione e chiave `studywingAchievements`. `gamingCosmetics`, EXP, ricompense consegnate e condizioni di assegnazione restano gestiti dal percorso esistente. `rewardAvailable` riusa le medesime regole sia nella normalizzazione sia nelle schede dei due menu. La selezione di Natale modifica soltanto `extensionTheme`. Il background verifica lo stile effettivo prima di assegnare EXP, quindi Natale conserva lo stato Gaming per il ritorno a quello stile.

## Sincronizzazione

`theme.js`, popup e menu fluttuante consumano lo stesso catalogo. Le pagine dell'estensione e il menu osservano gli eventi `chrome.storage.onChanged` e il colore del sistema. Il menu aggiorna anche l'overlay del progresso. La registrazione del catalogo precede i consumatori nei manifest e nelle pagine HTML. Il service worker Chromium lo importa prima degli achievement, mentre Firefox lo carica per primo nella lista di background.

Pausa? viene aperto tramite l'URL locale già utilizzato da entrambi i menu e legge le stesse preferenze da storage. La finestra aperta applica immediatamente i cambiamenti di tema e aspetto. Il cambio sostituisce le risorse cosmetiche senza riavviare livello, timer, collisioni, punteggio o input. La modalità locale senza API dell'estensione continua a usare l'aspetto del sistema.

## Confine cosmetico del gioco

`pausa/theme.js` converte il tema attivo in una configurazione con le sole proprietà supportate. `pausa/game.js` conserva motore e stato del livello. Ogni variante può configurare immagini, palette e decorazioni.

- Le chiavi delle immagini sono `plume`, `dispensa`, `test`, `obiettivo`, `books`, `cloud` e `pencil`. Le sostituzioni devono rispettare dimensioni, frame e ancoraggi degli sprite originali. Gli accessori possono essere integrati negli sprite preservandone la geometria.
- `palette` accetta colori esadecimali a sei cifre per `sky`, `celestial`, `clouds` e `ground`. L'interfaccia HTML mantiene il proprio CSS light/dark, estendibile tramite il dataset del tema.
- `background` è un’immagine locale facoltativa che sostituisce cielo, stelle, nuvole e terreno. Se manca o fallisce il caricamento, il renderer usa la scena originale. Ogni sprite di gioco personalizzato ha il proprio percorso di fallback e mantiene le forme geometriche sostitutive esistenti.
- `celestial` è uno sprite locale trasparente associato allo sfondo. Il renderer lo disegna sul percorso originale del sole o della luna usando `elapsed / level.duration`. Se lo sprite manca, disegna il sole o la luna originali. Se manca lo sfondo, usa anche l’oggetto celeste originale.
- `snow` accetta `count` e `color` in formato RGBA esadecimale a otto cifre. Il numero di particelle è limitato a 40.
- `sleigh` accetta un percorso locale `source`, un istante `start` e una `duration` positiva in secondi di gioco. La finestra identifica un solo attraversamento.

I percorsi sono relativi a `pausa/` e limitati alle directory degli asset locali. I percorsi remoti e gli attraversamenti di directory vengono scartati. I colori sono validati prima dell'uso. Il gioco prepara la variante richiesta conservando la scena visibile. Quando gli asset terminano il caricamento o passano al fallback, applica insieme la nuova immagine e l’aspetto dell’interfaccia. Le due scene condividono le immagini comuni durante la transizione. Il gioco rilascia sorgenti e riferimenti che non appartengono più alla scena visibile o in preparazione. Il cambio di tema riusa il ciclo di animazione esistente.

Le decorazioni si disegnano in `renderEnvironment`, dopo `renderBackground` e prima degli oggetti di gioco. Riusa la configurazione per variante e il tempo `elapsed` per aggiungere effetti. Inizializza i dati deterministici all’occorrenza e riusali tra i frame. Mantieni gli effetti indipendenti da fisica, input, casualità del livello, audio e punteggio. Il convertitore cosmetico ignora i campi di gioco.

## Ambienti invernali

Le varianti `christmas` usano `pausa/assets/christmas/winter-light.png` e `winter-dark.png`. Entrambe le scene opache da 480 × 200 mantengono le montagne e i pini innevati e sono disegnate sul canvas da 960 × 400 con ingrandimento nearest-neighbor di 2×. Il sole diurno (`sun.png`, 41 × 41) e la luna notturna (`moon.png`, 35 × 35) conservano i rispettivi aloni in sprite trasparenti con lo stesso ingrandimento. Si spostano da destra a sinistra lungo l’arco originale dietro agli oggetti di gioco. La pausa congela la posizione e il cambio di aspetto mantiene l’avanzamento. L’indicatore rimane attivo con movimento ridotto. La UI di Pausa? segue i colori festivi mediante selettori limitati a `christmas`.

Gli sfondi e gli sprite celesti sono artwork originali per PlumePilot, distribuiti con licenza GPL-3.0-only. La sorgente è `scripts/build-pausa-christmas-art.py`. Rimangono in uso i fogli animati originali di Plume con cinque fotogrammi da 32 × 32 e gli sprite originali di oggetti e ostacoli. Per una variante animata di Natale serve un foglio compatibile a cinque fotogrammi.

Entrambe le varianti Natale hanno 26 fiocchi da 1–3 pixel con due opacità. Scendono a 8–20 pixel al secondo con una leggera deriva laterale. Solo Natale scuro aggiunge la silhouette della slitta di Babbo Natale con tre renne. Il PNG trasparente originale `pausa/assets/christmas/sleigh.png` misura 108 × 19 pixel e occupa 385 byte. È distribuito con licenza GPL-3.0-only e si rigenera con `scripts/build-pausa-christmas-art.py`. La silhouette occupa il 22,5% della larghezza del canvas a 2×. Passa sopra la luna da destra a sinistra fra il secondo 32 e il secondo 43 del livello.

L’immagine facoltativa della slitta si carica quando Natale scuro è visibile e il movimento è consentito. Il caricamento lascia il gioco utilizzabile. Un errore lascia la scena attiva con la neve e la luna. Il cambio di tema, il movimento ridotto e la chiusura rilasciano il riferimento quando non serve più. Il tempo del livello fissa la posizione anche durante la pausa e i cambi in partita. Il renderer salta i due effetti quando la pagina è nascosta o il sistema richiede movimento ridotto. Riprova riporta il tempo a zero e rende possibile il passaggio una volta nel nuovo livello.

La slitta riproduce la registrazione CC0 dei campanelli al 20%, 50% e 80% del passaggio, con volume più alto al centro. Usa lo stesso contesto Web Audio degli effetti di gioco e riusa il buffer decodificato per tutta la sessione. Il suono Campanelli è disponibile anche per le notifiche in entrambi i menu e in tutti i temi. [Attribuzione](../../THIRD_PARTY_NOTICES.md#sleigh-bells-hit--selector) Le soglie vengono attraversate con il tempo di gioco e richiedono slitta visibile, audio attivo e partita in corso. Pausa, pagina nascosta, audio disattivato, cambio tema, movimento ridotto e chiusura interrompono le voci programmate.

## Budget di prestazioni e memoria

- Riusa il canvas 2D da 960 × 400. Preferisci sfondi da 480 × 200 ingranditi esattamente 2× con nearest-neighbor. Scegli PNG ottimizzato o WebP lossless confrontando dimensioni e resa.
- Mantieni gli asset natalizi aggiuntivi sotto 1 MB compresso e i pixel decodificati della variante attiva sotto 4 MiB. Stima l’impronta delle immagini RGBA con `larghezza × altezza × 4` e riporta separatamente le misure effettive disponibili.
- Carica la variante selezionata, condividi le risorse comuni e rilascia quelle superate. Riusa il ciclo di rendering ed evita allocazioni per fotogramma, nuovi canvas, dipendenze e filtri costosi senza misure che li giustifichino.
- Confronta dimensioni compresse, tempo CPU per frame e memoria su una partita equivalente. Indica metodo, browser, scenario e limiti dei contatori.
- Salta il passaggio decorativo se la pagina è nascosta, se il tema visibile è privo di effetti o se `prefers-reduced-motion` è attivo. Un cambio di preferenza si applica al frame successivo. Mantieni l’indicatore celeste nel passaggio dello sfondo.

## Verifica

Eseguire setup, controllo sintattico e `node --test tests/*.mjs`, poi build e validazione dei quattro archivi come descritto nella [guida allo sviluppo](../development-environment.md). `tests/theme-system.mjs` copre le regole di disponibilità, ricompense pregresse, EXP invariato, preferenze, sincronizzazione di aspetto, configurazione e fallback. `tests/pausa-runtime.mjs` confronta geometria e risultato del gameplay deterministico e verifica le posizioni iniziale, centrale e finale del sole e della luna. La fixture Chromium verifica anche la pausa, la ripresa, i cambi in partita e i fallback degli asset.

Il maintainer verifica i pacchetti installati in Chrome, Edge e Firefox, i cambi in entrambe le direzioni fra menu e gioco aperto, la preferenza Sistema, i dati salvati da 2.36.0, l'italiano e l'inglese, ricompense bloccate e già disponibili, export offline e audio. Le fixture Node simulano DOM e API. Il collaudo browser e LMS va registrato separatamente.

Le schermate IT/EN dei due menu e dei tre formati sono nella [galleria di collaudo](christmas-theme-preview/README.md).

Le schermate del minigioco e le misure di XMAS-02 sono nella [galleria Pausa?](christmas-pausa-preview/README.md). Le catture con effetti attivi, la registrazione e il confronto con XMAS-02 sono nella [galleria XMAS-03](christmas-animations-preview/README.md).

## English reference

`theme-catalogue.js` defines Standard, Gaming, and Christmas. The `christmas` selection is available throughout the year and uses the existing System, Light, or Dark appearance preference. Selecting Christmas writes `extensionTheme` while retaining the last `visualStyle`. Returning to Standard or Gaming atomically clears `extensionTheme` and selects the corresponding `visualStyle`. Unknown IDs and older installations fall back to their saved style. Both menus and the course overlay synchronize through extension storage.

Free themes have no calendar or EXP requirement. Existing bar/launcher rewards keep their IDs, thresholds and persisted achievement state. Both menus use the shared reward availability rule. Theme selection never writes achievement state. The background uses the effective style for EXP eligibility and Christmas preserves the stored Gaming rewards. The shared `menu-ux.css` palette uses scoped selectors, static decorations, visible focus, and existing reduced-motion preferences. The popup, floating menu, and launcher use the maintainer’s original 32 × 32 transparent WebP logos at native size. The packaged copies preserve the supplied bytes and follow the project’s trademark terms. Export builders use their existing light and dark styling. [Trademark terms](../../TRADEMARKS.md)

Pausa? reads shared preferences and updates an open game through storage events. `pausa/theme.js` accepts local sprite overrides, a background image, a transparent celestial sprite, and a validated palette. Missing gameplay sprites load the original image. Missing winter scenery or celestial artwork uses the corresponding original rendering. Cosmetic configuration cannot change physics, collision geometry, scoring or progression. The game retains one engine and animation loop.

The `christmas` entries under `variants.light.pausa` and `variants.dark.pausa` use the original GPL-3.0-only winter scenery and transparent sun or moon PNGs. The sun and moon follow the original right-to-left arc using `elapsed / level.duration`. They draw behind gameplay objects, hold position while paused and across live appearance changes, and remain active with reduced motion. The scene and its UI appearance switch together once the requested assets have loaded or reached fallback. Standard, Gaming, and unavailable winter images use the original scenery. All themes use the original five-frame animated Plume and gameplay objects.

Reuse the 960 × 400 Canvas 2D renderer and prefer a 480 × 200 scene with 2× nearest-neighbor scaling. Target under 1 MB of combined compressed Christmas artwork and 4 MiB of added decoded graphics per active variant. Load the selected variant, share common images, release obsolete references, and reuse the render loop. Compare measurements against equivalent flight scenarios and report timing and memory separately from pixel estimates.

The catalogue configures `snow` with `count` and an eight-digit RGBA hex `color`. Both Christmas variants draw 26 deterministic 1–3 pixel flakes at two opacities, falling at 8–20 pixels per second with slight horizontal drift. The adapter caps snowfall at 40 particles. The dark variant configures `sleigh` with a local `source`, `start` in game seconds, and a positive `duration`. One right-to-left crossing runs from second 32 to second 43. The 108 × 19 original transparent PNG is 385 bytes and displays at 2× above the moon. It is GPL-3.0-only artwork generated by `scripts/build-pausa-christmas-art.py`.

The sleigh loads when Christmas Dark is visible and motion is allowed. It can fail silently while the snow and moon continue. The game releases unused references on theme changes, reduced motion, and close. Both effects use the existing game clock, freeze during pause, and resume at the same progress after theme changes. A replay restarts the clock. The environmental pass skips both effects when the page is hidden or reduced motion is enabled. The celestial indicator still follows the game clock.

For future effects, draw in `renderEnvironment` immediately after `renderBackground` and before gameplay objects. Reuse the active configuration, images, clock and deterministic particle data. Keep effects independent of physics, input, gameplay randomness, audio and scoring. The browser fixture compares complete flights with effects enabled and disabled. Installed Chrome, Edge, Firefox, and LMS checks remain part of maintainer testing. [XMAS-03 gallery and measurements](christmas-animations-preview/README.md)

Both Christmas menu headers share the original GPL-3.0-only 32 × 32 RGBA tree (`assets/christmas/header-tree.png`, 517 bytes). The static decoration is hidden from assistive technology and shrinks with available space. The popup subtitle retains its full width.

The CC0 sleigh bell recording uses the existing Web Audio context and reuses a single decoded buffer within a Pausa? session. It plays once at 20%, 50% and 80% of the visible crossing, loudest at the center. Sleigh bells is also available for notifications in both menus across all themes. Each cue triggers only when gameplay crosses its threshold with sound enabled. Muting, pausing, hiding the page, leaving Christmas Dark, enabling reduced motion or closing stops pending voices. Replay resets the crossing clock.
