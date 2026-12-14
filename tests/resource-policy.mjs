import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { createResourceDestinations } from "../authority/resource-destinations.mjs";
import { createResourceAdmission, resourceBudget } from "../authority/resource-admission.mjs";

const origin = "https://materials.example";
const cdn = "https://cdn.example";
const firstUrl = origin + "/course/file.pdf";
const imageUrl = origin + "/images/figure.png";
const rules = [
  { platform: "pegaso", type: "material-pdf", host: "materials.example", path: "/course/",
    initial: true, redirectFrom: ["materials.example"] },
  { platform: "pegaso", type: "material-pdf", host: "cdn.example", path: "/files/",
    initial: false, redirectFrom: ["materials.example", "cdn.example"] },
  { platform: "pegaso", type: "export-image", host: "materials.example", path: "/images/",
    initial: true, redirectFrom: [] },
];
const owner = { platform: "pegaso", tabId: 7, frameId: 0, accountId: "mock-account", sessionId: "mock-session",
  courseId: "mock-course", documentId: "mock-document", visitId: "mock-visit", partition: { mode: "normal", id: "mock" } };
const request = { owner, type: "material-pdf", operationId: "op", jobId: "job", resourceId: "res" };

function fixture() {
  let time = 10;
  const controller = new AbortController();
  const grant = { ...structuredClone(request), url: firstUrl, expiresAt: 20, signal: controller.signal };
  const admission = createResourceAdmission({
    destinations: createResourceDestinations(rules),
    readGrant: async () => ({ ...grant }), now: () => time,
  });
  return { grant, admission, controller, at: value => { time = value; } };
}

test("unconfigured production policy denies all destinations", () => {
  const policy = createResourceDestinations();
  assert.equal(policy.initial("pegaso", "material-pdf", firstUrl), null);
  assert.equal(policy.redirect("pegaso", "material-pdf", firstUrl, "other.pdf"), null);
});

test("qualified HTTPS rules are exact by platform, type, host and path", () => {
  const callerRules = structuredClone(rules);
  const policy = createResourceDestinations(callerRules);
  callerRules[0].host = "changed.example";
  assert.equal(policy.initial("pegaso", "material-pdf",
    "HTTPS://MATERIALS.EXAMPLE:443/course/lecture%20notes.pdf?expiry=20&key=a%2Fb"),
    origin + "/course/lecture%20notes.pdf?expiry=20&key=a%2Fb");
  assert.equal(policy.initial("pegaso", "export-image", imageUrl), imageUrl);
  assert.equal(policy.initial("mercatorum", "material-pdf", firstUrl), null);
  assert.equal(policy.initial("utsr", "material-pdf", firstUrl), null);
  assert.equal(policy.initial("pegaso", "export-image", firstUrl), null);
  assert.equal(policy.initial("pegaso", "material-pdf", origin + "/course-other/file.pdf"), null);
  assert.equal(policy.initial("pegaso", "material-pdf", cdn + "/files/file.pdf"), null);
});

test("configuration rejects wildcard, local and ambiguous authorities", () => {
  for (const host of ["*.example", "host.local", "a.internal", "a.home.arpa", "127.0.0.1",
    "[::1]", "materials.example.", "materials.example:443"]) {
    assert.throws(() => createResourceDestinations([{ ...rules[0], host }]), TypeError);
  }
  assert.throws(() => createResourceDestinations([{ ...rules[0], redirectFrom: ["*.example"] }]), TypeError);
  assert.throws(() => createResourceDestinations([{ ...rules[0], path: "/course/../" }]), TypeError);
});

test("ambiguous and unsupported references are rejected before normalization", () => {
  const policy = createResourceDestinations(rules);
  for (const value of [
    "", null, { url: firstUrl }, firstUrl + " ", firstUrl + "#", "http://materials.example/course/file.pdf",
    "file:///course/file.pdf", "https://materials.example:444/course/file.pdf",
    "https://materials.example./course/file.pdf", "https://sample@materials.example/course/file.pdf",
    "https://materials.example.unknown/course/file.pdf", "https://sub.materials.example/course/file.pdf",
    "https://[::1]/course/file.pdf", "https://127.0.0.1/course/file.pdf",
    origin + "/outside/../course/file.pdf", origin + "/course/%2e/file.pdf", origin + "/course/file%2Fname.pdf",
    origin + "/course//file.pdf", origin + "/course/file%.pdf", origin + "/course/file.pdf?key=" + "a".repeat(8192),
  ]) assert.equal(policy.initial("pegaso", "material-pdf", value), null, String(value).slice(0, 100));
});

test("redirects approve each destination and only explicitly permitted predecessor hosts", () => {
  const policy = createResourceDestinations(rules);
  assert.equal(policy.redirect("pegaso", "material-pdf", firstUrl, "other.pdf"), origin + "/course/other.pdf");
  assert.equal(policy.redirect("pegaso", "material-pdf", firstUrl, cdn + "/files/a.pdf"), cdn + "/files/a.pdf");
  assert.equal(policy.redirect("pegaso", "material-pdf", cdn + "/files/a.pdf", "b.pdf"), cdn + "/files/b.pdf");
  assert.equal(policy.redirect("pegaso", "material-pdf", cdn + "/files/a.pdf", firstUrl), null);
  assert.equal(policy.redirect("pegaso", "material-pdf", origin + "/other/", firstUrl), null);
  assert.equal(policy.redirect("pegaso", "export-image", imageUrl, "other.png"), null);
  for (const location of ["//cdn.example/files/a.pdf", cdn + "/other/a.pdf", "http://cdn.example/files/a.pdf",
    "/course/%2e/a.pdf", "https://unlisted.example/files/a.pdf", firstUrl + "#local"]) {
    assert.equal(policy.redirect("pegaso", "material-pdf", firstUrl, location), null);
  }
});

test("requested budgets can only tighten the provisioned network limits", () => {
  const limits = resourceBudget("material-pdf");
  assert.ok(Object.isFrozen(limits));
  assert.equal(resourceBudget("other"), null);
  assert.equal(resourceBudget("material-pdf", { ...limits, requestMs: limits.requestMs + 1 }), null);
  assert.equal(resourceBudget("material-pdf", { ...limits, resources: 1, concurrency: 2 }), null);
  assert.equal(resourceBudget("material-pdf", { ...limits, batchBytes: 1024 }), null);
  assert.equal(resourceBudget("export-image", { ...resourceBudget("export-image"), resourceBytes: Infinity }), null);
  assert.equal(resourceBudget("material-pdf", { ...limits, redirects: 0 }).redirects, 0);
});

test("admission binds owner, job, operation, resource and type to the broker grant", async () => {
  const { admission, grant } = fixture();
  for (const modified of [
    { ...request, jobId: "different" }, { ...request, operationId: "different" },
    { ...request, resourceId: "different" }, { ...request, type: "export-image" },
    { ...request, owner: { ...owner, accountId: "different" } },
    { ...request, owner: { ...owner, courseId: "different" } },
    { ...request, owner: { ...owner, sessionId: "different" } },
    { ...request, owner: { ...owner, partition: { ...owner.partition, mode: "private" } } },
  ]) assert.equal((await admission.initial(modified)).reason, "authority");
  assert.equal((await admission.initial({ ...request, url: firstUrl })).reason, "input");
  grant.url = imageUrl;
  assert.equal((await admission.initial(request)).reason, "destination");
});

test("expiration and revocation also fence redirects", async () => {
  const sleeping = fixture();
  const initial = await sleeping.admission.initial(request);
  assert.equal(initial.url, firstUrl);
  sleeping.at(20);
  assert.equal((await sleeping.admission.initial(request)).reason, "expired");
  assert.equal((await sleeping.admission.redirect(initial, "other.pdf")).reason, "expired");
  const revoked = fixture();
  const permit = await revoked.admission.initial(request);
  revoked.controller.abort();
  assert.equal((await revoked.admission.initial(request)).reason, "revoked");
  assert.equal((await revoked.admission.redirect(permit, "other.pdf")).reason, "revoked");
});

test("redirect permits are local, single use and subject to a hop budget", async () => {
  const { admission, grant } = fixture();
  const initial = await admission.initial(request, { ...resourceBudget(request.type), redirects: 1 });
  assert.equal((await admission.redirect({ ...initial }, "other.pdf")).reason, "authority");
  assert.equal((await fixture().admission.redirect(initial, "other.pdf")).reason, "authority");
  grant.url = origin + "/course/fresh.pdf";
  assert.equal((await admission.redirect(initial, "other.pdf")).reason, "authority");
  grant.url = firstUrl;
  const results = await Promise.all([admission.redirect(initial, "other.pdf"), admission.redirect(initial, "third.pdf")]);
  assert.equal(results.filter(result => result.ok).length, 1);
  assert.equal((await admission.redirect(results.find(result => result.ok), "more.pdf")).reason, "budget");
});

test("rejections dispatch zero requests to the loopback transport", async t => {
  const received = [];
  const server = createServer((incoming, response) => {
    received.push(incoming.url);
    if (incoming.url === "/course/file.pdf") {
      response.writeHead(302, { Location: cdn + "/files/a.pdf" }).end();
    } else {
      response.writeHead(200).end();
    }
  });
  server.listen(0, "127.0.0.1");
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, "listening");
  const loopback = "http://127.0.0.1:" + server.address().port;
  // Only test code maps the approved synthetic HTTPS destinations to one
  // disposable HTTP server. The real policy never admits loopback.
  async function send(permit) {
    if (!permit.ok || permit.signal.aborted) return null;
    const url = new URL(permit.url);
    assert.ok([origin, cdn].includes(url.origin));
    return fetch(loopback + url.pathname, { redirect: "manual", signal: permit.signal });
  }
  const { admission, grant, at } = fixture();
  for (const modified of [{ ...request, jobId: "different" }, { ...request, resourceId: "different" }]) {
    assert.equal(await send(await admission.initial(modified)), null);
  }
  grant.url = "https://unlisted.example/course/file.pdf";
  assert.equal(await send(await admission.initial(request)), null);
  grant.url = firstUrl;
  at(20);
  assert.equal(await send(await admission.initial(request)), null);
  assert.deepEqual(received, []);
  at(10);
  const first = await admission.initial(request);
  assert.equal(await send(await admission.redirect(first, "https://unlisted.example/files/a.pdf")), null);
  assert.deepEqual(received, []);
  const reply = await send(first);
  assert.equal(reply.status, 302);
  assert.deepEqual(received, ["/course/file.pdf"]);
  const second = await send(await admission.redirect(first, reply.headers.get("location")));
  assert.equal(second.status, 200);
  assert.deepEqual(received, ["/course/file.pdf", "/files/a.pdf"]);
});
