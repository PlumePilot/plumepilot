import { buildCourseEpub } from "./epub-core.mjs";

const titleElement = document.getElementById("courseTitle");
const statusElement = document.getElementById("status");
const detailsElement = document.getElementById("details");
const progressBar = document.getElementById("progressBar");
const failuresElement = document.getElementById("failures");
const downloadAgainButton = document.getElementById("downloadAgain");
const cancelBuildButton = document.getElementById("cancelBuild");
const buildController = new AbortController();
let completedDownload = null;
let operationId = null;
let lastOperationMessage = "";
let lastOperationUpdateAt = 0;

const t = globalThis.PlumePilotLanguage?.translate || ((parts, ...values) => String.raw({ raw: parts }, ...values));

const builder = globalThis.PlumePilotBuilderOperation;

function updateOperation(message) {
  if (!operationId) {
    return;
  }

  const now = Date.now();
  if (message === lastOperationMessage && now - lastOperationUpdateAt < 750) {
    return;
  }
  lastOperationMessage = message;
  lastOperationUpdateAt = now;

  builder.request({
    type: "PEGASO_UPDATE_OPERATION",
    operationId,
    patch: {
      phase: "building",
      message,
    },
  });
}
function setProgress(update) {
  statusElement.textContent = update.message;
  if (Number.isFinite(update.percent)) {
    progressBar.style.width = `${Math.min(100, Math.max(0, Math.round(update.percent)))}%`;
  } else if (Number.isFinite(update.completed) && Number.isFinite(update.total)) {
    progressBar.style.width = `${update.total ? Math.round(update.completed / update.total * 100) : 0}%`;
  }
  if (update.details) {
    detailsElement.textContent = update.details;
  } else if (Number.isFinite(update.completed) && Number.isFinite(update.total)) {
    detailsElement.textContent = `${Math.floor(update.completed)} di ${update.total} dispense elaborate`;
  }
  if (update.cancellable === false) {
    cancelBuildButton.disabled = true;
    cancelBuildButton.textContent = "Finalizzazione in corso…";
  }
  updateOperation(update.message);
}
function download(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/epub+zip" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function showFailures(failures) {
  failuresElement.replaceChildren();
  for (const failure of failures) {
    const item = document.createElement("li");
    item.textContent = `${failure.chapter}: ${failure.reason}`;
    failuresElement.appendChild(item);
  }
}
async function start() {
  if (globalThis.PlumePilotLanguage) await PlumePilotLanguage.initializePage();
  const job = await builder.claim();
  if (!job || !job.materials || job.materials.length === 0) {
    throw new Error(t`Impossibile trovare le dispense raccolte.`);
  }
  operationId = job.operationId;
  titleElement.textContent = job.courseTitle;
  document.title = t`${job.courseTitle} – Creazione EPUB`;
  const result = await builder.run(operationId, "material-pdf", job.materials, (readPdf, signal) => buildCourseEpub(
    job.courseTitle,
    job.materials,
    setProgress,
    {
      generatorVersion: chrome.runtime.getManifest().version,
      // Approved for 2.35.1; retain an explicit diagnostic fallback.
      regionalPreservation: new URLSearchParams(location.search).get("epubRegional") !== "0",
      signal, readPdf,
    },
  ), buildController.signal);
  const failures = [...(job.missing || []), ...result.failures];
  showFailures(failures);
  if (!await builder.commit(operationId)) throw new Error(t`Impossibile creare l’EPUB del corso.`);
  if (buildController.signal.aborted) throw new DOMException("Cancelled", "AbortError");
  completedDownload = { bytes: result.bytes, filename: result.filename };
  progressBar.style.width = "100%";
  statusElement.textContent = t`EPUB creato con successo.`;
  detailsElement.textContent = t`${result.included.length} dispense convertite${failures.length ? t`; ${failures.length} saltate` : ""}`;
  cancelBuildButton.hidden = true;
  downloadAgainButton.hidden = false;
  download(result.bytes, result.filename);
  await builder.release(operationId);
}
cancelBuildButton.addEventListener("click", () => {
  if (buildController.signal.aborted) return;
  cancelBuildButton.disabled = true;
  cancelBuildButton.textContent = t`Annullamento in corso…`;
  statusElement.textContent = t`Interruzione sicura della creazione EPUB…`;
  buildController.abort();
});
downloadAgainButton.addEventListener("click", () => {
  if (completedDownload) {
    download(completedDownload.bytes, completedDownload.filename);
  }
});
start().catch(async (error) => {
  console.error("[PlumePilot] EPUB builder failed:", error);
  const cancelled = error?.name === "AbortError";
  statusElement.textContent = cancelled
    ? t`Creazione EPUB annullata.`
    : t`Impossibile creare l’EPUB del corso.`;
  detailsElement.textContent = cancelled
    ? t`Nessun file incompleto è stato scaricato.`
    : error?.message || "Errore sconosciuto";
  progressBar.style.background = cancelled ? "#d99a24" : "#991b1b";
  cancelBuildButton.hidden = true;
  if (operationId) builder.release(operationId);
});
