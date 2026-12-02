# Pausa? — terza prova giocabile

Questa prova parte da PlumePilot `main` 2.34.0 e dal primo graybox. Si apre da **Preferenze → Pausa?** nel popup. È un livello unico da 90 secondi, senza EXP, salvataggio del risultato o Game Over.

## Come leggere la mappa

Lo schizzo dell'utente è una guida al ritmo e alle tre fasce di altezza, non un disegno in scala o un conteggio letterale dei cerchi. `pausa/level.js` contiene i tempi precisi. I cerchi gialli sono stati sviluppati in curve di cinque collezionabili ogni cinque secondi; ogni tipo compare esattamente 30 volte.

| Secondi | Collezionabili | Ostacoli che raggiungono Plume nel tratto |
|---|---|---|
| 0–5 | D D D D T | — |
| 5–10 | D D D D O | — |
| 10–15 | D D D T T | — |
| 15–20 | D D D T O | Libri ×2 · 18,2 s |
| 20–25 | D D T T O | Nuvola ×1 · 21,5 s |
| 25–30 | D D T T O | Libri ×3 · 27 s |
| 30–35 | D D T T O | Matita alta · 31,3 s |
| 35–40 | D D T T O | Nuvola ×1 · 36,4 s |
| 40–45 | D T T T O | Libri ×1 · 41,4 s |
| 45–50 | D T T T O | Libri ×2 · 46,1 s; nuvole ×3 · 49,3 s |
| 50–55 | D T T O O | Libri ×2 · 54 s |
| 55–60 | D T T T O | Matita bassa · 56 s; nuvole ×2 · 58,8 s |
| 60–65 | D T T O O | Nuvola ×1 · 62,8 s |
| 65–70 | D T T O O | Libri ×2 · 66,5 s; nuvola ×1 · 69 s |
| 70–75 | D T O O O | Libri ×3 · 71 s; matita centrale · 74,7 s |
| 75–80 | D T O O O | Nuvole ×3 · 76,3 s; libri ×2 · 77,2 s |
| 80–85 | T O O O O | Nuvola ×1 · 80 s; matita bassa · 81,5 s; libri ×3 · 84 s |
| 85–90 | O O O O O | Nuvola ×1 · 86,2 s; arrivo |

D/T/O = dispensa/test/obiettivo. Le quantità 1–3 dei libri e delle nuvole indicano sprite impilati. La matita entra da destra, ruota e percorre una linea orizzontale nella fascia indicata. I primi 15 secondi sono privi di ostacoli. Il tratto 65–85 s è più fitto, ma un passaggio verticale rimane sempre disponibile.

## Sprite e collisioni

Gli sprite forniti dall'utente sono copiati senza modifiche in `pausa/assets/`. I tre collezionabili e la matita hanno quattro fotogrammi da 16×16; libro e nuvola sono statici da 13×9. La nuvola resta ferma, evitando confusione con la matita mobile. Tutti i collezionabili usano la stessa hitbox circolare. Libri e nuvole usano la superficie rettangolare della pila, con un raggio di Plume più piccolo dello sprite; la matita ha una hitbox che cambia fra fotogrammi orizzontali e verticali, in linea con i pixel visibili. Gli oggetti non sono collocati dentro gli ostacoli.

Plume usa ancora lo sprite temporaneo già presente nell'estensione. Una variante diurna con occhiali e una notturna senza candela potranno sostituirlo quando saranno disponibili gli asset.

## Regole e audio

Spazio/clic/tocco fanno salire Plume; P mette in pausa e il cambio di scheda sospende la partita. Un urto sottrae l'ultimo oggetto raccolto, fa rimbalzare Plume e concede 1,7 secondi di invulnerabilità. Il finale mostra `round(30 × raccolti / 90)` CFU di Plume e privilegia **Torna a studiare**.

Il tema segue la preferenza dell'estensione. Sole/luna partono davanti a Plume e terminano alle sue spalle. Le stelle notturne hanno posizioni fisse e irregolari. L'audio resta facoltativo, senza musica; un cinguettio breve e raro compare in punti definiti del percorso e rispetta il controllo audio del minigioco.

## Prossimo playtest

Valutare la leggibilità degli sprite alla scala scelta, il margine del passaggio fra libri e nuvole a 76–77 s, la quota della matita centrale a 74,7 s, la frequenza degli urti e la raggiungibilità delle curve di collezionabili. Se la parte finale risulta troppo affollata, spostare tempi e altezze senza cambiare i totali 30/30/30.

## Ritocco dopo il secondo playtest

Campo logico 960×400 (prima 960×540), Plume 64×64 con raggio di collisione 14, unità libro/nuvola 65×45. Questo dà maggiore peso agli ostacoli. La matita percorre lo schermo a 280 px/s mentre il resto scorre a 198 px/s; la sua quota rimane fissa. Gli elementi fuori schermo non vengono disegnati, mentre i dati finiti del livello restano disponibili per Riprova. La chiusura ferma il loop e chiude l'audio; la pagina chiusa libera lo stato della partita.

## Ambienti di Natale / Christmas scenery

Pausa? usa una scena invernale originale per le varianti Natale chiaro e scuro. Standard e Gaming usano l’ambiente originale. Il cambio di tema durante una partita sostituisce le risorse visive quando sono pronte e conserva il progresso. Il sole e la luna seguono l’arco originale usando il timer di gioco e si fermano durante la pausa. Le immagini invernali mancanti usano la scena originale.

Pausa? uses original snowy scenes for Christmas Light and Dark. Standard and Gaming use the original environment. Theme changes apply ready artwork during play and preserve progress. The sun and moon follow the original arc using the game clock and stop while paused. The original scene is the fallback for a missing winter backdrop. [Theme guide](features/theme-system.md)

Entrambe le varianti Natale mostrano neve leggera. Solo Natale scuro mostra la slitta sopra la luna per un attraversamento fra 32 e 43 secondi di gioco. Gli effetti sono dietro gli oggetti, si fermano durante la pausa e spariscono quando la pagina è nascosta o il movimento ridotto è attivo. Il movimento ridotto conserva il sole e la luna come indicatori del tempo.

Both Christmas variants show light snowfall. In Christmas Dark, the sleigh crosses once above the moon between 32 and 43 seconds of gameplay. Both effects draw behind gameplay objects, freeze with pause and are hidden when the page is hidden or reduced motion is enabled. Reduced motion retains the sun and moon as progress indicators. [Screenshots and measurements](features/christmas-animations-preview/README.md)

Con l’audio attivo, la slitta emette tre brevi gruppi di campanelli durante il passaggio. I campanelli usano il controllo audio di Pausa?.

With sound enabled, the sleigh plays three brief bell clusters during its crossing. The bells use the existing Pausa? sound control.
