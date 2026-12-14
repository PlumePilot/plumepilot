import { buildCourseEpub } from "./epub-core.mjs";

const t = globalThis.PlumePilotLanguage?.translate ||
  ((parts, ...values) => String.raw({ raw: parts }, ...values));

function setBusy(value) {
  building = value;
  pdfButton.disabled = value;
  epubButton.disabled = value;
}

function showFailures(failures) {
  missingList.replaceChildren();
  for (const failure of failures) {
    const item = document.createElement("li");
    item.textContent = `${failure.chapter || t`Dispensa`}: ${failure.reason || t`non disponibile`}`;
    missingList.appendChild(item);
  }
  missingCard.hidden = failures.length === 0;
}

const titleElement = document.getElementById("courseTitle");
const summaryElement = document.getElementById("summary");
const statusElement = document.getElementById("status");
const progressElement = document.getElementById("progressBar");
const pdfButton = document.getElementById("downloadPdf");
const epubButton = document.getElementById("downloadEpub");
const cancelButton = document.getElementById("cancelBuild");
const missingCard = document.getElementById("missingCard");
const missingList = document.getElementById("missingList");

let job = null;
let activeOperationId = null;
let buildController = null;
let building = false;
let lastOperationMessage = "";
let lastOperationUpdateAt = 0;

const builder = globalThis.PlumePilotBuilderOperation;
const runtimeMessage = builder.request;

function updateOperation(message) {
  if (!activeOperationId) return;
  const now = Date.now();
  if (message === lastOperationMessage && now - lastOperationUpdateAt < 750) return;
  lastOperationMessage = message;
  lastOperationUpdateAt = now;
  runtimeMessage({
    type: "PEGASO_UPDATE_OPERATION",
    operationId: activeOperationId,
    patch: { phase: "building", message },
  });
}

function setProgress(update) {
  statusElement.textContent = update.message || t`Creazione in corso…`;
  let percent = Number(update.percent);
  if (!Number.isFinite(percent) && Number.isFinite(update.completed) && Number.isFinite(update.total)) {
    percent = update.total ? update.completed / update.total * 100 : 0;
  }
  if (Number.isFinite(percent)) progressElement.style.width = `${Math.max(0, Math.min(100, Math.round(percent)))}%`;
  updateOperation(statusElement.textContent);
  if (update.cancellable === false) {
    cancelButton.disabled = true;
    cancelButton.textContent = t`Finalizzazione in corso…`;
  }
}

function download(bytes, filename, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function claimExportAchievement() {
  chrome.runtime.sendMessage({ type: "STUDYWING_ACHIEVEMENT_CLAIM", achievementId: "export-materials" }, (result) => {
    if (!chrome.runtime.lastError && result?.accepted && document.documentElement.dataset.visualStyle === "gaming") {
      statusElement.textContent += t` Traguardo completato: +${result.awardedExp} EXP.`;
    }
  });
}

async function acquire(format) {
  const response = await runtimeMessage({ type: "PEGASO_ACQUIRE_OPERATION", kind: format });
  if (!response?.accepted) {
    throw new Error(response?.operation?.message || response?.reason || t`Un’altra operazione PlumePilot è già in corso.`);
  }
  activeOperationId = response.operation.id;
  await runtimeMessage({
    type: "PEGASO_UPDATE_OPERATION",
    operationId: activeOperationId,
    patch: { phase: "building", message: t`Creazione ${format.toUpperCase()} in corso…` },
  });
}

async function build(format) {
  if (building || !job) return;
  setBusy(true);
  await globalThis.PlumePilotLanguage?.load();
  progressElement.style.width = "0%";
  progressElement.style.background = "";
  cancelButton.hidden = false;
  cancelButton.disabled = false;
  cancelButton.textContent = t`Annulla creazione`;
  buildController = new AbortController();

  try {
    await acquire(format);
    const result = await builder.run(activeOperationId, "material-pdf", job.materials, (readPdf, signal) =>
      format === "pdf"
        ? globalThis.PegasoPdfCore.buildCoursePdf(job.courseTitle, job.materials, setProgress, undefined, { readPdf, signal })
        : buildCourseEpub(job.courseTitle, job.materials, setProgress, {
          generatorVersion: chrome.runtime.getManifest().version,
          regionalPreservation: new URLSearchParams(location.search).get("epubRegional") !== "0",
          signal, readPdf,
        }), buildController.signal);
    const failures = [...(job.missing || []), ...(result.failures || [])];
    showFailures(failures);
    if (buildController.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    if (!await builder.commit(activeOperationId)) throw new Error(t`Operazione non trovata.`);
    if (buildController.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    progressElement.style.width = "100%";
    statusElement.textContent = t`${format.toUpperCase()} creato: ${result.included.length} dispense incluse${failures.length ? t`, ${failures.length} saltate` : ""}.`;
    download(
      result.bytes,
      result.filename,
      format === "pdf" ? "application/pdf" : "application/epub+zip",
    );
    claimExportAchievement();
  } catch (error) {
    const cancelled = error?.name === "AbortError";
    statusElement.textContent = cancelled
      ? t`Creazione annullata. Nessun file incompleto è stato scaricato.`
      : t`Impossibile creare il ${format.toUpperCase()}: ${error?.message || t`errore sconosciuto`}`;
    progressElement.style.background = cancelled ? "#d99a24" : "#991b1b";
  } finally {
    cancelButton.hidden = true;
    buildController = null;
    const released = await builder.releaseForReuse(activeOperationId);
    activeOperationId = null;
    if (released) setBusy(false);
    else statusElement.textContent += " " + t`Rilascio dell’operazione non confermato. Chiudi la finestra di creazione.`;
  }
}

cancelButton.addEventListener("click", () => {
  if (!buildController || buildController.signal.aborted) return;
  cancelButton.disabled = true;
  cancelButton.textContent = t`Annullamento in corso…`;
  statusElement.textContent = t`Interruzione della creazione…`;
  buildController.abort();
});
pdfButton.addEventListener("click", () => build("pdf"));
epubButton.addEventListener("click", () => build("epub"));

async function start() {
  if (globalThis.PlumePilotLanguage) await PlumePilotLanguage.initializePage();
  job = await builder.claim();
  if (!job?.materials?.length) throw new Error(t`Impossibile trovare le dispense raccolte.`);
  titleElement.textContent = job.courseTitle;
  document.title = t`${job.courseTitle} – Dispense PlumePilot`;
  summaryElement.textContent = t`${job.materials.length} dispense pronte. Puoi scaricare entrambi i formati, uno alla volta, senza ripetere la raccolta.`;
  showFailures(job.missing || []);
  statusElement.textContent = t`Scegli PDF oppure EPUB.`;
  if (!await builder.releaseForReuse(job.operationId)) {
    setBusy(true);
    statusElement.textContent = t`Rilascio dell’operazione non confermato. Chiudi la finestra di creazione.`;
    return;
  }
  setBusy(false);
}

start().catch((error) => {
  console.error("[PlumePilot] Materials builder failed:", error);
  setBusy(true);
  statusElement.textContent = error?.message || t`Impossibile caricare le dispense raccolte.`;
  progressElement.style.background = "#991b1b";
});
