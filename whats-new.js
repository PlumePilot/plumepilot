(function exposeWhatsNew(root) {
  "use strict";

  const definition = {
    "version": "2.37.1",
    "title": "PlumePilot 2.37.1 — Christmas Edition",
    "summary": "È arrivato il Natale! Scopri il nuovo tema, Pausa? in versione invernale e il suono Campanelli.",
    "items": [
      {
        "title": "Un nuovo tema natalizio",
        "text": "In Preferenze → Interfaccia → Stile visivo scegli Natale, disponibile tutto l’anno. Segue l’aspetto Sistema, Chiaro o Scuro e si sincronizza tra menu principale e fluttuante."
      },
      {
        "title": "Plume in veste natalizia",
        "text": "Plume indossa il cappello di Babbo Natale. Un piccolo albero e nuovi addobbi nelle schede decorano entrambi i menu. Le tue ricompense e preferenze Gaming restano intatte."
      },
      {
        "title": "Una Pausa? tra la neve",
        "text": "Vola in paesaggi invernali con neve leggera e sole o luna in movimento. In Natale scuro, la slitta di Babbo Natale attraversa il cielo accompagnata da un lieve scampanellio se l’audio è attivo. Gli effetti decorativi rispettano il movimento ridotto; le regole del gioco non cambiano."
      },
      {
        "title": "Un nuovo suono: Campanelli",
        "text": "Scegli Campanelli tra i suoni delle notifiche nelle Preferenze, con anteprima e volume regolabile. È disponibile in tutti gli stili, non solo a Natale."
      },
      {
        "title": "Animazioni Gaming più fluide",
        "text": "Le animazioni delle mascotte Gaming non ripartono più a ogni aggiornamento del progresso delle operazioni."
      },
      {
        "title": "Esiti degli esami più organizzati",
        "text": "Consulta gli esiti suddivisi in gruppi espandibili e filtrali per anno."
      },
      {
        "title": "Esportazioni migliorate",
        "text": "Migliorate l'affidabilità delle esportazioni e la gestione delle operazioni in corso. Un messaggio informativo spiega perché un'azione è temporaneamente non disponibile."
      },
      {
        "title": "Controllo commissione migliorato",
        "text": "Migliorata l'affidabilità del monitoraggio durante la navigazione. Ora puoi scegliere un intervallo di controllo di 5 o 10 minuti."
      },
      {
        "title": "Sicurezza rafforzata",
        "text": "Introdotti diversi miglioramenti per rafforzare la sicurezza dell'estensione."
      }
    ]
  };
  const RELEASE = Object.freeze({
    ...definition,
    items: Object.freeze(definition.items.map((item) => Object.freeze(item))),
  });

  root.PlumePilotWhatsNew = Object.freeze({
    RELEASE,
    PENDING_KEY: "plumepilotPendingWhatsNewVersion",
    LAST_SEEN_KEY: "plumepilotLastSeenWhatsNewVersion",
  });
})(globalThis);
