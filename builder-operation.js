(() => {
  "use strict";
  const documentToken = crypto.randomUUID();
  let uncertainOperation;
  const request = message => new Promise(resolve => {
    chrome.runtime.sendMessage({ ...message, documentToken }, response => {
      resolve(chrome.runtime.lastError ? { accepted: false, unavailable: true } : response);
    });
  });
  const claim = async () => (await request({ type: "PEGASO_CLAIM_EXPORT_JOB" }))?.job;
  const commit = async operationId => {
    const reply = await request({ type: "PEGASO_COMMIT_BUILD", operationId });
    if (!reply || reply.unavailable) uncertainOperation = operationId;
    return reply?.accepted === true;
  };
  const run = async (operationId, type, resources, build, signal) => {
    const { runBuilderDownloads } = await import("./authority/builder-downloads.mjs");
    const keys = new Map();
    for (const { url, cacheKey } of resources) {
      if (!cacheKey) continue;
      if (!keys.has(url)) keys.set(url, []);
      keys.get(url).push(cacheKey);
    }
    const invalidated = new Set();
    try {
      return await runBuilderDownloads({ operationId, type, urls: resources.map(resource => resource.url), request, signal,
        onUnavailable: url => { for (const key of keys.get(url) || []) invalidated.add(key); } }, build);
    } catch (error) {
      if (error?.name === "ParserCleanupError") uncertainOperation = operationId;
      throw error;
    } finally {
      if (invalidated.size) await request({
        type: "PEGASO_INVALIDATE_MATERIAL_CACHE", operationId, cacheKeys: [...invalidated],
      });
    }
  };
  const release = operationId => operationId === uncertainOperation
    ? Promise.resolve({ accepted: false })
    : request({ type: "PEGASO_RELEASE_OPERATION", operationId });
  const releaseForReuse = async operationId => {
    if (!operationId) return true;
    try {
      return (await release(operationId))?.accepted === true;
    } catch {
      return false;
    }
  };
  globalThis.PlumePilotBuilderOperation = Object.freeze({ request, claim, commit, run, release, releaseForReuse });
})();
