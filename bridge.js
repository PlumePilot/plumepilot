(() => {
  "use strict";
  const STUDYWING_DEBUG = false;
  const debugLog = (...values) => {
    if (STUDYWING_DEBUG) console.info(...values);
  };
  const BRIDGE_INSTANCE_KEY = Symbol.for("studywing.bridge.instance");

  if (globalThis[BRIDGE_INSTANCE_KEY]) {
    debugLog("[PlumePilot] Duplicate bridge instance ignored.");
    return;
  }

  Object.defineProperty(globalThis, BRIDGE_INSTANCE_KEY, {
    value: { loadedAt: Date.now() },
    configurable: false,
  });

  const MAX_TRACKED_EXPORT_OPERATIONS = 20;
  const PLATFORM_DOMAINS = Object.freeze({
    pegaso: "pegaso.multiversity.click",
    mercatorum: "mercatorum.multiversity.click",
    utsr: "utsr.multiversity.click",
  });
  const currentHostname = window.location.hostname.toLowerCase();
  const PLATFORM_ID = Object.entries(PLATFORM_DOMAINS).find(
    ([, domain]) => currentHostname === domain || currentHostname.endsWith(`.${domain}`),
  )?.[0] || null;
  if (!PLATFORM_ID) return;

  function courseStorageKey(courseCode, platformId = PLATFORM_ID) {
    const course = typeof courseCode === "string" && /^[A-Za-z0-9_-]{3,80}$/.test(courseCode)
      ? courseCode
      : null;
    return course && ["pegaso", "mercatorum", "utsr"].includes(platformId)
      ? `${platformId}:${course}`
      : null;
  }

  function currentPlatformCourseMap(source) {
    const stored = source && typeof source === "object" ? source : {};
    const scoped = {};
    if (PLATFORM_ID === "pegaso") {
      for (const [key, value] of Object.entries(stored)) {
        if (/^[A-Za-z0-9_-]{3,80}$/.test(key)) scoped[key] = value;
      }
    }
    const prefix = `${PLATFORM_ID}:`;
    for (const [key, value] of Object.entries(stored)) {
      if (key.startsWith(prefix)) scoped[key.slice(prefix.length)] = value;
    }
    return scoped;
  }
  let turboTestsStatus = { running: false, stopping: false, message: "" };
  let turboOperationId = null;
  let objectivesStatus = { running: false, stopping: false, message: "" };
  let objectivesOperationId = null;
  const commissionStates = globalThis.StudyWingCommissionState;
  let commissionCheckEnabled = false;
  let commissionIntervalMs = commissionStates.checkIntervalMs();
  let commissionIntervalRevision = 0;
  let chapterLimitStatus = null;
  let courseProgressStatus = null;
  let commissionCheckTimer = null;
  let currentCommissionLeaseId = null;
  let currentCommissionLeaseExpiresAt = 0;
  let commissionWaitingForAuth = true;
  let commissionAuthProbe = 0;
  let commissionGeneration = crypto.randomUUID?.();
  let academicGeneration = crypto.randomUUID?.();
  let commissionClaimInFlight = false;
  let notificationAudio = null;
  const soundApi = globalThis.PlumePilotSounds;

  async function playNotificationSound(soundValue, volumeValue) {
    const sound = soundApi.normalizeSound(soundValue);
    const volume = soundApi.normalizeVolume(volumeValue);
    try {
      if (!notificationAudio) notificationAudio = new Audio();
      notificationAudio.pause();
      notificationAudio.currentTime = 0;
      notificationAudio.src = chrome.runtime.getURL(soundApi.SOUNDS[sound].path);
      notificationAudio.volume = volume / 100;
      await notificationAudio.play();
      return { accepted: true, played: true };
    } catch (error) {
      console.warn("[PlumePilot] Riproduzione dell’avviso sonoro non riuscita:", error?.message || error);
      return { accepted: false, played: false, reason: "playback-failed" };
    }
  }

  const COMMISSION_AUTH_QUERY = "STUDYWING_COMMISSION_AUTH_QUERY";
  const COMMISSION_AUTH_STATUS = "STUDYWING_COMMISSION_AUTH_STATUS";
  const COMMISSION_RESPONSE = "STUDYWING_COMMISSION_EXAMS_RESPONSE";
  const COMMISSION_REQUEST = "STUDYWING_COMMISSION_EXAMS_REQUEST";
  const COMMISSION_CANCEL = "STUDYWING_COMMISSION_EXAMS_CANCEL";
  const COMMISSION_CLEAR_MEMORY = "STUDYWING_COMMISSION_EXAMS_CLEAR_MEMORY";
  const COMMISSION_RETRY_MS = 60 * 1000;
  const documentToken = location.protocol === "https:" ? crypto.randomUUID() : null;
  globalThis[BRIDGE_INSTANCE_KEY].operationDocument = documentToken;
  const operationMessage = (message, callback = () => { void chrome.runtime.lastError; }) =>
    chrome.runtime.sendMessage({ ...message, documentToken }, callback);
  function postAchievementNotice(result) {
    if (chrome.runtime.lastError || !result?.accepted || !result.achievement) return;
    const { achievement: { id, title }, awardedExp, newUnlockIds, levelUp, level } = result;
    window.postMessage({ type: "STUDYWING_ACHIEVEMENT_AWARDED", result: {
      accepted: true, achievement: { id, title }, awardedExp, newUnlockIds, levelUp, level,
    } }, "*");
  }
  const extensionVersion = chrome.runtime.getManifest().version;
  const requestedExportOperationIds = new Set();
  const terminalExportOperationIds = new Set();
  const exportHandoffs = new Set();

  function exportOperationId(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function rememberExportOperation(target, operationId) {
    target.add(operationId);

    if (target.size > MAX_TRACKED_EXPORT_OPERATIONS) {
      target.delete(target.values().next().value);
    }
  }

  function pageIsVisible() {
    return document.visibilityState !== "hidden";
  }

  function queryCommissionAuthorization() {
    if (!commissionCheckEnabled || !pageIsVisible()) return;
    // A same-document status check carries no credential and takes no lease.
    window.postMessage({ type: COMMISSION_AUTH_QUERY, probe: ++commissionAuthProbe }, location.origin);
  }

  function scheduleCommissionCheck(delayMs = 0) {
    clearTimeout(commissionCheckTimer);
    commissionCheckTimer = null;
    if (!commissionCheckEnabled || commissionWaitingForAuth || !pageIsVisible()) return;
    commissionCheckTimer = setTimeout(runCommissionCheck, Math.max(0, Number(delayMs) || 0));
  }

  function scheduleCommissionCheckFromCapture(capturedAt) {
    const captured = Number(capturedAt);
    const remaining = Number.isFinite(captured) && captured > 0
      ? captured + commissionIntervalMs - Date.now()
      : 0;
    scheduleCommissionCheck(Math.max(0, remaining) + 250);
  }

  function releaseCommissionLease() {
    const leaseId = currentCommissionLeaseId;
    currentCommissionLeaseId = null;
    if (leaseId) {
      operationMessage({
        type: "PEGASO_COMMISSION_CHECK_RELEASE",
        platformId: PLATFORM_ID,
        leaseId,
      }, () => void chrome.runtime.lastError);
    }
    scheduleCommissionCheck(COMMISSION_RETRY_MS);
  }

  function cancelCommissionCheck() {
    clearTimeout(commissionCheckTimer);
    commissionCheckTimer = null;
    window.postMessage({ type: COMMISSION_CANCEL }, "*");
    releaseCommissionLease();
    clearTimeout(commissionCheckTimer);
    commissionCheckTimer = null;
  }

  function requestLatestCommissionResponse(leaseId, expiresAt) {
    window.postMessage({ type: COMMISSION_REQUEST, requestId: leaseId, expiresAt }, "*");
  }

  function runCommissionCheck() {
    commissionCheckTimer = null;
    if (!commissionCheckEnabled || commissionWaitingForAuth || !pageIsVisible() || commissionClaimInFlight) return;
    if (currentCommissionLeaseId) {
      if (currentCommissionLeaseExpiresAt > Date.now()) {
        scheduleCommissionCheck(currentCommissionLeaseExpiresAt - Date.now() + 500);
        return;
      }
      window.postMessage({ type: COMMISSION_CANCEL }, "*");
      currentCommissionLeaseId = null;
    }
    const generation = commissionGeneration;
    const intervalAtClaim = commissionIntervalRevision;
    commissionClaimInFlight = true;
    operationMessage({ type: "PEGASO_COMMISSION_CHECK_CLAIM", platformId: PLATFORM_ID, commissionGeneration: generation }, (response) => {
      const failed = chrome.runtime.lastError;
      commissionClaimInFlight = false;
      if (generation !== commissionGeneration || !commissionCheckEnabled || !pageIsVisible()) {
        scheduleCommissionCheck();
        return;
      }
      if (failed) {
        scheduleCommissionCheck(COMMISSION_RETRY_MS);
        return;
      }
      if (response?.accepted && typeof response.leaseId === "string") {
        currentCommissionLeaseId = response.leaseId;
        currentCommissionLeaseExpiresAt = Number(response.expiresAt);
        requestLatestCommissionResponse(response.leaseId, Number(response.expiresAt));
        const leaseDelay = Math.max(1000, Number(response.expiresAt) - Date.now() + 500);
        scheduleCommissionCheck(leaseDelay);
        return;
      }
      if (intervalAtClaim !== commissionIntervalRevision) {
        scheduleCommissionCheck(0);
        return;
      }
      const nextCheckAt = Number(response?.nextCheckAt);
      const retryDelay = Number.isFinite(nextCheckAt)
        ? Math.max(1000, nextCheckAt - Date.now() + 250)
        : COMMISSION_RETRY_MS;
      scheduleCommissionCheck(retryDelay);
    });
  }

  function safeText(value, maxLength = 800) {
    return typeof value === "string" ? value.slice(0, maxLength) : null;
  }

  function platformScopedSoundEventId(value) {
    const eventId = safeText(value, 180);
    const match = eventId?.match(/^(course-threshold|chapter-limit):(.+)$/);
    return match ? `${match[1]}:${PLATFORM_ID}:${match[2]}` : eventId;
  }

  function invalidateCommissionObservation() {
    commissionAuthProbe++;
    commissionGeneration = crypto.randomUUID?.();
    cancelCommissionCheck();
    operationMessage({ type: "PEGASO_COMMISSION_OBSERVATION_REVOKE" });
  }

  function processCommissionPayload(payload) {
    const leaseId = currentCommissionLeaseId;
    if (!commissionCheckEnabled || !pageIsVisible() || !leaseId ||
        payload?.requestId !== leaseId || payload.platformId !== PLATFORM_ID) return;
    if (payload.error) {
      const needsAuthorization = payload.error === "AUTH_UNAVAILABLE";
      if (needsAuthorization) commissionWaitingForAuth = true;
      releaseCommissionLease();
      // Authorization may have arrived while the check was in flight.
      if (needsAuthorization) queryCommissionAuthorization();
      return;
    }
    if (!Array.isArray(payload.exams) || payload.exams.length > 200) return;
    // The background validates the projection again. Correlation is a freshness
    // check and conveys no provider authority for a page message.
    const exams = [];
    for (const exam of payload.exams) {
      if (!exam || typeof exam !== "object" || !Number.isSafeInteger(exam.exam_id)) return;
      const number = value => typeof value === "number" && Number.isFinite(value) ? value : null;
      exams.push({
        exam_id: exam.exam_id, course_code: safeText(exam.course_code, 80),
        title_exam: safeText(exam.title_exam, 300), title_module: safeText(exam.title_module, 300),
        date_exam: safeText(exam.date_exam, 80), vote: number(exam.vote), status: number(exam.status),
        commission: safeText(exam.commission, 300), reject_motivation: safeText(exam.reject_motivation),
        result: safeText(exam.result, 120),
      });
    }
    currentCommissionLeaseId = null;
    const generation = commissionGeneration;
    operationMessage({ type: "PEGASO_COMMISSION_PAYLOAD_STORE", platformId: PLATFORM_ID, leaseId, exams }, (result) => {
      const failed = chrome.runtime.lastError;
      if (generation !== commissionGeneration) return;
      if (failed || result?.accepted !== true) {
        scheduleCommissionCheck(COMMISSION_RETRY_MS);
        return;
      }
      scheduleCommissionCheckFromCapture(result.capturedAt);
      if (result.soundEventId) {
        chrome.runtime.sendMessage({ type: "STUDYWING_SOUND_EVENT", eventId: result.soundEventId },
          sound => postAchievementNotice(sound?.achievement));
      }
    });
  }
  function sendState(
    enabled,
    stopAtTests,
    autoCompleteTests,
    playbackErrorRecovery,
    autoplayChapterLimitEnabled,
    autoplayChapterLimits,
    autoplayChapterLimitSessions,
    courseProgressOverlayEnabled,
    autoplayStopAt70Enabled,
    autoplayStopAt70BypassedCourses,
    visualStyle,
    initialSync = false,
    autoplaySkipCompletedVideos = false,
    plumePilotLanguage = "it",
  ) {
    window.postMessage({
      type: "PEGASO_AUTONEXT_STATE",
      enabled,
      stopAtTests,
      autoCompleteTests,
      autoplaySkipCompletedVideos,
      playbackErrorRecovery,
      autoplayChapterLimitEnabled,
      autoplayChapterLimits,
      autoplayChapterLimitSessions,
      courseProgressOverlayEnabled,
      autoplayStopAt70Enabled,
      autoplayStopAt70BypassedCourses,
      visualStyle,
      initialSync,
      plumePilotLanguage,
      extensionVersion,
    }, "*");
  }
  function readAndSendState(initialSync = false) {
    chrome.storage.local.get(
      {
        enabled: true,
        stopAtTests: false,
        autoCompleteTests: false,
        autoplaySkipCompletedVideos: false,
        playbackErrorRecovery: "automatic",
        commissionCheckEnabled: false,
        commissionCheckInterval: commissionStates.DEFAULT_CHECK_INTERVAL,
        autoplayChapterLimitEnabled: false,
        autoplayChapterLimits: {},
        autoplayChapterLimitSessions: {},
        courseProgressOverlayEnabled: false,
        autoplayStopAt70Enabled: false,
        autoplayStopAt70BypassedCourses: {},
        visualStyle: "standard",
        plumePilotLanguage: "it",
      },
      (result) => {
        const autoEnabled = result.autoCompleteTests === true;
        const playbackErrorRecovery =
          result.playbackErrorRecovery === "manual" ? "manual" : "automatic";
        // Keep the user's stop-at-tests preference in storage, but make it
        // inactive at runtime while automatic test completion is enabled.
        const stopEnabled = result.stopAtTests !== false && !autoEnabled;
        sendState(
          result.enabled,
          stopEnabled,
          autoEnabled,
          playbackErrorRecovery,
          result.autoplayChapterLimitEnabled === true,
          currentPlatformCourseMap(result.autoplayChapterLimits),
          currentPlatformCourseMap(result.autoplayChapterLimitSessions),
          result.courseProgressOverlayEnabled === true,
          result.autoplayStopAt70Enabled === true,
          currentPlatformCourseMap(result.autoplayStopAt70BypassedCourses),
          result.visualStyle === "gaming" ? "gaming" : "standard",
          initialSync,
          result.autoplaySkipCompletedVideos === true,
          result.plumePilotLanguage === "en" ? "en" : "it",
        );
        window.postMessage({ type: "STUDYWING_PROGRESS_OBSERVATION_POLICY",
          enabled: result.enabled !== false || result.courseProgressOverlayEnabled === true }, "*");
        if (initialSync) {
          commissionCheckEnabled = result.commissionCheckEnabled === true;
          commissionIntervalMs = commissionStates.checkIntervalMs(result.commissionCheckInterval);
          if (commissionCheckEnabled) queryCommissionAuthorization();
        }
      },
    );
  }
  chrome.storage.local.remove("startFromFirstIncomplete");
  readAndSendState(true);
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (window !== window.top) return;
    if (message?.type === "PEGASO_OPERATION_DOCUMENT") {
      if (sender.id === chrome.runtime.id) sendResponse({ token: documentToken, url: location.href, commissionGeneration, academicGeneration });
      return;
    }
    if (["PEGASO_COLLECT_COURSE_MATERIALS", "PEGASO_COLLECT_COURSE_TESTS",
      "PEGASO_CANCEL_EXPORT_COLLECTION", "PEGASO_INVALIDATE_MATERIAL_CACHE"].includes(message?.type)) {
      const current = new URL(location.href);
      current.hash = "";
      if (sender.id !== chrome.runtime.id || message.documentToken !== documentToken ||
          message.documentUrl !== current.href || message.academicGeneration !== academicGeneration) {
        sendResponse({ accepted: false });
        return;
      }
    }
    if (message?.type === "STUDYWING_SOUND_PLAY") {
      playNotificationSound(message.sound, message.volume).then(sendResponse);
      return true;
    }
    if (message?.type === "PEGASO_CLEAR_COMMISSION_MEMORY" && sender.id === chrome.runtime.id && !sender.tab) {
      commissionGeneration = crypto.randomUUID?.();
      cancelCommissionCheck();
      window.postMessage({ type: COMMISSION_CLEAR_MEMORY }, "*");
      scheduleCommissionCheck(commissionIntervalMs);
      sendResponse({ accepted: true });
      return;
    }
    if (message?.type === "PEGASO_CHAPTER_LIMIT_STATUS_REQUEST") {
      window.postMessage({ type: "PEGASO_CHAPTER_LIMIT_STATUS_REQUEST" }, "*");
      sendResponse({ accepted: true, status: chapterLimitStatus });
      return;
    }
    if (message?.type === "PEGASO_COURSE_PROGRESS_STATUS_REQUEST") {
      window.postMessage({ type: "PEGASO_COURSE_PROGRESS_STATUS_REQUEST" }, "*");
      sendResponse({ accepted: true, status: courseProgressStatus });
      return;
    }
    if (message?.type === "PEGASO_COLLECT_COURSE_MATERIALS") {
      const operationId = exportOperationId(message.operationId);

      if (!operationId) {
        sendResponse({ accepted: false, reason: "Identificativo operazione mancante." });
        return;
      }

      if (requestedExportOperationIds.has(operationId)) {
        debugLog("[PlumePilot] Duplicate export request ignored by bridge:", operationId);
        sendResponse({ accepted: true, duplicate: true });
        return;
      }

      rememberExportOperation(requestedExportOperationIds, operationId);
      window.postMessage({ type: "PEGASO_COLLECT_COURSE_MATERIALS_REQUEST", format: message.format, operationId }, "*");
      sendResponse({ accepted: true, duplicate: false });
      return;
    }
    if (message?.type === "PEGASO_COLLECT_COURSE_TESTS") {
      const operationId = exportOperationId(message.operationId);
      if (!operationId) {
        sendResponse({ accepted: false, reason: "Identificativo operazione mancante." });
        return;
      }
      if (requestedExportOperationIds.has(operationId)) {
        sendResponse({ accepted: true, duplicate: true });
        return;
      }
      rememberExportOperation(requestedExportOperationIds, operationId);
      window.postMessage({ type: "PEGASO_COLLECT_COURSE_TESTS_REQUEST", operationId }, "*");
      sendResponse({ accepted: true, duplicate: false });
      return;
    }
    if (message?.type === "PEGASO_CANCEL_EXPORT_COLLECTION") {
      const operationId = exportOperationId(message.operationId);
      if (!requestedExportOperationIds.has(operationId) || terminalExportOperationIds.has(operationId)) {
        sendResponse({ accepted: false, reason: "Operazione di raccolta non disponibile." });
        return;
      }
      window.postMessage({ type: "PEGASO_CANCEL_EXPORT_COLLECTION", operationId }, "*");
      sendResponse({ accepted: true });
      return;
    }
    if (message?.type === "PEGASO_INVALIDATE_MATERIAL_CACHE") {
      window.postMessage(
        {
          type: "PEGASO_INVALIDATE_MATERIAL_CACHE",
          cacheKeys: Array.isArray(message.cacheKeys) ? message.cacheKeys : [],
        },
        "*",
      );
      sendResponse({ accepted: true });
      return;
    }
    if (message?.type === "PEGASO_FIND_FIRST_INCOMPLETE_COMMAND") {
      if (!/\/videolezioni\/[^/?#]+/i.test(window.location.pathname)) {
        sendResponse({
          accepted: false,
          reason: "Apri prima la pagina delle lezioni di un corso.",
        });
        return;
      }
      window.postMessage(
        { type: "PEGASO_FIND_FIRST_INCOMPLETE_REQUEST", source: "toolbar-popup" },
        "*",
      );
      sendResponse({ accepted: true });
      return;
    }
    if (message?.type === "PEGASO_TURBO_TESTS_STATUS_REQUEST") { sendResponse({ accepted: true, status: turboTestsStatus }); return; }
    if (message?.type === "PEGASO_TURBO_TESTS_COMMAND") {
      turboOperationId = message.operationId || turboOperationId;
      window.postMessage({ type: "PEGASO_TURBO_TESTS_COMMAND", action: message.action === "stop" ? "stop" : "start", operationId: turboOperationId }, "*");
      sendResponse({ accepted: true });
      return;
    }
    if (message?.type === "PEGASO_OBJECTIVES_STATUS_REQUEST") {
      sendResponse({ accepted: true, status: objectivesStatus });
      return;
    }
    if (message?.type === "PEGASO_OBJECTIVES_COMMAND") {
      objectivesOperationId = message.operationId || objectivesOperationId;
      window.postMessage({
        type: "PEGASO_OBJECTIVES_COMMAND",
        action: message.action === "stop" ? "stop" : "start",
        operationId: objectivesOperationId,
      }, "*");
      sendResponse({ accepted: true });
    }
  });
  operationMessage({ type: "PEGASO_SOURCE_PAGE_READY" });

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data) return;
    if (event.data.type === "STUDYWING_SOUND_EVENT") {
      chrome.runtime.sendMessage(
        { type: "STUDYWING_SOUND_EVENT", eventId: platformScopedSoundEventId(event.data.eventId) },
        (result) => postAchievementNotice(result?.achievement),
      );
      return;
    }
    if (event.data.type === COMMISSION_AUTH_STATUS &&
        event.data.probe === commissionAuthProbe && commissionCheckEnabled && pageIsVisible()) {
      commissionWaitingForAuth = event.data.available !== true;
      if (!commissionWaitingForAuth) scheduleCommissionCheck(0);
      return;
    }
    if (event.data.type === "STUDYWING_COMMISSION_AUTH_AVAILABLE") {
      if (commissionWaitingForAuth) {
        // Ignore a pending status snapshot taken before the readiness event.
        commissionAuthProbe++;
        commissionWaitingForAuth = false;
        scheduleCommissionCheck(0);
      }
      return;
    }
    if (event.data.type === "STUDYWING_AUTH_CREDENTIAL_IDLE") {
      commissionWaitingForAuth = true;
      invalidateCommissionObservation();
      return;
    }
    if (event.data.type === "STUDYWING_AUTH_CONTEXT_RETIRED" ||
        event.data.type === "STUDYWING_ACADEMIC_VISIT_CHANGED") {
      if (event.data.type === "STUDYWING_AUTH_CONTEXT_RETIRED") commissionWaitingForAuth = true;
      academicGeneration = crypto.randomUUID?.();
      courseProgressStatus = null;
      invalidateCommissionObservation();
      operationMessage({ type: "PEGASO_SOURCE_PAGE_READY" });
      chrome.runtime.sendMessage({ type: "PEGASO_COURSE_PROGRESS_STATUS", status: null }, () => void chrome.runtime.lastError);
      if (event.data.type === "STUDYWING_ACADEMIC_VISIT_CHANGED") queryCommissionAuthorization();
      return;
    }
    if (event.data.type === "PEGASO_AUTONEXT_STATE_REQUEST") {
      readAndSendState(true);
      return;
    }
    if (event.data.type === "PEGASO_CHAPTER_LIMIT_STATUS") {
      chapterLimitStatus = event.data.status
        ? { ...event.data.status, platformId: PLATFORM_ID }
        : null;
      const courseCode = String(chapterLimitStatus?.courseCode || "");
      const storageKey = courseStorageKey(courseCode);
      if (!storageKey) return;
      chrome.storage.local.get({ autoplayChapterLimitStatuses: {} }, (result) => {
        chrome.storage.local.set({
          autoplayChapterLimitStatuses: {
            ...(result.autoplayChapterLimitStatuses || {}),
            [storageKey]: chapterLimitStatus,
          },
        });
      });
      return;
    }
    if (event.data.type === "PEGASO_COURSE_PROGRESS_STATUS") {
      const source = event.data.status || null;
      const courseCode = typeof source?.courseCode === "string"
        ? source.courseCode.slice(0, 80)
        : "";
      const percent = source?.percent;
      const currentCourse = location.pathname.match(/\/videolezioni\/([A-Za-z0-9_-]{3,80})(?:\/|$)/i)?.[1];
      courseProgressStatus = courseCode && courseCode === currentCourse ? {
        platformId: PLATFORM_ID,
        courseCode,
        available: source.available === true && Number.isFinite(percent),
        percent: Number.isFinite(percent) ? Math.max(0, Math.min(100, Math.floor(percent))) : null,
        chapterCount: Math.max(0, Math.min(1000, Math.floor(Number(source.chapterCount) || 0))),
        knownChapters: Math.max(0, Math.min(1000, Math.floor(Number(source.knownChapters) || 0))),
        exact: source.exact === true,
        updatedByStudyWing: source.updatedByStudyWing === true,
        message: safeText(source.message, 160) || "",
      } : null;
      chrome.runtime.sendMessage({
        type: "PEGASO_COURSE_PROGRESS_STATUS",
        status: courseProgressStatus,
      }, () => void chrome.runtime.lastError);
      return;
    }
    if (event.data.type === "PEGASO_CHAPTER_LIMIT_SESSION_UPDATE") {
      const courseCode = String(event.data.courseCode || "");
      const storageKey = courseStorageKey(courseCode);
      if (!storageKey) return;
      chrome.storage.local.get({ autoplayChapterLimitSessions: {} }, (result) => {
        chrome.storage.local.set({
          autoplayChapterLimitSessions: {
            ...(result.autoplayChapterLimitSessions || {}),
            [storageKey]: event.data.session || null,
          },
        });
      });
      return;
    }
    if (["PEGASO_COURSE_MATERIALS_COLLECTED", "PEGASO_COURSE_TESTS_COLLECTED"].includes(event.data.type)) {
      const operationId = exportOperationId(event.data.operationId);
      if (!requestedExportOperationIds.has(operationId) ||
          terminalExportOperationIds.has(operationId) || exportHandoffs.has(operationId)) return;
      const format = event.data.type === "PEGASO_COURSE_TESTS_COLLECTED" ? "tests" : event.data.format;
      rememberExportOperation(exportHandoffs, operationId);
      operationMessage({ type: "PEGASO_OPEN_EXPORT_BUILDER", format, operationId, payload: event.data.payload }, response => {
        const failed = chrome.runtime.lastError;
        const outcome = !failed && response?.outcome;
        if ((!failed && response?.accepted) ||
            ["invalid-collection", "collection-limit", "builder-unavailable", "collection-cancelled"].includes(outcome)) {
          exportHandoffs.delete(operationId);
          rememberExportOperation(terminalExportOperationIds, operationId);
          if (!failed && response?.accepted) return;
        }
        // Keep an unacknowledged handoff fenced. Cancellation may still reach
        // the collector, but a page failure cannot erase an uncertain handoff.
        window.postMessage({ type: "PEGASO_EXPORT_HANDOFF_STATUS", operationId,
          outcome: outcome || "handoff-unverified" }, "*");
      });
      return;
    }
    if (event.data.type === "PEGASO_EXPORT_COLLECTION_STATUS") {
      const operationId = exportOperationId(event.data.operationId);
      if (!requestedExportOperationIds.has(operationId) || terminalExportOperationIds.has(operationId)) return;
      operationMessage({ type: "PEGASO_UPDATE_OPERATION", operationId, patch: { message: event.data.message } });
      return;
    }
    if (event.data.type === "STUDYWING_ACHIEVEMENT_CLAIM_REQUEST") {
      chrome.runtime.sendMessage({ type: "STUDYWING_ACHIEVEMENT_CLAIM", achievementId: event.data.achievementId }, postAchievementNotice);
      return;
    }
    if (event.data.type === "STUDYWING_CHAPTER_VIDEOS_CLAIM_REQUEST") {
      chrome.runtime.sendMessage({
        type: "STUDYWING_CHAPTER_VIDEOS_CLAIM",
        platformId: PLATFORM_ID,
        chapterKey: event.data.chapterKey,
        videos: event.data.videos,
      }, postAchievementNotice);
      return;
    }
    if (event.data.type === "STUDYWING_LESSON_COMPLETION_CANDIDATE_REQUEST") {
      chrome.runtime.sendMessage({
        type: "STUDYWING_LESSON_COMPLETION_CLAIM",
        platformId: PLATFORM_ID,
        lessonKey: event.data.lessonKey,
        chapters: event.data.chapters,
        candidate: event.data.candidate === true,
      }, postAchievementNotice);
      return;
    }
    if (event.data.type === "STUDYWING_PENDING_LESSONS_REQUEST") {
      chrome.runtime.sendMessage({
        type: "STUDYWING_PENDING_LESSONS_GET",
        platformId: PLATFORM_ID,
        courseCode: event.data.courseCode,
      }, (result) => {
        if (chrome.runtime.lastError || result?.accepted !== true) return;
        window.postMessage({
          type: "STUDYWING_PENDING_LESSONS_STATUS",
          courseCode: event.data.courseCode,
          candidates: result.candidates || [],
        }, "*");
      });
      return;
    }
    if (event.data.type === "PEGASO_EXPORT_COLLECTION_FAILED") {
      const operationId = exportOperationId(event.data.operationId);

      if (!requestedExportOperationIds.has(operationId) || terminalExportOperationIds.has(operationId) || exportHandoffs.has(operationId)) {
        if (operationId) debugLog("[PlumePilot] Duplicate export failure ignored by bridge:", operationId);
        return;
      }

      rememberExportOperation(terminalExportOperationIds, operationId);
      operationMessage({ type: "PEGASO_RELEASE_OPERATION", operationId });
      return;
    }
    if (event.data.type === "PEGASO_TURBO_TESTS_STATUS") {
      turboTestsStatus = { running: event.data.status?.running === true, stopping: event.data.status?.stopping === true, outcome: event.data.status?.outcome || null, message: event.data.status?.message || "" };
      turboOperationId = event.data.operationId || turboOperationId;
      operationMessage({
        type: turboTestsStatus.running ? "PEGASO_UPDATE_OPERATION" : "PEGASO_RELEASE_OPERATION",
        operationId: turboOperationId,
        patch: { phase: turboTestsStatus.stopping ? "stopping" : "running", message: turboTestsStatus.message },
      });
      if (!turboTestsStatus.running && turboTestsStatus.outcome === "success") {
        chrome.runtime.sendMessage({ type: "STUDYWING_ACHIEVEMENT_CLAIM", achievementId: "complete-tests" }, postAchievementNotice);
      }
      if (!turboTestsStatus.running) turboOperationId = null;
      return;
    }
    if (event.data.type === "PEGASO_OBJECTIVES_STATUS") {
      objectivesStatus = {
        running: event.data.status?.running === true,
        stopping: event.data.status?.stopping === true,
        outcome: event.data.status?.outcome || null,
        message: event.data.status?.message || "",
      };
      objectivesOperationId = event.data.operationId || objectivesOperationId;
      operationMessage({
        type: objectivesStatus.running ? "PEGASO_UPDATE_OPERATION" : "PEGASO_RELEASE_OPERATION",
        operationId: objectivesOperationId,
        patch: {
          phase: objectivesStatus.stopping ? "stopping" : "running",
          message: objectivesStatus.message,
        },
      });
      if (!objectivesStatus.running && objectivesStatus.outcome === "success") {
        chrome.runtime.sendMessage({ type: "STUDYWING_ACHIEVEMENT_CLAIM", achievementId: "complete-objectives" }, postAchievementNotice);
      }
      if (!objectivesStatus.running) objectivesOperationId = null;
      return;
    }
    if (event.data.type === COMMISSION_RESPONSE) processCommissionPayload(event.data.payload);
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (
      changes.enabled ||
      changes.stopAtTests ||
      changes.autoCompleteTests ||
      changes.autoplaySkipCompletedVideos ||
      changes.autoplayChapterLimitEnabled ||
      changes.autoplayChapterLimits ||
      changes.autoplayChapterLimitSessions ||
      changes.playbackErrorRecovery ||
      changes.courseProgressOverlayEnabled ||
      changes.autoplayStopAt70Enabled ||
      changes.autoplayStopAt70BypassedCourses ||
      changes.visualStyle ||
      changes.plumePilotLanguage
    ) {
      readAndSendState(false);
    }
    if (changes.commissionCheckEnabled) {
      commissionCheckEnabled = changes.commissionCheckEnabled.newValue === true;
      if (commissionCheckEnabled) queryCommissionAuthorization();
      else invalidateCommissionObservation();
    }
    if (changes.commissionCheckInterval) {
      const previousInterval = commissionIntervalMs;
      commissionIntervalMs = commissionStates.checkIntervalMs(changes.commissionCheckInterval.newValue);
      // The background recalculates from the last committed result for this
      // partition/platform. Leave an existing lease or claim undisturbed.
      if (previousInterval !== commissionIntervalMs) {
        commissionIntervalRevision++;
        if (!currentCommissionLeaseId && !commissionClaimInFlight) scheduleCommissionCheck(0);
      }
    }
    if (changes.commissionEnabledAt) queryCommissionAuthorization();
  });
  document.addEventListener("visibilitychange", () => {
    if (pageIsVisible()) queryCommissionAuthorization();
    else invalidateCommissionObservation();
  });
  window.addEventListener("pagehide", invalidateCommissionObservation);
  window.addEventListener("focus", queryCommissionAuthorization);
  window.addEventListener("pageshow", queryCommissionAuthorization);
})();
