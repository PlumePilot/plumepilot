# Temi e presentazione di Pausa?

## Fonti di verità

`theme-catalogue.js` espone `PlumePilotThemes`. Il catalogo di produzione offre Standard, Gaming e Natale, denominato Christmas in inglese. I tre stili usano gli stessi controlli per l’aspetto Sistema, Chiaro e Scuro. Natale è disponibile tutto l’anno e la sua scheda mostra entrambe le palette e l’indicazione che è gratuito.

La preferenza `themePreference` conserva i valori `system`, `light`, `dark`. `visualStyle` conserva l’ultimo stile Standard o Gaming. Il selettore salva solo `extensionTheme: "christmas"` quando si sceglie Natale. Scegliere Standard o Gaming scrive in modo atomico il relativo `visualStyle` e azzera `extensionTheme`. Installazioni precedenti e identificatori sconosciuti continuano a usare lo stile salvato.

Il dataset `extensionTheme` identifica lo stile risolto e `studywingTheme` controlla l’aspetto chiaro/scuro. La risoluzione di Natale usa la struttura e la tipografia Standard. Il dataset `visualStyle` riflette lo stile effettivo, così i fogli di stile Gaming e il font Pixelify Sans si applicano quando è selezionato Gaming. I builder HTML, PDF ed EPUB continuano a leggere l’aspetto chiaro/scuro per la propria UI. I token festivi sono circoscritti ai menu e all’overlay.

## Palette e accessibilità

`menu-ux.css` contiene i token condivisi per le superfici crema e verde bosco, i bordi oro caldo e gli accenti rossi. Le regole corrispondono solo alla radice dell’estensione o al relativo host Shadow DOM. L’overlay usa lo stesso foglio locale. Il cappello statico e i campioni chiaro/scuro sono forme e gradienti CSS. Riutilizzano le immagini Plume in `assets/gaming/mascot-logo-light.png` e `assets/gaming/mascot-logo-dark.png` con i file originali conservati.

I colori delle azioni, degli stati e del focus restano distinti. I controlli nativi conservano la navigazione da tastiera e i tre formati del menu. Il tema non avvia lavori periodici. Il movimento ridotto disabilita le transizioni decorative di schede e launcher. Le fixture verificano le coppie di contrasto dei token e producono immagini per il collaudo visivo.

## Disponibilità e progressione

`isAvailable` legge una politica `free` oppure `exp`. Una definizione EXP indica una soglia o un `rewardId` già sbloccato. Una definizione gratuita rimane disponibile indipendentemente da data ed EXP. Le funzioni leggono lo stato e restituiscono la scelta, senza modificarlo.

Le ricompense attuali riguardano barra e launcher, con identificatori `bar:<id>` e `launcher:<id>`. `achievements.js` conserva catalogo, soglie, normalizzazione e chiave `studywingAchievements`. `gamingCosmetics`, EXP, ricompense consegnate e condizioni di assegnazione restano gestiti dal percorso esistente. `rewardAvailable` riusa le medesime regole sia nella normalizzazione sia nelle schede dei due menu. La selezione di Natale modifica soltanto `extensionTheme`. Il background verifica lo stile effettivo prima di assegnare EXP, quindi Natale conserva lo stato Gaming per il ritorno a quello stile.

## Sincronizzazione

`theme.js`, popup e menu fluttuante consumano lo stesso catalogo. Le pagine dell'estensione e il menu osservano gli eventi `chrome.storage.onChanged` e il colore del sistema. Il menu aggiorna anche l'overlay del progresso. La registrazione del catalogo precede i consumatori nei manifest e nelle pagine HTML. Il service worker Chromium lo importa prima degli achievement, mentre Firefox lo carica per primo nella lista di background.

Pausa? viene aperto tramite l'URL locale già utilizzato da entrambi i menu e legge le stesse preferenze da storage. La finestra aperta applica immediatamente i cambiamenti di tema e aspetto. Il cambio sostituisce le risorse cosmetiche senza riavviare livello, timer, collisioni, punteggio o input. La modalità locale senza API dell'estensione continua a usare l'aspetto del sistema.

## Confine cosmetico del gioco

`pausa/theme.js` converte il tema attivo in una configurazione con le sole proprietà supportate. `pausa/game.js` conserva motore e stato del livello. Una variante può fornire `pausa.assets`, `pausa.palette` e `pausa.background`.

- Le chiavi delle immagini sono `plume`, `dispensa`, `test`, `obiettivo`, `books`, `cloud` e `pencil`. Le sostituzioni devono rispettare dimensioni, frame e ancoraggi degli sprite originali. Gli accessori possono essere integrati negli sprite preservandone la geometria.
- `palette` accetta colori esadecimali a sei cifre per `sky`, `celestial`, `clouds` e `ground`. L'interfaccia HTML mantiene il proprio CSS light/dark, estendibile tramite il dataset del tema.
- `background` è un'immagine locale facoltativa disegnata dietro gli elementi del livello. Se manca o fallisce il caricamento, resta il cielo originale. Ogni sprite personalizzato ha il proprio percorso originale di fallback. Anche se il fallback manca, il renderer conserva le forme geometriche sostitutive esistenti.

I percorsi sono relativi a `pausa/` e limitati alle directory degli asset locali. I percorsi remoti e gli attraversamenti di directory vengono scartati. I colori sono validati prima dell'uso. Le immagini vengono sostituite soltanto quando cambia la configurazione risolta. Un caricamento vecchio rimane associato alla propria immagine e non può sostituire quella del tema nuovo. Le immagini rimosse diventano recuperabili dal garbage collector. Il cambio di tema non aggiunge timer o cicli di animazione.

Le prossime decorazioni, particelle e animazioni ambientali dovranno usare un passaggio cosmetico del renderer già esistente e il suo tempo di frame. Le variazioni sonore dovranno passare da `effect` rispettando il pulsante audio e il volume. Questi punti consentono di estendere la presentazione mantenendo un solo motore. I campi di gioco vengono ignorati dal convertitore cosmetico.

## Prossime attività

Per XMAS-02 aggiungere `variants.light.pausa` e `variants.dark.pausa` alla definizione `christmas`, con gli asset locali sotto `pausa/assets/`, conservando formato dei fogli sprite, hitbox, fisica e punteggio. Verificare tutti i fallback e i cambi durante una partita.

Per XMAS-03 aggiungere il passaggio decorativo dietro il gameplay. La slitta futura appartiene esclusivamente alla variante scura, deve essere piccola, distante, lenta e occasionale. Il renderer dovrà rispettare `prefers-reduced-motion`, sospendere il lavoro quando la pagina non è visibile e riusare il ciclo esistente. Contrastare e misurare gli effetti su dispositivi lenti prima del collaudo finale.

## Verifica

Eseguire setup, controllo sintattico e `node --test tests/*.mjs`, poi build e validazione dei quattro archivi come descritto nella [guida allo sviluppo](../development-environment.md). `tests/theme-system.mjs` copre le regole di disponibilità, ricompense pregresse, EXP invariato, preferenze, sincronizzazione di aspetto, configurazione e fallback. `tests/pausa-runtime.mjs` confronta geometria e risultato del gameplay deterministico con configurazione originale e sintetica.

Il maintainer verifica i pacchetti installati in Chrome, Edge e Firefox, i cambi in entrambe le direzioni fra menu e gioco aperto, la preferenza Sistema, i dati salvati da 2.36.0, l'italiano e l'inglese, ricompense bloccate e già disponibili, export offline e audio. Le fixture Node simulano DOM e API. Il collaudo browser e LMS va registrato separatamente.

Le schermate IT/EN dei due menu e dei tre formati sono nella [galleria di collaudo](christmas-theme-preview/README.md).

## English reference

`theme-catalogue.js` defines Standard, Gaming, and Christmas. The free `christmas` selection is available throughout the year and uses the existing System, Light, or Dark appearance preference. Selecting Christmas writes `extensionTheme` while retaining the last `visualStyle`. Returning to Standard or Gaming atomically clears `extensionTheme` and selects the corresponding `visualStyle`. Unknown IDs and older installations fall back to their saved style. Both menus and the course overlay synchronize through extension storage.

Free themes have no calendar or EXP requirement. Existing bar/launcher rewards keep their IDs, thresholds and persisted achievement state. Both menus use the shared reward availability rule. Theme selection never writes achievement state. The background uses the effective style for EXP eligibility and Christmas preserves the stored Gaming rewards. The shared `menu-ux.css` palette uses scoped selectors, static decorations, visible focus, and existing reduced-motion preferences. Export builders use their existing light and dark styling.

Pausa? reads shared preferences and updates an open game through storage events. `pausa/theme.js` accepts local sprite overrides, a background image and a validated palette. Missing sprites load the original image, and missing backgrounds retain the original sky. Cosmetic configuration cannot change physics, collision geometry, scoring or progression. The game retains one engine and animation loop.

For XMAS-02, add local light and dark game art to `variants.light.pausa` and `variants.dark.pausa` on the existing `christmas` definition. XMAS-03 adds decorative rendering behind gameplay. Dark-only distant sleigh animation must respect reduced motion and visibility. Sound variations belong in the existing sound effect path. Tests cover availability, legacy preferences, EXP preservation, synchronization, asset fallback and identical deterministic gameplay outcomes. Installed Chrome, Edge, Firefox and LMS checks remain the maintainer's responsibility.
