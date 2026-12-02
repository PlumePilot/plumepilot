# PlumePilot

PlumePilot è un'estensione WebExtensions Manifest V3 per Pegaso, Mercatorum e San Raffaele. Usa JavaScript senza framework e dipendenze runtime leggibili già incluse nel repository. La [guida all'ambiente di sviluppo](docs/development-environment.md) documenta Codex, i controlli, i pacchetti e il collaudo.

## Orientamento

- `content.js` e `commission-interceptor.js` operano nel contesto `MAIN` della pagina. `bridge.js` collega la pagina al contesto isolato. `background.js` gestisce operazioni in background, messaggi, storage e avvisi. Mantieni i confini tra contesti e verifica mittente, payload e risposta dei messaggi che tocchi. Vedi [Inside PlumePilot](docs/inside-plumepilot/02-contesti-messaging.md).
- `popup.*` e `floating-menu.js` sono il menu principale e quello fluttuante. `menu-ux.*` raccoglie stili e logica condivisi. `language.js`, `language-ui.js` e `language-exports.js` gestiscono la lingua dell'interfaccia e degli export. Rigenera `page-language.js` con `node scripts/build-page-language.mjs` dopo aver cambiato i sorgenti da cui deriva.
- I file `*-builder.*`, `pdf-core.js`, `epub-*.mjs` e `offline-quiz-runtime.js` gestiscono gli export. `pausa/` contiene runtime, livello e sprite di Pausa?. `vendor/` e `THIRD_PARTY_NOTICES.md` registrano librerie, font e licenze.
- `manifest.json` è la base del packager. `scripts/` contiene build e validazione, `tests/` le regressioni e `docs/` la documentazione tecnica e di release.

## Modifiche

- Mantieni la modifica circoscritta al comportamento richiesto. Preserva le funzionalità esistenti, le preferenze e le impostazioni salvate, le chiavi `studywing*`, la progressione EXP e i contenuti sbloccati, la sincronizzazione fra i menu e l'isolamento tra piattaforme e corsi. Qualsiasi migrazione richiesta va verificata su dati creati da versioni precedenti.
- Verifica Chrome, Edge e Firefox quando tocchi codice condiviso. Preserva permessi, autenticazione e differenze del background, incluse le trasformazioni Firefox e il fallback audio. Carica sempre il pacchetto del browser corretto. Vedi [compatibilità WebExtensions](docs/inside-plumepilot/13-cross-browser.md).
- Mantieni la parità italiano/inglese nelle etichette, nei messaggi e negli export. Conserva il testo originale del corso. Preserva il funzionamento offline degli export HTML e PDF, inclusa la riapertura di quiz con note salvate.
- Usa fixture sintetiche e profili browser dedicati. Tieni fuori dal repository credenziali, token, dati personali, materiali riservati e log che li contengono. Qualsiasi modifica a permessi, accesso di rete o trattamento dei dati richiede uno scopo esplicito e una verifica di [PRIVACY.md](PRIVACY.md) e [SECURITY.md](SECURITY.md).

## Verifica e consegna

- Dalla radice esegui `bash scripts/codex-setup.sh`, `node scripts/check-development.mjs` e `node --test tests/*.mjs`. Aggiungi all'indice i nuovi file che vuoi verificare o pacchettizzare.
- Usa `node scripts/build-release.mjs --output-dir=/percorso/vuoto` e `node scripts/validate-release.mjs /percorso/vuoto`. Riporta separatamente analisi statica, test Node, fixture nel browser, prova dell'estensione installata e collaudo LMS del maintainer.
- Usa `main` come base predefinita. Quando il maintainer indica un branch di integrazione, crea da esso i feature branch e indirizza lì le relative PR. Integra i singoli task dopo validazione e approvazione del maintainer. Il merge del branch di integrazione in `main` richiede la validazione completa della release e autorizzazione esplicita. Apri una PR verso la base concordata con ambito, verifiche, browser effettivamente provati e impatto sui dati locali. Aggiorna la documentazione pertinente quando cambia la procedura o il comportamento. Segui [CONTRIBUTING.md](CONTRIBUTING.md) e la [checklist store](docs/store/PUBLICATION_CHECKLIST.md).
- I cambi di versione, i tag, le release GitHub, la pubblicazione negli store e il merge seguono la procedura del maintainer. Richiedono autorizzazione esplicita.
