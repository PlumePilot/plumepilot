const platforms = new Set(["pegaso", "mercatorum", "utsr"]);
const modes = new Set(["normal", "private"]);
const kinds = Object.freeze({
  turboTest: Object.freeze({ test: "read", completeTest: "write" }),
  objectives: Object.freeze({ objective: "read", completeObjective: "write" }),
  commission: Object.freeze({ exams: "read" }),
  collectTests: Object.freeze({ test: "read" }),
  collectMaterials: Object.freeze({ material: "read" }),
  courseProgress: Object.freeze({ outline: "read", progress: "read" }),
  firstIncomplete: Object.freeze({ outline: "read", progress: "read", navigate: "local" }),
  continuousPlayback: Object.freeze({ progress: "read", navigate: "local", playback: "local" }),
  documentBatch: Object.freeze({ document: "read", exportPdf: "local", exportEpub: "local", exportHtml: "local" }),
  playbackSession: Object.freeze({ handoff: "local", present: "local" }),
  playbackControl: Object.freeze({ stop: "local" }),
});

export const limits = Object.freeze({
  steps: 1000, records: 64, leaseMs: 120_000, lifetimeMs: 3_600_000, renewals: 29, attemptMs: 30_000,
});

const hour = 3_600_000;
const policies = Object.freeze({
  documentBatch: Object.freeze({
    steps: 2048, leaseMs: 120_000, lifetimeMs: 3 * hour, renewals: 89, attemptMs: 90_000, continuity: true,
  }),
  playbackSession: Object.freeze({
    steps: 1200, leaseMs: 300_000, lifetimeMs: 8 * hour, renewals: 95, attemptMs: 30_000, continuity: true,
  }),
});

export const operationPolicy = kind => Object.hasOwn(policies, kind) ? policies[kind] : limits;

export function attemptBudget(kind, action) {
  return kind === "documentBatch" && action === "document" ? 15_000 : operationPolicy(kind).attemptMs;
}

export const integer = value => Number.isSafeInteger(value) && value >= 0;
export const identifier = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,96}$/.test(value);

export function exact(value, fields) {
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return false;
  const keys = Reflect.ownKeys(value);
  return keys.length === fields.length && fields.every(key => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor?.enumerable === true && Object.hasOwn(descriptor, "value");
  });
}

export function parsePartition(value) {
  if (!exact(value, ["mode", "id"]) || !modes.has(value.mode) || !identifier(value.id)) return null;
  return { mode: value.mode, id: value.id };
}

export function samePartition(left, right) {
  return left.mode === right.mode && left.id === right.id;
}

export function parseOwner(value) {
  if (!exact(value, ["partition", "platform", "accountId", "sessionId", "courseId", "tabId", "frameId",
    "documentId", "visitId"])) return null;
  const partition = parsePartition(value.partition);
  if (!partition || !platforms.has(value.platform) || !integer(value.tabId) || value.frameId !== 0 ||
      ![value.accountId, value.sessionId, value.documentId, value.visitId].every(identifier) ||
      !(value.courseId === null || identifier(value.courseId))) return null;
  return { ...value, partition };
}

export function sameOwner(left, right) {
  return sameOperationSubject(left, right) && left.tabId === right.tabId &&
    left.documentId === right.documentId && left.visitId === right.visitId;
}

export function sameOperationSubject(left, right) {
  return Boolean(right && samePartition(left.partition, right.partition) && left.platform === right.platform &&
    left.accountId === right.accountId && left.sessionId === right.sessionId && left.courseId === right.courseId);
}

export function parsePlan(value) {
  if (!exact(value, ["owner", "kind", "steps"])) return null;
  const owner = parseOwner(value.owner);
  const { kind, steps } = value;
  if (!owner || typeof kind !== "string" || !Object.hasOwn(kinds, kind) ||
      !Array.isArray(steps) || steps.length === 0 || steps.length > operationPolicy(kind).steps ||
      (kind === "commission" ? steps.length !== 1 : owner.courseId === null)) return null;

  const plan = [];
  for (let index = 0; index < steps.length; index += 1) {
    const step = Object.getOwnPropertyDescriptor(steps, String(index))?.value;
    if (!exact(step, ["action", "targetId"]) || typeof step.action !== "string" ||
        !Object.hasOwn(kinds[kind], step.action) || (kind === "commission"
          ? step.targetId !== null : !identifier(step.targetId))) return null;
    plan.push({ action: step.action, targetId: step.targetId });
  }
  if (kind === "documentBatch") {
    const sources = new Set();
    for (const [index, step] of plan.entries()) {
      if (step.action !== "document") {
        if (index !== plan.length - 1 || index === 0) return null;
      } else {
        if (sources.has(step.targetId)) return null;
        sources.add(step.targetId);
      }
    }
  }
  if (kind === "playbackSession" && (plan.length % 2 !== 1 || plan.some((step, index) =>
    index % 2 === 0 ? step.action !== "present" : step.action !== "handoff" ||
      step.targetId !== plan[index + 1].targetId))) return null;
  if (kind === "playbackControl" && plan.length !== 1) return null;
  return { owner, kind, steps: plan };
}

export function effect(kind, action) {
  return kinds[kind][action];
}
