import { exact, identifier, integer, parseOwner, sameOwner } from "./contracts.mjs";

const MiB = 1024 * 1024;
const budgets = Object.freeze({
  "material-pdf": Object.freeze({
    resourceBytes: 64 * MiB, batchBytes: 512 * MiB, resources: 256, requestMs: 90_000, redirects: 3, concurrency: 2,
  }),
  "export-image": Object.freeze({
    resourceBytes: 8 * MiB, batchBytes: 64 * MiB, resources: 256, requestMs: 15_000, redirects: 2, concurrency: 3,
  }),
});
const fields = ["owner", "operationId", "jobId", "resourceId", "type"];
const denied = reason => ({ ok: false, reason });

export function resourceBudget(type, limits) {
  if (typeof type !== "string" || !Object.hasOwn(budgets, type)) return null;
  const maximum = budgets[type];
  if (limits === undefined) return maximum;
  const keys = Object.keys(maximum);
  if (!exact(limits, keys) || keys.some(key => !integer(limits[key]) || limits[key] > maximum[key] ||
      (key !== "redirects" && limits[key] === 0)) ||
      limits.resourceBytes > limits.batchBytes || limits.concurrency > limits.resources) return null;
  return Object.freeze({ ...limits });
}

// The broker supplies a fresh, current grant for the exact resource and
// an abort signal tied to its lifetime. This adapter does no I/O itself.
export function createResourceAdmission({ destinations, readGrant, now = Date.now }) {
  if ([destinations?.initial, destinations?.redirect, readGrant, now].some(method => typeof method !== "function")) {
    throw new TypeError("Invalid resource admission configuration");
  }
  const permits = new WeakMap();

  async function check(request) {
    if (!exact(request, fields)) return denied("input");
    const { operationId, jobId, resourceId, type } = request;
    const owner = parseOwner(request.owner);
    if (!owner || owner.courseId === null || ![operationId, jobId, resourceId].every(identifier) ||
        !resourceBudget(type)) return denied("input");

    let grant;
    try {
      grant = await readGrant({ owner: structuredClone(owner), operationId, jobId, resourceId, type });
    } catch { return denied("authority"); }
    if (!exact(grant, [...fields, "url", "expiresAt", "signal"]) ||
        !sameOwner(owner, parseOwner(grant.owner)) || operationId !== grant.operationId ||
        jobId !== grant.jobId || resourceId !== grant.resourceId || type !== grant.type ||
        !(grant.signal instanceof AbortSignal)) return denied("authority");
    const time = now();
    if (grant.signal.aborted) return denied("revoked");
    if (!integer(time) || !integer(grant.expiresAt) || time >= grant.expiresAt) return denied("expired");
    return { ok: true, request: { owner, operationId, jobId, resourceId, type }, grant };
  }

  function permit(checked, url, redirects, budget) {
    const { grant, request } = checked;
    const value = Object.freeze({ ok: true, url, redirects, budget, expiresAt: grant.expiresAt, signal: grant.signal });
    permits.set(value, { request, reference: grant.url });
    return value;
  }

  async function current(previous) {
    const record = permits.get(previous);
    if (!record) return denied("authority");
    const checked = await check(record.request);
    if (!checked.ok) return checked;
    if (permits.get(previous) !== record || checked.grant.signal !== previous.signal ||
        checked.grant.expiresAt !== previous.expiresAt || checked.grant.url !== record.reference) {
      return denied("authority");
    }
    return { ok: true };
  }

  return Object.freeze({
    consume(permit) {
      const record = permits.get(permit);
      if (!record || record.dispatched) return denied("authority");
      if (permit.signal.aborted) return denied("revoked");
      const time = now();
      if (!integer(time) || time >= permit.expiresAt) return denied("expired");
      record.dispatched = true;
      return { ok: true };
    },
    current,
    async initial(request, limits) {
      const checked = await check(request);
      if (!checked.ok) return checked;
      const budget = resourceBudget(checked.request.type, limits);
      if (!budget) return denied("budget");
      const url = destinations.initial(checked.request.owner.platform, checked.request.type, checked.grant.url);
      return url ? permit(checked, url, 0, budget) : denied("destination");
    },
    async redirect(previous, location) {
      const record = permits.get(previous);
      if (!record) return denied("authority");
      if (previous.redirects >= previous.budget.redirects) return denied("budget");
      const checked = await check(record.request);
      if (!checked.ok) return checked;
      if (permits.get(previous) !== record || checked.grant.signal !== previous.signal ||
          checked.grant.expiresAt !== previous.expiresAt || checked.grant.url !== record.reference) {
        return denied("authority");
      }
      const url = destinations.redirect(record.request.owner.platform, record.request.type, previous.url, location);
      if (!url) return denied("redirect");
      permits.delete(previous);
      return permit(checked, url, previous.redirects + 1, previous.budget);
    },
  });
}
