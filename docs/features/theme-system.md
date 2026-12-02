# Temi e presentazione di Pausa?

## Fonti di verità

`theme-catalogue.js` espone `PlumePilotThemes`. Il catalogo di produzione contiene Standard e Gaming, entrambi gratuiti. Le etichette sono disponibili in italiano e inglese. I selettori e le anteprime esistenti conservano la propria interfaccia. Le definizioni stagionali sintetiche vivono soltanto nei test.

La preferenza `themePreference` conserva i valori `system`, `light`, `dark`. `visualStyle` conserva `standard` e `gaming`. Un futuro selettore completo potrà salvare `extensionTheme` con l'identificatore di una definizione del catalogo. In sua assenza si usa lo stile esistente. Identificatori sconosciuti o temi indisponibili ricadono sullo stile esistente, senza riscrivere lo storage. Il dataset `extensionTheme` identifica il tema risolto, mentre `studywingTheme` continua a controllare il CSS chiaro/scuro dei menu.

I temi condividono una definizione con varianti `light` e `dark`, selezionate dalla preferenza di aspetto già presente. Questo mantiene il controllo Sistema e limita la duplicazione dei metadati. I futuri CSS stagionali useranno insieme il dataset del tema e quello dell'aspetto, conservando i token CSS esistenti come base.

## Disponibilità e progressione

`isAvailable` legge una politica `free` oppure `exp`. Una definizione EXP indica una soglia o un `rewardId` già sbloccato. Una definizione gratuita rimane disponibile indipendentemente da data ed EXP. Le funzioni leggono lo stato e restituiscono la scelta, senza modificarlo.

Le ricompense attuali riguardano barra e launcher, con identificatori `bar:<id>` e `launcher:<id>`. `achievements.js` conserva catalogo, soglie, normalizzazione e chiave `studywingAchievements`. `gamingCosmetics`, EXP, ricompense consegnate e condizioni di assegnazione restano gestiti dal percorso esistente. `rewardAvailable` riusa le medesime regole sia nella normalizzazione sia nelle schede dei due menu. La selezione di un futuro tema gratuito utilizzerà soltanto `extensionTheme`.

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

Per XMAS-01 aggiungere una sola definizione gratuita completa con etichette IT/EN, i token CSS e un selettore condiviso che scrive `extensionTheme`. Collegare alle varianti chiare e scure la preferenza di aspetto esistente. Verificare che un cambio Standard/Gaming abbia un comportamento esplicito rispetto alla scelta stagionale prima di esporla.

Per XMAS-02 aggiungere gli asset locali e le due varianti di Pausa?, conservando formato dei fogli sprite, hitbox, fisica e punteggio. Verificare tutti i fallback e i cambi durante una partita.

Per XMAS-03 aggiungere il passaggio decorativo dietro il gameplay. La slitta futura appartiene esclusivamente alla variante scura, deve essere piccola, distante, lenta e occasionale. Il renderer dovrà rispettare `prefers-reduced-motion`, sospendere il lavoro quando la pagina non è visibile e riusare il ciclo esistente. Contrastare e misurare gli effetti su dispositivi lenti prima del collaudo finale.

## Verifica

Eseguire setup, controllo sintattico e `node --test tests/*.mjs`, poi build e validazione dei quattro archivi come descritto nella [guida allo sviluppo](../development-environment.md). `tests/theme-system.mjs` copre le regole di disponibilità, ricompense pregresse, EXP invariato, preferenze, sincronizzazione di aspetto, configurazione e fallback. `tests/pausa-runtime.mjs` confronta geometria e risultato del gameplay deterministico con configurazione originale e sintetica.

Il maintainer verifica i pacchetti installati in Chrome, Edge e Firefox, i cambi in entrambe le direzioni fra menu e gioco aperto, la preferenza Sistema, i dati salvati da 2.36.0, l'italiano e l'inglese, ricompense bloccate e già disponibili, export offline e audio. Le fixture Node simulano DOM e API. Il collaudo browser e LMS va registrato separatamente.

## English reference

`theme-catalogue.js` owns theme metadata and read-only availability rules. Standard and Gaming remain the two production definitions. Existing `themePreference` and `visualStyle` values retain their meaning. Future complete themes can use `extensionTheme`, with light/dark variants resolved through the existing appearance preference. Invalid or unavailable IDs fall back without writing storage.

Free themes have no calendar or EXP requirement. Existing bar/launcher rewards keep their IDs, thresholds and persisted achievement state. Both menus use the shared reward availability rule. Theme selection never writes achievement state.

Pausa? reads shared preferences and updates an open game through storage events. `pausa/theme.js` accepts local sprite overrides, a background image and a validated palette. Missing sprites load the original image, and missing backgrounds retain the original sky. Cosmetic configuration cannot change physics, collision geometry, scoring or progression. The game retains one engine and animation loop.

Future Christmas work should add one complete free definition and bilingual selection UI, then local light/dark art, then decorative rendering behind gameplay. Dark-only distant sleigh animation must respect reduced motion and visibility. Sound variations belong in the existing sound effect path. Tests cover availability, legacy preferences, EXP preservation, synchronization, asset fallback and identical deterministic gameplay outcomes. Installed Chrome, Edge, Firefox and LMS checks remain the maintainer's responsibility.
