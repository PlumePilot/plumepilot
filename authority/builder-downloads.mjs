import { resourceBudget } from "./resource-admission.mjs";
import { createResourceDownloads } from "./resource-downloads.mjs";
import { legacyBuilderDestination } from "./resource-destinations.mjs";

const denied = reason => ({ ok: false, reason });
const code = suffix => "PEGASO_" + suffix;

function resourceError(reason) {
  const language = globalThis.PlumePilotLanguage;
  const message = language?.text?.("Risorsa non disponibile o non consentita.") ||
    "Risorsa non disponibile o non consentita.";
  const error = new Error(message);
  error.resourceFailure = reason;
  return error;
}

// Bind downloads to the claimed builder and its original inventory.
export async function runBuilderDownloads({ operationId, type, urls, request, signal, onUnavailable = () => {}, transport = globalThis.fetch }, build) {
  const budget = resourceBudget(type);
  if (!budget || signal?.aborted) throw new DOMException("Build cancelled", "AbortError");
  const invoke = suffix => request({ type: code(suffix), operationId });
  let lease = await invoke("BEGIN_BUILD");
  if (!lease?.accepted) throw resourceError("authority");

  const controller = new AbortController();
  const active = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  const resources = new Map();
  const available = new Map();
  for (const [index, url] of urls.entries()) {
    if (type === "export-image" && available.has(url)) continue;
    const id = String(index);
    resources.set(id, legacyBuilderDestination(type, url));
    if (!available.has(url)) available.set(url, []);
    available.get(url).push(id);
  }

  let renewalTimer;
  let buildWork;
  let buildFailure;
  const closeSource = tabId => {
    if (tabId === lease.sourceTabId) controller.abort("revoked");
  };
  const terminate = () => controller.abort("revoked");
  const live = async () => {
    if (active.aborted || Date.now() >= lease.until || !(await invoke("VALIDATE_BUILD"))?.accepted) {
      terminate();
      return false;
    }
    return !active.aborted;
  };
  const schedule = () => {
    if (active.aborted || lease.until === lease.deadline) return;
    renewalTimer = setTimeout(async () => {
      try {
        if (active.aborted || Date.now() >= lease.until) return terminate();
        const renewed = await invoke("RENEW_BUILD");
        if (!renewed?.accepted) return terminate();
        lease = { ...lease, ...renewed };
        schedule();
      } catch { terminate(); }
    }, Math.max(0, lease.until - Date.now() - 60_000));
  };
  globalThis.chrome?.tabs?.onRemoved?.addListener(closeSource);

  const permits = new WeakSet();
  const admission = {
    async initial({ resourceId }) {
      const url = resources.get(resourceId);
      if (!url) return denied("destination");
      if (!await live()) return denied("revoked");
      const permit = { ok: true, url, expiresAt: lease.deadline, signal: active };
      permits.add(permit);
      return permit;
    },
    redirect: () => denied("redirect"),
    consume(permit) {
      return permits.delete(permit) && !active.aborted && Date.now() < lease.until
        ? { ok: true } : denied("revoked");
    },
    async current(permit) {
      return permit.signal === active && await live() ? { ok: true } : denied("revoked");
    },
  };
  const scope = Object.freeze({ operationId, type });
  const pipeline = createResourceDownloads({
    admission, transport,
    bindScope: candidate => candidate === scope ? { bound: scope, key: operationId } : null,
    claimOperation: () => ({ signal: active, deadline: lease.deadline, attemptMs: budget.requestMs }),
  });

  // Preserve order of excess requests while image consumers run concurrently.
  // The download pipeline still enforces the resource and byte ceilings.
  const lanes = Array.from({ length: budget.concurrency }, () => Promise.resolve());
  let cursor = 0;
  try {
    schedule();
    const result = await pipeline.run(scope, ({ download }) => {
      const read = url => {
        const resourceId = available.get(url)?.shift();
        if (resourceId === undefined) return Promise.reject(resourceError("destination"));
        const lane = cursor++ % lanes.length;
        const task = lanes[lane].then(async () => {
          let asset;
          const outcome = await download(resourceId, ({ chunks, length, mediaType }) => {
            const bytes = new Uint8Array(length);
            let offset = 0;
            for (const chunk of chunks) {
              bytes.set(chunk, offset);
              offset += chunk.byteLength;
            }
            asset = { bytes, mediaType };
          });
          if (!outcome.ok) {
            if (outcome.reason === "reference-unavailable" && !active.aborted) onUnavailable(url);
            throw resourceError(outcome.reason);
          }
          return asset;
        });
        lanes[lane] = task.catch(() => {});
        return task;
      };
      buildWork = Promise.resolve().then(() => build(read, active)).catch(error => {
        buildFailure = error;
        throw error;
      });
      return buildWork;
    }, { signal: active });
    if (signal?.aborted) throw new DOMException("Build cancelled", "AbortError");
    if (result.reason === "operation" && buildFailure && !active.aborted) throw buildFailure;
    if (!result.ok || !await live()) throw resourceError(result.reason || "revoked");
    return result.value;
  } finally {
    controller.abort("cancelled");
    clearTimeout(renewalTimer);
    globalThis.chrome?.tabs?.onRemoved?.removeListener(closeSource);
    // Keep ownership until the build and its consumers have actually settled.
    await Promise.allSettled([buildWork, ...lanes]);
    if (buildFailure?.name === "ParserCleanupError") throw buildFailure;
  }
}
