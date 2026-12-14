import { cmapNames } from "./epub-pdf-cmap-names.mjs";
import { installCollectionMethods } from "./epub-pdf-collections.mjs";

const workerUrl = new URL("./epub-pdf-worker.mjs", import.meta.url);
const fontUrl = new URL("./vendor/standard_fonts/", import.meta.url);
const cmapUrl = new URL("./vendor/cmaps/", import.meta.url);
const decoderUrl = new URL("./vendor/wasm/", import.meta.url);
const standardFonts = new Set([
  "FoxitDingbats.pfb", "FoxitFixed.pfb", "FoxitFixedBold.pfb", "FoxitFixedBoldItalic.pfb",
  "FoxitFixedItalic.pfb", "FoxitSerif.pfb", "FoxitSerifBold.pfb", "FoxitSerifBoldItalic.pfb",
  "FoxitSerifItalic.pfb", "FoxitSymbol.pfb", "LiberationSans-Bold.ttf",
  "LiberationSans-BoldItalic.ttf", "LiberationSans-Italic.ttf", "LiberationSans-Regular.ttf",
]);

const cmaps = new Set(cmapNames);

class LocalPdfAssets {
  async fetch({ kind, filename }) {
    const directory = kind === "standardFontDataUrl" && standardFonts.has(filename) ? fontUrl
      : kind === "cMapUrl" && cmaps.has(filename) ? cmapUrl : null;
    if (!directory) throw new Error("Unbundled PDF asset");
    const response = await fetch(new URL(filename, directory), {
      credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
    });
    if (!response.ok) throw new Error("Missing packaged PDF asset");
    return new Uint8Array(await response.arrayBuffer());
  }
}

const abortError = () => new DOMException("PDF conversion cancelled.", "AbortError");
const text = message => globalThis.PlumePilotLanguage?.text?.(message) || message;
const imageError = () => new Error(text("Impossibile decodificare una o più immagini della dispensa."));

export class ParserCleanupError extends Error {
  constructor(cause) {
    super(text("Chiusura del parser PDF non verificata. Chiudi la finestra di creazione."), { cause });
    this.name = "ParserCleanupError";
  }
}

// Browser parsing uses the packaged worker. The Node path serves local renderer tests.
export class ParserSession {
  #signal;
  #raw;
  #worker;
  #task;
  #close;
  #fault;
  #imageFailed = false;
  #pending = 0;
  #listeners = new AbortController();

  constructor(signal) {
    this.#signal = signal;
  }

  check() {
    if (this.#fault) throw this.#fault;
    if (this.#signal?.aborted) throw abortError();
    if (this.#imageFailed) throw imageError();
  }

  #terminate() {
    this.#listeners.abort();
    this.#raw?.terminate();
    this.#raw = null;
  }

  async #startWorker(lib) {
    const raw = new Worker(workerUrl, { type: "module" });
    this.#raw = raw;
    const ready = Promise.withResolvers();
    const signal = this.#listeners.signal;
    let started = false;
    const failed = () => {
      if (!started) ready.reject(new Error("Packaged PDF worker failed to start"));
      else {
        this.#fault = new ParserCleanupError(new Error("PDF worker failed"));
        // Pending work deliberately owns its original settlement. Terminating
        // a worker cannot resolve or release an outstanding parser request.
        this.#terminate();
      }
    };
    raw.addEventListener("error", event => { event.preventDefault(); failed(); }, { signal });
    raw.addEventListener("messageerror", failed, { signal });
    raw.addEventListener("message", ({ data }) => {
      if (data?.sourceName === "worker" && data.targetName === "main" && data.action === "ready") {
        started = true;
        ready.resolve();
      }
      // PDF.js reports failed XObject decodes as null object data.
      if ((data?.action === "obj" && data.data?.[2] === "Image" && data.data[3] === null) ||
          (data?.action === "commonobj" && data.data?.[1] === "Image" && data.data[2] === null)) {
        this.#imageFailed = true;
      }
    }, { signal });
    const cancelStart = () => ready.reject(abortError());
    this.#signal?.addEventListener("abort", cancelStart, { once: true });
    try {
      if (this.#signal?.aborted) cancelStart();
      await ready.promise;
      this.check();
      this.#worker = new lib.PDFWorker({ port: raw });
    } finally {
      this.#signal?.removeEventListener("abort", cancelStart);
    }
  }

  async load(lib, bytes) {
    this.check();
    installCollectionMethods();
    const node = typeof window === "undefined" && typeof process === "object" && Boolean(process.versions?.node);
    if (!node) await this.#startWorker(lib);
    return this.run(() => {
      this.#task = lib.getDocument({
        data: new Uint8Array(bytes),
        worker: this.#worker,
        stopAtErrors: true,
        useWasm: false,
        disableWorkerRendering: true,
        wasmUrl: decoderUrl.href,
        enableXfa: false,
        useWorkerFetch: false,
        standardFontDataUrl: node ? process.getBuiltinModule("node:url").fileURLToPath(fontUrl) : fontUrl.href,
        cMapUrl: node ? process.getBuiltinModule("node:url").fileURLToPath(cmapUrl) : cmapUrl.href,
        ...(node ? {} : { BinaryDataFactory: LocalPdfAssets }),
      });
      return this.#task.promise;
    });
  }

  async run(work) {
    this.check();
    this.#pending++;
    try {
      const result = await work();
      this.check();
      return result;
    } catch (error) {
      this.check();
      throw error;
    } finally {
      this.#pending--;
    }
  }

  // Text-only pages can request an operator list without waiting for image
  // objects. Wait for those dependencies before treating the chapter as valid.
  page(lib, page) {
    const visit = () => this.run(async () => {
      const operators = await page.getOperatorList();
      this.check();
      const images = new Set();
      for (let index = 0; index < operators.fnArray.length; index++) {
        if (operators.fnArray[index] !== lib.OPS.dependency) continue;
        for (const id of operators.argsArray[index]) {
          if (typeof id === "string" && /(?:^|_)img_/.test(id)) images.add(id);
        }
      }
      const decoded = await Promise.all([...images].map(id => {
        const objects = id.startsWith("g_") ? page.commonObjs : page.objs;
        return objects.has(id) ? objects.get(id) : new Promise(resolve => objects.get(id, resolve));
      }));
      if (decoded.some(image => image === null)) throw imageError();
      return operators;
    });
    return {
      getViewport: options => page.getViewport(options),
      getTextContent: () => this.run(() => page.getTextContent()),
      getOperatorList: visit,
      render: options => {
        let task;
        const promise = this.run(() => {
          task = page.render(options);
          return task.promise;
        });
        return { promise, cancel: () => task?.cancel() };
      },
      cleanup: () => page.cleanup(),
    };
  }

  close() {
    return this.#close ??= this.#destroy();
  }

  async #destroy() {
    try {
      if (this.#fault) throw this.#fault;
      if (this.#pending) throw new Error("PDF parser work is still pending");
      await this.#task?.destroy();
      if (this.#fault) throw this.#fault;
    } catch (error) {
      throw error instanceof ParserCleanupError ? error : new ParserCleanupError(error);
    } finally {
      try {
        this.#worker?.destroy();
      } catch (error) {
        throw new ParserCleanupError(error);
      } finally {
        this.#terminate();
      }
    }
  }
}
