(() => {
  "use strict";
  const t = globalThis.PlumePilotLanguage?.translate || ((parts, ...values) => String.raw({ raw: parts }, ...values));

  const titleElement = document.getElementById("courseTitle");
  const statusElement = document.getElementById("status");
  const detailsElement = document.getElementById("details");
  const progressBar = document.getElementById("progressBar");
  const failuresElement = document.getElementById("failures");
  const downloadAgainButton = document.getElementById("downloadAgain");
  let completedDownload = null;
  let operationId = null;

  const builder = globalThis.PlumePilotBuilderOperation;

  function setProgress(update) {
    statusElement.textContent = update.message;

    if (Number.isFinite(update.completed) && Number.isFinite(update.total)) {
      const percent = update.total > 0
        ? Math.round((update.completed / update.total) * 100)
        : 0;
      progressBar.style.width = `${percent}%`;
      detailsElement.textContent = t`${update.completed} di ${update.total} dispense elaborate`;
    }

    if (operationId) {
      builder.request({
        type: "PEGASO_UPDATE_OPERATION",
        operationId,
        patch: { phase: "building", message: update.message },
      });
    }
  }

  function downloadPdf(bytes, filename) {
    const blob = new Blob([bytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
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

    if (!job?.materials?.length) {
      throw new Error(t`Impossibile trovare le dispense raccolte.`);
    }

    operationId = job.operationId;

    titleElement.textContent = job.courseTitle;
    document.title = t`${job.courseTitle} – Creazione PDF`;

    const result = await builder.run(operationId, "material-pdf", job.materials, (readPdf, signal) =>
      PegasoPdfCore.buildCoursePdf(job.courseTitle, job.materials, setProgress, undefined, { readPdf, signal }));
    const allFailures = [...(job.missing || []), ...result.failures];
    showFailures(allFailures);

    if (!await builder.commit(operationId)) throw new Error(t`Impossibile creare il PDF del corso.`);

    completedDownload = {
      bytes: result.bytes,
      filename: result.filename,
    };

    progressBar.style.width = "100%";
    statusElement.textContent = t`PDF creato con successo.`;
    detailsElement.textContent =
      t`${result.included.length} dispense unite` +
      (allFailures.length ? t`; ${allFailures.length} saltate` : "");
    downloadAgainButton.hidden = false;
    downloadPdf(result.bytes, result.filename);
    await builder.release(operationId);
  }

  downloadAgainButton.addEventListener("click", () => {
    if (completedDownload) {
      downloadPdf(completedDownload.bytes, completedDownload.filename);
    }
  });

  start().catch((error) => {
    console.error("[PlumePilot] PDF builder failed:", error);
    statusElement.textContent = t`Impossibile creare il PDF del corso.`;
    detailsElement.textContent = error?.message || "Errore sconosciuto";
    progressBar.style.background = "#991b1b";
    if (operationId) {
      builder.release(operationId);
    }
  });
})();
