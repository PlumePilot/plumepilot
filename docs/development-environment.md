# Ambiente di sviluppo PlumePilot

PlumePilot viene eseguito direttamente come estensione WebExtensions. Node.js serve per controlli, test e creazione degli ZIP. Il browser esegue il codice dell'estensione distribuito nei pacchetti.

## Requisiti

| Uso | Strumenti |
| --- | --- |
| Checkout e controlli ordinari | Git, Bash e Node.js 24.x. La configurazione è stata verificata con Node.js `24.19.0` su Linux. |
| Pacchetti per Chrome, Edge, Firefox e sorgenti AMO | Node.js 24.x e JSZip `3.10.1`, già incluso e verificato dal validatore. In un checkout il builder usa anche Git. I sorgenti AMO estratti si ricostruiscono con il solo Node.js. |
| Fixture nel browser | Playwright e Chromium, facoltativi. Il collaudo dell'estensione installata usa i browser di destinazione. |
| Manutenzione specializzata | Pandoc per l'edizione offline di Inside PlumePilot. Python e FontTools per il font EPUB. Pillow per i controlli delle regioni e ReportLab, Pillow e pypdf per rigenerare il PDF sintetico. |

Per il percorso ordinario sono sufficienti gli strumenti inclusi nell'immagine Cloud e i file in Git. Su Linux, macOS o WSL usa una shell Bash e seleziona Node.js 24.x con il gestore di versioni già in uso. Per ricostruire gli stessi pacchetti in un altro ambiente usa la stessa versione di Node.js e lo stesso commit. Le procedure specializzate sono descritte nell'[indice di Inside PlumePilot](inside-plumepilot/index.md), in [AMO_SOURCE_README.md](../AMO_SOURCE_README.md) e nella [guida alle regioni EPUB](epub-regional-preservation.md).

## Configurazione Codex Cloud

Collega `PlumePilot/plumepilot` a un ambiente dedicato, usa `main` come branch di riferimento e imposta la radice del checkout come directory di lavoro dei comandi. Scegli Node.js 24.x se l'immagine o le impostazioni consentono di selezionarlo. Mantieni vuoti i campi per segreti e credenziali dell'estensione.

Incolla nel campo di setup il comando seguente. Se l'ambiente offre un campo di manutenzione, usa lo stesso comando. In entrambi i casi il controllo verifica Bash, Git, la versione di Node.js, il manifest e la disponibilità di JSZip. L'operazione è idempotente, termina con errore se manca un requisito e funziona senza rete o permessi amministrativi.

**Setup**

```bash
bash scripts/codex-setup.sh
```

**Manutenzione**

```bash
bash scripts/codex-setup.sh
```

Il checkout e il push HTTPS usano `github.com`. La gestione delle PR tramite CLI usa `api.github.com`. Usa la connessione GitHub di Codex con accesso alla sola repository, secondo le autorizzazioni del maintainer. Mantieni l'accesso di rete disattivato durante i task di sola build e test, oppure ristretto ai domini GitHub quando il task deve interagire con il remoto. Le fixture di base e la build non scaricano dipendenze. L'installazione facoltativa di Playwright via npm richiede `registry.npmjs.org` durante il provisioning. Usa un Chromium già installato per evitare un secondo download. Il setup non crea cache perché non risolve o scarica dipendenze.

## Controlli automatici

Dalla radice del checkout, aggiungi all'indice eventuali nuovi file sorgente prima dei controlli. Il controllo sintattico e il builder leggono dal working tree i percorsi già presenti nell'indice, includendo così le modifiche locali ai file tracciati. Per una build da consegnare usa un checkout pulito del commit approvato.

```bash
bash scripts/codex-setup.sh
node scripts/check-development.mjs
node --test tests/*.mjs
```

| Tipo | Copertura |
| --- | --- |
| Statica | Sintassi JavaScript, parsing dei JSON, manifest per browser, file referenziati, risorse HTML, metadati Edge in italiano e inglese, file di licenza, hash delle librerie e integrità degli archivi. |
| Test unitari e integrazione simulata | `tests/*.mjs` usa `node:assert`, `node:vm` o moduli diretti, con DOM, storage, messaggi e scenari di piattaforma simulati dove serve. Include generazione di export, parità dei sorgenti lingua, progressione di Pausa? e regressioni dei menu. |
| Fixture nel browser | `tests/browser/offline-notes.cjs` apre un quiz sintetico e verifica l'editor delle note e il salvataggio. `scripts/check-menu-ux-browser.mjs` simula le API WebExtensions e usa risposte Playwright locali per menu e pagine LMS di prova. |
| Estensione installata | Carica ciascuno ZIP estratto in un profilo temporaneo per verificare manifest, background, popup e permessi effettivi. Le fixture usano un browser e API simulate e non coprono questo passaggio. |
| Collaudo LMS | Il maintainer verifica i flussi di piattaforma e l'aggiornamento da una versione precedente, con un profilo di prova sotto il proprio controllo. |

### GitHub Actions — Release validation

Il workflow [Release validation](../.github/workflows/release-validation.yml) viene eseguito sulle pull request verso `main` e `integration/**`, sui push verso questi branch e, dopo l'integrazione in `main`, su richiesta manuale dalla scheda Actions. Usa Ubuntu 24.04 e Node.js 24.19.0, senza installare dipendenze npm o richiedere credenziali LMS.

La CI verifica l'ambiente, la corrispondenza di `page-language.js` ai sorgenti, la sintassi JavaScript/JSON e i test Node; poi genera e valida i quattro ZIP e controlla i checksum SHA-256. Solo se tutti i controlli riescono, conserva gli archivi e `SHA256SUMS.txt` come artifact temporaneo per sette giorni. Il nome dell'artifact contiene lo SHA del commit effettivamente verificato. Le esecuzioni obsolete sullo stesso ref vengono annullate automaticamente.

Il token ha il solo permesso di lettura dei contenuti, le azioni sono fissate a commit specifici e il checkout non conserva le credenziali. Il workflow non crea tag, release o pubblicazioni negli store. I pacchetti definitivi vanno prodotti dal commit approvato su `main` e controllati dal maintainer; le fixture browser facoltative e il collaudo con l'estensione installata restano distinti dalla CI.

### Fixture Chromium facoltative

Su Codex Cloud, se il runtime espone Playwright via `CODEX_PRIMARY_RUNTIME_NODE_MODULES` e fornisce Chromium, puoi usare direttamente quei percorsi. In locale puoi preparare Playwright `1.62.1` in un prefisso esterno al checkout. Conserva il lockfile generato in quel prefisso e usa `npm ci` nello stesso prefisso se devi ripristinarlo.

```bash
# Codex Cloud
playwright_modules="$CODEX_PRIMARY_RUNTIME_NODE_MODULES"
chromium_path="$(command -v chromium)"

# Alternativa in locale
tools_dir="$(mktemp -d)"
npm install --prefix "$tools_dir" --save-exact --ignore-scripts --no-audit --no-fund playwright@1.62.1
playwright_modules="$tools_dir/node_modules"
chromium_path="$(command -v chromium)"
```

Con i percorsi di uno dei due ambienti, esegui i controlli da un ambiente di prova isolato. Gli script esistenti avviano Chromium senza sandbox interna. Usa solo i dati sintetici del test e un profilo temporaneo.

```bash
NODE_PATH="$playwright_modules" PLUMEPILOT_CHROMIUM_PATH="$chromium_path" \
  node tests/browser/offline-notes.cjs
node scripts/check-menu-ux-browser.mjs \
  --playwright="$playwright_modules/playwright/index.mjs" \
  --browser="$chromium_path" \
  --output-dir="$(mktemp -d)"
```

L'editor offline richiede che il browser consenta la navigazione `file://`. Su un browser Cloud gestito può risultare `ERR_BLOCKED_BY_ADMINISTRATOR`. Registra il blocco e ripeti il controllo su un browser locale autorizzato. Il fixture dei menu può dipendere dalla versione di Chromium, dai font e dalla temporizzazione dello scorrimento. Registra browser, versione, dimensioni e asserzione per un eventuale confronto con `main`. I risultati Chromium coprono il motore provato e le interazioni specifiche dei fixture. La verifica di Firefox e di Edge installati richiede i rispettivi browser. I flussi autenticati e di aggiornamento restano a carico del maintainer.

## Pacchetti di prova

Usa una nuova directory di output per ogni build e valida gli ZIP prodotti. `mktemp` crea una directory esterna al checkout nell'esempio seguente. Gli ZIP vengono denominati con la versione del manifest corrente.

```bash
packages="$(mktemp -d)"
node scripts/build-release.mjs --output-dir="$packages"
node scripts/validate-release.mjs "$packages"
cat "$packages/SHA256SUMS.txt"
```

Il builder produce Chrome, Edge, Firefox e i sorgenti per AMO. Il primo gruppo contiene il runtime e le relative licenze. L'archivio AMO contiene anche gli script di build e i test sintetici necessari ai revisori. In un checkout Git vengono considerati i soli file tracciati. Metadati locali, dipendenze installate, log, archivi precedenti e symlink sono esclusi. Le differenze Firefox e la riproduzione dai sorgenti sono descritte in [AMO_SOURCE_README.md](../AMO_SOURCE_README.md). Per le installazioni di prova, vedi [README.md](../README.md#installazione-per-lo-sviluppo). La pubblicazione segue la [checklist del maintainer](store/PUBLICATION_CHECKLIST.md).

## Problemi comuni

- Se manca Node.js o la versione è diversa da 24.x, seleziona la versione nell'ambiente o nel gestore locale e ripeti il setup. Se mancano `manifest.json` o JSZip, controlla il branch e l'integrità del checkout.
- Se la build rileva vecchi ZIP o `SHA256SUMS.txt`, usa una nuova directory. Se manca un file aggiunto da poco, verifica `git status --short` e aggiungi all'indice il sorgente previsto.
- Se la build Firefox segnala un pattern inatteso o il validatore rileva una differenza in una libreria, confronta file, hash e trasformazioni con gli avvisi di licenza e con le istruzioni AMO.
- Se Playwright o Chromium non sono disponibili, esegui i controlli Node e la validazione dei pacchetti e indica il browser check come non eseguito. Se fallisce un controllo opzionale, confronta il risultato con lo stesso comando su `main` nella stessa immagine.

## Flusso di lavoro e collaudo manuale

1. Usa `main` come base predefinita. Se il maintainer specifica un branch di integrazione, crea da esso i feature branch correlati. Annota lo SHA e verifica i controlli pertinenti prima della modifica.
2. Esegui i test per il comportamento modificato, quindi i controlli ordinari e la build se la modifica incide sul runtime o sugli strumenti di pacchettizzazione.
3. Usa il pacchetto del browser di destinazione in un profilo dedicato. Verifica che il popup e il menu fluttuante si aprano, che lingua, tema, layout e preferenze si sincronizzino e persistano, e che l'aggiornamento conservi preferenze, EXP e ricompense.
4. Verifica in italiano e inglese gli export HTML/PDF, la riapertura offline con note e la conservazione del testo del corso. Controlla l'anteprima sonora sia con il percorso offscreen di Chrome ed Edge sia con il fallback di Firefox. Per cambi mirati verifica anche i percorsi pertinenti su Pegaso, Mercatorum e San Raffaele, senza portare in Codex credenziali, contenuti LMS o dati personali.
5. Apri una PR verso la base concordata, incluso il branch di integrazione specificato dal maintainer. Integra i task dopo validazione e approvazione del maintainer. Il merge dell’integrazione in `main` richiede collaudo completo della release e autorizzazione esplicita. Riporta commit, controlli superati o bloccati, browser effettivamente provati, impatto sui dati locali e verifiche ancora a carico del maintainer. Per un collaudo di release usa anche il [verbale di smoke test](store/SMOKE_TEST_REPORT.md).

Per le modifiche a temi, ricompense e Pausa?, consulta la [guida ai temi](features/theme-system.md).

### Collaudo del monitoraggio commissione

`node --test tests/commission-monitor-continuity.mjs tests/runtime-dispatcher.mjs` usa tempo virtuale, traffico sintetico e il bridge e il dispatcher effettivi. Verifica le richieste, le scritture dello storico, i timestamp, l’isolamento e lo scarto delle risposte tardive. La fixture Chromium `scripts/check-menu-ux-browser.mjs --commission-observation-only`, con gli argomenti Playwright indicati sopra, verifica badge, aggiornamento di entrambi i menu, letture temporaneamente rifiutate e cancellazione dello storico. La variante `--commission-interval-only` collauda la sincronizzazione e la persistenza dell’intervallo in italiano e inglese per tutti e tre i temi.

Per il collaudo installato, aprire la Home appena caricata e attivare il monitoraggio a scheda visibile. Verificare che un controllo commissione riuscito aggiorni il timestamp del menu principale e lo storico del menu fluttuante. Aprire un corso, tornare alla Home nello stesso documento e ripetere dopo disattivazione e riattivazione. Attendere due controlli all’intervallo selezionato. Cambiare da 10 a 5 minuti e poi da 5 a 10, verificando che la scadenza venga ricalcolata dall’ultimo risultato. Disattivare il monitoraggio e verificare che entrambi i menu disabilitino il selettore senza perdere il valore. Verificare la ripresa al ritorno su una scheda visibile, anche dopo una nuova autenticazione, e la cessazione delle richieste su disattivazione o logout. Infine cancellare lo storico e controllare entrambi i menu.

Il confronto sintetico con 2.36.0 ha isolato due regressioni. Il candidato precedente scartava una credenziale valida dopo un 401/403 di una richiesta senza autenticazione. Inoltre richiedeva un 2xx di un altro endpoint, anche in presenza di una credenziale osservata su una richiesta effettivamente inoltrata. Il controllo usa quella credenziale solo sul percorso commissione autorizzato dal lease, e l’endpoint verifica la sessione. Un 401 della credenziale corrente o un 401/403 della richiesta commissione revoca il relativo stato. Un 403 generico su un’altra risorsa non dimostra il logout. Il menu fluttuante conserva l’ultimo storico accettato durante una lettura temporaneamente rifiutata nello stesso documento e riprova una sola volta. Autorizzazione ritirata, disattivazione, cancellazione e uscita dal documento svuotano questa vista.

All’attivazione, al ritorno su una scheda visibile e dopo una navigazione interna, il bridge chiede se la credenziale osservata è ancora disponibile. La risposta contiene solo il booleano `available`, il motivo sintetico `reason` e l’eventuale `status` HTTP dell’ultimo rifiuto. Una Home appena caricata senza una credenziale osservabile attende, senza polling. In 2.36.0 anche una risposta commissione richiesta dalla pagina poteva alimentare lo storico. Il monitoraggio corrente richiede una richiesta associata al proprio lease e non riutilizza quella risposta passiva.

Se il problema persiste, annotare solo i tre campi di `STUDYWING_COMMISSION_AUTH_STATUS`, se e quando parte la richiesta commissione, il suo stato HTTP e il timestamp nei menu. Evitare di condividere URL completi, intestazioni, corpo o dati accademici.

Il controllo attende traffico autenticato osservabile, resta sospeso in schede nascoste e usa un solo lease per piattaforma e partizione. L’intervallo è di 10 minuti per impostazione predefinita e può essere ridotto a 5. Un valore non supportato usa 10 minuti. La nuova scadenza si calcola dall’ultima osservazione salvata e una richiesta in corso può concludersi. Una riattivazione esplicita ammette un controllo prima dell’intervallo selezionato, con un intervallo minimo di 60 secondi dall’ultimo risultato. Restano applicati il lease di 45 secondi e il limite di inattività della credenziale di 15 minuti. Una richiesta della pagina senza autenticazione, o la sola presenza di un timer, non dimostra l’esecuzione di un controllo.
