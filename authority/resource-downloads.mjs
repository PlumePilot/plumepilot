import { exact, identifier, integer, parseOwner } from "./contracts.mjs";
import { resourceBudget } from "./resource-admission.mjs";

const MiB = 1024 * 1024;
const requestOptions = Object.freeze({ method: "GET", credentials: "omit", referrerPolicy: "no-referrer",
  cache: "no-store", redirect: "manual" });
const fields = ["owner", "operationId", "jobId", "type"];
const redirects = new Set([301, 302, 303, 307, 308]);
const abortReasons = new Set(["cancelled", "timeout", "expired", "revoked"]);
const bufferByteLength = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, "byteLength").get;
const denied = reason => ({ ok: false, reason });
const reasonOf = signal => abortReasons.has(signal.reason) ? signal.reason : "cancelled";

function scheduleTimeout(callback, delay) {
  const timer = setTimeout(callback, delay);
  return () => clearTimeout(timer);
}

function deadline(time, reason, now, schedule) {
  const controller = new AbortController();
  const delay = Math.min(2_147_483_647, time - now());
  const close = delay > 0 ? schedule(() => controller.abort(reason), delay) : () => {};
  if (delay <= 0) controller.abort(reason);
  return { signal: controller.signal, close, check() {
    if (now() >= time) controller.abort(reason);
  } };
}

// Consume rejection even when the cancellation wins. A late response may
// still own a body if the transport failed to comply with its signal.
function interrupt(work, signal, late = () => {}) {
  const pending = Promise.resolve(work);
  return new Promise((resolve, reject) => {
    const cleanup = () => signal.removeEventListener("abort", abort);
    const abort = () => { cleanup(); reject(signal.reason); };
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    pending.then(value => {
      cleanup();
      if (signal.aborted) late(value);
      else resolve(value);
    }, error => { cleanup(); reject(error); });
  });
}

function discard(body) {
  try { void body?.cancel().catch(() => {}); } catch { /* The transport may already have closed the body. */ }
}

function releaseChunks(chunks, ownedBuffers) {
  // The consumer may edit the view list or have already detached a slab.
  for (const buffer of ownedBuffers) {
    if (bufferByteLength.call(buffer)) structuredClone(null, { transfer: [buffer] });
  }
  Reflect.set(chunks, "length", 0);
}

function mediaType(type, header, prefix, length, tail) {
  if (type === "material-pdf") {
    return ["application/pdf", "application/octet-stream", ""].includes(header) && length >= 5 &&
      prefix[0] === 37 && prefix[1] === 80 && prefix[2] === 68 && prefix[3] === 70 && prefix[4] === 45 &&
      /%%EOF[\t\n\r ]*$/.test(tail);
  }
  if (prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255 && length >= 5 &&
      tail.endsWith("\xff\xd9") && ["image/jpeg", "application/octet-stream", ""].includes(header)) {
    return "image/jpeg";
  }
  const png = [137, 80, 78, 71, 13, 10, 26, 10];
  return length >= 45 && png.every((value, index) => prefix[index] === value) &&
    String.fromCharCode(...prefix.slice(8)) === "\0\0\0\rIHDR" &&
    tail.endsWith("\0\0\0\0IEND\xaeB\x60\x82") &&
    ["image/png", "application/octet-stream", ""].includes(header) ? "image/png" : false;
}

function readPrefix(chunks, count) {
  const prefix = [];
  for (const chunk of chunks) {
    for (const byte of chunk.subarray(0, count - prefix.length)) prefix.push(byte);
    if (prefix.length === count) break;
  }
  return prefix;
}

function readTail(chunks, count) {
  const tail = [];
  for (let index = chunks.length - 1; index >= 0 && tail.length < count; index -= 1) {
    const chunk = chunks[index];
    for (let byte = chunk.length - 1; byte >= 0 && tail.length < count; byte -= 1) tail.push(chunk[byte]);
  }
  return String.fromCharCode(...tail.reverse());
}

async function readBody(response, type, budget, state, signal) {
  let reader, length = 0;
  let used = 0;
  const chunks = [];
  try {
    if (response.status !== 200 || response.headers.has("content-range")) return denied("response-status");
    if (!response.body) return denied("response-body");
    const contentLength = response.headers.get("content-length");
    const encoding = response.headers.get("content-encoding");
    const identityLength = (!encoding || encoding.toLowerCase() === "identity") &&
      contentLength !== null && /^\d+$/.test(contentLength) ? Number(contentLength) : null;
    // Browser-consumed bytes may have been decoded. A declared length is only
    // an early conservative rejection hint and is not used as a receipt.
    if (identityLength !== null && identityLength > Math.min(budget.resourceBytes, budget.batchBytes - state.bytes)) {
      return denied("budget-bytes");
    }
    reader = response.body.getReader();
    for (;;) {
      const part = await interrupt(reader.read(), signal);
      if (part.done) break;
      if (!(part.value instanceof Uint8Array)) return denied("response-body");
      if (!part.value.byteLength) continue;
      length += part.value.byteLength;
      state.bytes += part.value.byteLength;
      if (length > budget.resourceBytes || state.bytes > budget.batchBytes) return denied("budget-bytes");
      // Slabs bound metadata overhead even if the transport yields tiny chunks.
      for (let offset = 0; offset < part.value.length;) {
        if (!chunks.length || used === chunks.at(-1).length) {
          const capacity = Math.min(64 * 1024, budget.resourceBytes - (length - part.value.length + offset));
          chunks.push(new Uint8Array(capacity));
          used = 0;
        }
        const slab = chunks.at(-1);
        const count = Math.min(slab.length - used, part.value.length - offset);
        slab.set(part.value.subarray(offset, offset + count), used);
        used += count;
        offset += count;
      }
    }
    if (chunks.length) chunks[chunks.length - 1] = chunks.at(-1).subarray(0, used);
    if (identityLength !== null && identityLength > length) return denied("response-incomplete");
    const header = (response.headers.get("content-type") ?? "").split(";", 1)[0].trim().toLowerCase();
    const format = mediaType(type, header, readPrefix(chunks, 16), length, readTail(chunks, 1024));
    if (!format) return denied("response-format");
    // Capture the backing buffers before the consumer can change the views.
    const ownedBuffers = chunks.map(chunk => chunk.buffer);
    return { ok: true, chunks, length, mediaType: format === true ? "application/pdf" : format,
      release: () => releaseChunks(chunks, ownedBuffers) };
  } catch {
    return denied(signal.aborted ? reasonOf(signal) : "body-interrupted");
  } finally {
    if (reader) {
      discard(reader);
      reader.releaseLock();
    } else discard(response.body);
  }
}

function bindAuthorityScope(scope) {
  if (!exact(scope, fields)) return null;
  const owner = parseOwner(scope.owner);
  if (!owner || owner.courseId === null || !identifier(scope.operationId) || !identifier(scope.jobId)) return null;
  return { bound: { ...scope, owner }, key: [owner.partition.mode, owner.partition.id, scope.operationId].join(":") };
}

// claimOperation is the trusted broker's atomic, durable, one-time claim of the
// existing operation (not a per-resource grant). An implementation must refuse
// an already claimed operation after restart. No browser transport is assumed.
export function createResourceDownloads({ admission, claimOperation, transport, now = Date.now, schedule = scheduleTimeout, bindScope = bindAuthorityScope }) {
  if ([admission?.initial, admission?.redirect, admission?.consume, admission?.current,
    claimOperation, transport, now, schedule, bindScope].some(method => typeof method !== "function")) throw TypeError("Invalid resource pipeline");
  const live = new Set();

  return Object.freeze({
    async run(scope, execute, { limits, signal } = {}) {
      if (typeof execute !== "function" || (signal && !(signal instanceof AbortSignal))) return denied("input");
      const binding = bindScope(scope);
      const budget = binding && resourceBudget(binding.bound.type, limits);
      if (!budget) return denied("input");
      const { bound, key } = binding;
      if (live.has(key)) return denied("busy");
      if (signal?.aborted) return denied("cancelled");
      live.add(key);
      const closing = new AbortController();
      const state = { bytes: 0, resources: new Set(), active: new Set(), dispatches: 0, failures: 0 };
      let saveUsage;
      async function checkpoint(signal) {
        if (!saveUsage) return !signal.aborted;
        try {
          return await interrupt(saveUsage({ bytes: state.bytes, resources: state.resources.size,
            dispatches: state.dispatches }), signal) === true && !signal.aborted;
        } catch { return false; }
      }
      try {
        const pending = claimOperation(structuredClone(bound));
        const claim = await (signal ? interrupt(pending, signal) : pending);
        if (!claim || !(claim.signal instanceof AbortSignal) || !integer(claim.deadline) ||
            !integer(claim.attemptMs) || !claim.attemptMs) return denied("authority");
        if (claim.signal.aborted) return denied("revoked");
        saveUsage = claim.checkpoint;
        const end = deadline(claim.deadline, "timeout", now, schedule);
        const revoked = new AbortController();
        const revoke = () => revoked.abort("revoked");
        claim.signal.addEventListener("abort", revoke, { once: true });
        const operationSignal = AbortSignal.any([closing.signal, end.signal, revoked.signal, ...(signal ? [signal] : [])]);
        try {
          if (operationSignal.aborted) return denied(reasonOf(operationSignal));
          // The coordinator owns ordering and consumes each resource before
          // relinquishing its slot. All admitted scope shares this accounting.
          let value;
          try { value = await interrupt(execute({ download }), operationSignal); }
          catch { return denied(operationSignal.aborted ? reasonOf(operationSignal) : "operation"); }
          if (state.active.size) return denied("unfinished");
          return { ok: true, status: state.failures ? "partial" : "completed", value,
            usage: { bytes: state.bytes, resources: state.resources.size, failures: state.failures } };
        } finally {
          closing.abort("cancelled");
          end.close();
          claim.signal.removeEventListener("abort", revoke);
        }

        async function download(resourceId, consume) {
          if (operationSignal.aborted) return denied(reasonOf(operationSignal));
          if (!identifier(resourceId) || typeof consume !== "function") return denied("input");
          if (state.resources.has(resourceId)) return denied("duplicate");
          if (state.active.size >= budget.concurrency) return denied("busy");
          if (state.resources.size >= budget.resources || state.bytes >= budget.batchBytes) {
            state.failures += 1;
            return denied("budget");
          }
          state.resources.add(resourceId);
          const resourceEnd = deadline(Math.min(now() + Math.min(claim.attemptMs, budget.requestMs), claim.deadline),
            "timeout", now, schedule);
          const resourceSignal = AbortSignal.any([operationSignal, resourceEnd.signal]);
          const task = transfer(resourceId, consume, resourceSignal, operationSignal, resourceEnd);
          state.active.add(task);
          try {
            const result = await task;
            if (!result.ok) state.failures += 1;
            return result;
          } finally {
            resourceEnd.close();
            state.active.delete(task);
          }
        }
      } catch {
        return denied(signal?.aborted ? "cancelled" : "operation");
      } finally {
        closing.abort("cancelled");
        await Promise.allSettled([...state.active]);
        live.delete(key);
      }

      async function transfer(resourceId, consume, resourceSignal, operationSignal, resourceEnd) {
        let hops = 0, previousReference;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          resourceEnd.check();
          if (resourceSignal.aborted) return denied(reasonOf(resourceSignal));
          if (state.bytes >= budget.batchBytes) return denied("budget-bytes");
          let permit;
          try {
            permit = await interrupt(admission.initial({ ...bound, resourceId }, budget), resourceSignal);
          } catch { return denied(resourceSignal.aborted ? reasonOf(resourceSignal) : "authority"); }
          if (!permit.ok) return permit;
          if (previousReference === permit.url) return denied("reference-unavailable");
          const initialReference = permit.url;
          for (;;) {
            const outcome = await dispatch(permit, consume, resourceSignal, operationSignal, resourceEnd);
            if (outcome.location === undefined) {
              if (attempt || !["network", "body-interrupted", "retryable-http", "reference-unavailable"].includes(outcome.reason)) {
                return outcome;
              }
              if (outcome.reason === "reference-unavailable") previousReference = initialReference;
              break;
            }
            if (hops >= budget.redirects) return denied("budget-redirects");
            try {
              permit = await interrupt(admission.redirect(permit, outcome.location), resourceSignal);
            } catch { return denied(resourceSignal.aborted ? reasonOf(resourceSignal) : "authority"); }
            if (!permit.ok) return permit;
            hops += 1;
          }
        }
        return denied("network");
      }

      async function dispatch(permit, consume, resourceSignal, operationSignal, resourceEnd) {
        resourceEnd.check();
        if (resourceSignal.aborted) return denied(reasonOf(resourceSignal));
        const expire = deadline(permit.expiresAt, "expired", now, schedule);
        const revoked = new AbortController();
        const revoke = () => revoked.abort("revoked");
        permit.signal.addEventListener("abort", revoke, { once: true });
        const combined = AbortSignal.any([resourceSignal, expire.signal, revoked.signal]);
        try {
          if (combined.aborted) return denied(reasonOf(combined));
          state.dispatches += 1;
          if (!await checkpoint(combined)) return denied(combined.aborted ? reasonOf(combined) : "authority");
          // A journal write can yield. Recheck the grant before consuming it.
          if (saveUsage) {
            const current = await interrupt(admission.current(permit), combined).catch(() => denied("authority"));
            if (!current.ok) return combined.aborted ? denied(reasonOf(combined)) : current;
          }
          resourceEnd.check();
          expire.check();
          if (combined.aborted) return denied(reasonOf(combined));
          if (state.bytes >= budget.batchBytes) return denied("budget-bytes");
          const ready = admission.consume(permit);
          if (!ready.ok) return ready;
          let response;
          try {
            // Call synchronously after consuming the permit. The injected
            // transport must constrain the actual connection and never follow.
            response = await interrupt(transport(permit.url, { ...requestOptions, signal: combined }), combined,
              late => discard(late?.body));
          } catch { return denied(combined.aborted ? reasonOf(combined) : "network"); }
          resourceEnd.check();
          expire.check();
          if (combined.aborted) {
            discard(response?.body);
            return denied(reasonOf(combined));
          }
          if (!integer(response?.status) || typeof response.headers?.get !== "function" ||
              typeof response.headers?.has !== "function") {
            discard(response?.body);
            return denied("response-body");
          }
          if (response.type === "opaqueredirect" || response.type === "opaque" || response.redirected) {
            discard(response.body);
            return denied("opaque-redirect");
          }
          if (redirects.has(response.status)) {
            discard(response.body);
            const location = response.headers.get("location");
            return location ? { location } : denied("redirect");
          }
          if (response.status === 429) {
            discard(response.body);
            return denied("rate-limited");
          }
          if ([401, 403, 404, 410].includes(response.status) || response.status === 408 || response.status >= 500) {
            discard(response.body);
            return denied([401, 403, 404, 410].includes(response.status) ? "reference-unavailable" : "retryable-http");
          }
          const result = await readBody(response, bound.type, budget, state, combined);
          if (!await checkpoint(combined)) {
            if (result.ok) result.release();
            return denied(combined.aborted ? reasonOf(combined) : "authority");
          }
          if (!result.ok) return result;
          const { chunks, mediaType, length } = result;
          const processing = AbortSignal.any([operationSignal, revoked.signal]);
          try {
            const verified = await interrupt(admission.current(permit), combined);
            if (!verified.ok) return verified;
            resourceEnd.check();
            expire.check();
            if (combined.aborted) return denied(reasonOf(combined));
            // After acquisition and its last grant check, a signed reference
            // or network timeout cannot invalidate already admitted bytes.
            resourceEnd.close();
            expire.close();
            await interrupt(consume({ chunks, mediaType, length, signal: processing }), processing);
            return { ok: true, mediaType, length };
          } catch {
            if (processing.aborted) return denied(reasonOf(processing));
            return denied(combined.aborted ? reasonOf(combined) : "consumer");
          }
          finally { result.release(); }
        } finally {
          permit.signal.removeEventListener("abort", revoke);
          expire.close();
        }
      }
    },
  });
}
