---
layout: default
title: "Informativa sulla privacy di PlumePilot"
---

# Informativa sulla privacy di PlumePilot

[English version](en/)

Ultimo aggiornamento: 14 dicembre 2026.

## 1. Titolare e contatti

PlumePilot è un progetto gratuito e open source.

Contatto privacy: [plumepilot@gmail.com](mailto:plumepilot@gmail.com).

## 2. Scopo di PlumePilot

PlumePilot è un'estensione indipendente che aggiunge strumenti locali per la fruizione, l'organizzazione e lo studio dei corsi Pegaso, Mercatorum e San Raffaele ai quali l'utente è già autorizzato ad accedere.

PlumePilot non è affiliato, approvato o distribuito da Multiversity o dagli atenei supportati.

## 3. Informazioni trattate

Quando necessario per le funzioni scelte dall'utente, PlumePilot può leggere ed elaborare:

- struttura dei corsi, lezioni, capitoli, percentuali e stato delle attività;
- domande, risposte e stato dei test di autovalutazione e degli Obiettivi;
- collegamenti alle dispense, immagini e altri materiali già disponibili all'utente;
- informazioni mostrate nella sezione degli esami online, come corso, data, voto, esito, stato della commissione ed eventuale motivazione comunicata dalla piattaforma;
- preferenze e interazioni con i controlli dell'estensione;
- dati locali relativi a Traguardi, EXP e ricompense cosmetiche.

PlumePilot non richiede direttamente nome, email, matricola o dati di pagamento. Eventuali informazioni personali presenti nei contenuti delle piattaforme supportate vengono trattate soltanto nel browser per fornire le funzioni richieste.

## 4. Autenticazione e richieste verso le piattaforme supportate

Per le funzioni che richiedono l'accesso, PlumePilot può usare l'header di autorizzazione già usato dalla pagina. Il token è tenuto in memoria nel contesto della pagina supportata e usato per richieste HTTPS rivolte al servizio della piattaforma corrente.

Il token non viene salvato nello storage dell'estensione, inserito negli export, registrato nei log o inviato allo sviluppatore. PlumePilot lo elimina quando la pagina viene chiusa o ricaricata, quando rileva un cambio di contesto o la fine della sessione, oppure dopo 15 minuti senza attività valida che ne rinnovi la conservazione. Il provider determina la validità della sessione. PlumePilot può rilevare solo i cambi di contesto e i segnali di logout o rifiuto che la pagina rende osservabili.

Le richieste possono comprendere la lettura della struttura del corso, delle attività e delle fonti dei test, oltre alle operazioni di completamento di test o Obiettivi espressamente abilitate dall'utente.

## 5. Controllo della commissione

Se l'utente abilita il controllo della commissione, PlumePilot effettua letture periodiche esplicite del servizio esami della piattaforma da una scheda supportata con una sessione disponibile. Conserva una selezione dei campi mostrati all'utente, le istantanee necessarie a rilevare variazioni e lo stato delle notifiche. Le variazioni possono attivare badge e un avviso sonoro secondo le preferenze dell'utente.

La cronologia è separata per piattaforma e per contesto di navigazione normale, privato o contenitore dove supportato. Nel profilo ordinario e nei contenitori può sopravvivere al logout. Nello stesso contesto di navigazione può quindi restare visibile dopo un cambio di account. I record privati sono in memoria e vengono eliminati alla fine della navigazione privata o della sessione del browser. L'utente può cancellare i dati degli esami dal menu. PlumePilot non modifica i dati degli esami presso il provider né li invia allo sviluppatore.

## 6. Materiali PDF, EPUB e HTML

Quando l'utente avvia un'esportazione, PlumePilot scarica soltanto materiali e immagini già accessibili attraverso l'account della piattaforma in uso. L'elaborazione e la generazione del file avvengono localmente nel browser.

PlumePilot non carica i documenti generati su server propri o di terze parti.

## 7. Dati conservati localmente

Lo storage persistente dell'estensione nel profilo del browser può contenere preferenze, impostazioni e stato del limite autoplay, dati dei Traguardi, EXP, ricompense e registri per evitare premi duplicati. Contiene anche la cronologia commissione dei contesti non privati descritta al punto 5. Questi dati possono restare nel profilo finché l'utente non li cancella o disinstalla PlumePilot.

I dati necessari a preparare un export, come riferimenti ai materiali e contenuti dei test, possono essere conservati temporaneamente nella memoria di sessione del browser riservata all'estensione. Lo stato viene rimosso dopo la conclusione o l'annullamento verificati. Se l'esito è incerto, lo stato temporaneo può restare fino alla pulizia verificabile o alla fine della sessione del browser. I file già salvati dall'utente restano nella destinazione scelta.

PlumePilot può riutilizzare dati di sola lettura, come struttura del corso, metadati e riferimenti ai materiali, da cache volatili della pagina. Il riuso è limitato al contesto attivo e alla validità dei dati. Il ricaricamento o la chiusura della pagina e i cambi osservabili di contesto o sessione invalidano le cache pertinenti.

## 8. Destinatari e servizi esterni

PlumePilot comunica soltanto con i servizi necessari alle funzioni dichiarate:

- servizi Multiversity ospitati sui domini `*.pegaso.multiversity.click`, `*.mercatorum.multiversity.click` e `*.utsr.multiversity.click`, utilizzati per corsi, attività ed esami;
- risorse CloudFront e Amazon S3 autorizzate nel pacchetto dell’estensione, utilizzate dalla piattaforma per fornire dispense e immagini.

Non esistono server PlumePilot. Lo sviluppatore non riceve i dati trattati dall'estensione.

## 9. Assenza di tracciamento e monetizzazione dei dati

PlumePilot non utilizza:

- analytics o telemetria remota;
- pubblicità;
- profilazione;
- fingerprinting;
- vendita o condivisione commerciale dei dati;
- sistemi di affiliazione inseriti nelle pagine visitate.

Eventuali donazioni al progetto sono volontarie e non comportano lo sblocco di funzionalità o un diverso trattamento dei dati.

## 10. Cancellazione

L'utente può:

- usare **Cancella dati degli esami** per rimuovere cronologia, badge e dati temporanei della commissione nel contesto di navigazione corrente;
- usare il reset dei Traguardi per rimuovere Traguardi, EXP e ricompense;
- disinstallare PlumePilot per richiedere al browser la rimozione dello storage locale associato all’estensione.

La cancellazione locale non modifica i dati conservati dalla piattaforma in uso.

## 11. Sicurezza

PlumePilot limita i permessi e i domini accessibili a quelli necessari, usa connessioni HTTPS e non esegue codice remoto. Nessun sistema può garantire sicurezza assoluta; eventuali vulnerabilità possono essere segnalate privatamente a [plumepilot@gmail.com](mailto:plumepilot@gmail.com).

## 12. Modifiche all'informativa

Questa informativa verrà aggiornata quando cambieranno in modo sostanziale le funzionalità o le modalità di trattamento. La data dell'ultimo aggiornamento sarà sempre indicata all'inizio della pagina.

Per domande sulla presente informativa o sul trattamento locale dei dati è possibile scrivere a [plumepilot@gmail.com](mailto:plumepilot@gmail.com).

## Hosting della documentazione

La documentazione e l’informativa sulla privacy di PlumePilot sono ospitate tramite GitHub Pages. Durante la visita di queste pagine, GitHub può trattare informazioni tecniche, come l’indirizzo IP, secondo la propria informativa sulla privacy e per finalità di sicurezza. Questo trattamento è indipendente dal funzionamento dell’estensione PlumePilot.

## Conformità all’uso limitato dei dati

PlumePilot utilizza le informazioni trattate esclusivamente per fornire le funzionalità visibili e richieste dall’utente, in conformità alla Chrome Web Store User Data Policy, inclusi i requisiti di uso limitato (Limited Use).

I dati non vengono utilizzati o trasferiti per pubblicità personalizzata, profilazione, valutazioni creditizie o vendita a terzi. Lo sviluppatore non riceve e non può leggere i dati trattati dall’estensione. PlumePilot non li trasferisce a soggetti estranei ai servizi tecnicamente necessari per fornire le funzionalità richieste.
