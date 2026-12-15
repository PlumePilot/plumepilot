(() => {
  "use strict";
  const t = globalThis.PlumePilotLanguage?.translate || ((parts, ...values) => String.raw({ raw: parts }, ...values));
  const localized = globalThis.PlumePilotLanguage?.text || ((text) => text);

  const STUDYWING_DEBUG = false;
  const debugLog = (...values) => {
    if (STUDYWING_DEBUG) console.info("[PlumePilot]", ...values);
  };
  const CONTENT_INSTANCE_KEY = Symbol.for("studywing.main-content.instance");

  if (window[CONTENT_INSTANCE_KEY]) {
    debugLog("Duplicate main-world content instance ignored.");
    return;
  }

  Object.defineProperty(window, CONTENT_INSTANCE_KEY, {
    value: { loadedAt: Date.now() },
    configurable: false,
  });

  const CHAPTER_SETTLE_DELAY_MS = 4000;
  const DELAY_MS = 1200;
  const RESUME_DELAY_MS = 2500;
  const LESSON_CLOSE_DELAY_MS = 1500;
  const OBJECTIVES_SETTLE_DELAY_MS = 5000;
  const CHAPTER_RECOVERY_KEY = "pegasoAutoNextChapterRecovery";
  const MAX_CHAPTER_RELOADS = 1;
  const SESSION_CONFLICT_RECOVERY_KEY =
    "pegasoAutoNextSessionConflictRecovery";
  const SESSION_CONFLICT_TITLE = "Riproduzione del video non consentita";
  const SESSION_CONFLICT_MESSAGE = "una sola lezione alla volta";
  const SESSION_CONFLICT_RECOVERY_MAX_AGE_MS = 120000;
  const SESSION_CONFLICT_HEALTH_DELAY_MS = 12000;
  const SESSION_CONFLICT_CLICK_DELAY_MS = 750;
  const WATCH_VALIDATION_RECOVERY_KEY =
    "pegasoAutoNextWatchValidationRecovery";
  const WATCH_VALIDATION_MESSAGE_PARTS = [
    "visualizzare l'intero video",
    "velocità normale (x1)",
    "senza saltare alcuna parte",
  ];
  const WATCH_VALIDATION_RECOVERY_MAX_AGE_MS = 6 * 60 * 60 * 1000;
  const WATCH_VALIDATION_CLICK_DELAY_MS = 750;
  const RECOVERY_READY_DELAY_MS = 3000;
  const RECOVERY_STABLE_MS = 1500;
  const CHROMIUM_RECOVERY_PREOPEN_DELAY_MS = 4000;
  const CHROMIUM_RECOVERY_REOPEN_DELAY_MS = 2500;
  const WAIT_MS = 10000;
  const SMART_RESUME_READY_TIMEOUT_MS = 30000;
  const TEST_GROUPS_STABLE_MS = 600;
  const TEST_COMPLETION_SETTLE_MS = 750;
  const ANSWER_SELECTION_TIMEOUT_MS = 2000;
  const ANSWER_SELECTION_ATTEMPTS = 3;
  const EPUB_SECTION_ATTEMPTS = 3;
  const EPUB_CHAPTER_ATTEMPTS = 3;
  const EPUB_LINK_TIMEOUT_MS = 15000;
  const EPUB_RETRY_DELAY_MS = 2000;
  const EPUB_CHAPTER_PACING_MS = 1000;
  const MATERIAL_CONTENT_SETTLE_MS = 2500;
  const MATERIAL_LINK_ABSENT = Symbol("material-link-absent");
  const API_MATERIAL_PACING_MS = 150;
  const TURBO_API_PACING_MS = 350;
  const COURSE_INDEX_RETRY_DELAYS_MS = [350, 750];
  const API_LESSON_RETRY_DELAYS_MS = [750, 1500];
  const API_LESSON_CACHE_FRESH_MS = 5 * 60 * 1000;
  const TURBO_API_RESPONSE_TIMEOUT_MS = 17000;
  const TURBO_API_REQUEST = "STUDYWING_TURBO_API_REQUEST";
  const TURBO_API_RESPONSE = "STUDYWING_TURBO_API_RESPONSE";
  const TURBO_API_CANCEL = "STUDYWING_TURBO_API_CANCEL";
  const PAGE_LESSON_SNAPSHOT = "STUDYWING_PAGE_LESSON_SNAPSHOT";

  const VIDEO_END_TOLERANCE_SECONDS = 0.75;
  const MAX_HANDLED_EXPORT_OPERATIONS = 20;
  const IS_MERCATORUM = /(?:^|\.)mercatorum\.multiversity\.click$/i.test(
    window.location.hostname,
  );
  const MERCATORUM_STATIC_SECTION = "Lezioni";
  const IS_CHROMIUM = /(?:Chrome|Chromium|Edg)\//.test(
    navigator.userAgent,
  );
  let timer = null;
  let lastVideo = null;
  let playbackContext = null;
  let objectivesSelectionEpoch = 0;
  let busy = false;
  let enabled = true;
  let stopAtTests = false;
  let autoCompleteTests = false;
  let autoplaySkipCompletedVideos = false;
  let chapterLimitEnabled = false;
  let chapterLimit = 1;
  let chapterLimitMaximum = 1;
  let chapterLimitSession = null;
  let chapterLimitRefreshAttempts = 0;
  let chapterLimitRefreshTimer = null;
  let courseProgressState = null;
  let courseProgressInitTimer = null;
  let courseProgressOverlayEnabled = false;
  let autoplayStopAt70Enabled = false;
  let autoplayStopAt70Bypassed = false;
  let visualStyle = "standard";
  let autoRecoverPlaybackErrors = true;
  let settingsInitialized = false;
  let collectingCourseMaterials = false;
  let exportCancelRequested = false;
  let activeExportOperationId = null;
  let turboTestsRunning = false;
  let turboTestsCancelRequested = false;
  let turboOperationId = null;
  let objectivesRunning = false;
  let objectivesCancelRequested = false;
  let objectivesOperationId = null;
  let turboApiRequestSequence = 0;
  let playbackCourseOutline = null;
  let playbackOutlineCourseCode = null;
  let playbackCourseIndex = null;
  let playbackCourseIndexCode = null;
  let lastExportNotification = null;
  let smartResumeGeneration = 0;
  let smartResumeRunning = false;
  let stoppedAtTestContext = null;
  let startupLogged = false;
  let sessionConflictScanTimer = null;
  let sessionConflictRecoveryPending = false;
  let sessionConflictBlockedLogged = false;
  let sessionConflictManualLogged = false;
  let watchValidationRecoveryPending = false;
  let watchValidationBlockedLogged = false;
  let watchValidationManualLogged = false;
  let achievementNotificationTimer = null;
  const pendingAchievementNotifications = [];
  const pendingTurboApiRequests = new Map();
  const pendingAcademicReads = new Map();
  let academicCacheGeneration = 0;
  const lessonApiCache = new Map();
  const courseProgressChapters = new Map();
  const pendingLessonVerificationAttempts = new Map();
  const materialLinkCache = new Map();
  let materialLinkRevision = 0;
  const materialOutlineCache = new Map();
  const testSourceCache = new Map();
  const handledExportOperationIds = new Set();

  const log = debugLog;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let pageHiddenEpoch = 0;

  function documentIsHidden() {
    return document.visibilityState === "hidden";
  }

  async function waitForDocumentVisibleAfterTimeout(
    hiddenDuringWait,
    operationId = null,
  ) {
    if (!hiddenDuringWait && !documentIsHidden()) return false;

    log(
      "DOM wait expired while the page was hidden. Deferring recovery until the page is visible.",
    );

    while (documentIsHidden()) {
      if (operationId) ensureExportNotCancelled(operationId);
      await sleep(250);
    }

    if (operationId) ensureExportNotCancelled(operationId);
    log("Page is visible again. Revalidating the DOM before recovery.");
    return true;
  }

  document.addEventListener("visibilitychange", () => {
    if (documentIsHidden()) pageHiddenEpoch += 1;
    log("Page visibility changed:", document.visibilityState);
  });

  function achievementUnlockSuffix(results) {
    const rewardIds = new Set(results.flatMap((result) =>
      Array.isArray(result.newUnlockIds) ? result.newUnlockIds : [],
    ));
    const latest = results[results.length - 1] || {};
    return `${rewardIds.size ? ` ${rewardIds.size === 1 ? t`Nuova ricompensa disponibile!` : t`${rewardIds.size} nuove ricompense disponibili!`}` : ""}${latest.levelUp ? t` Livello ${latest.level} raggiunto!` : ""}`;
  }

  function showAchievementNotifications(results) {
    if (!results.length || visualStyle !== "gaming") return;
    const unlock = achievementUnlockSuffix(results);
    const message = results.length === 1
      ? (results[0].achievement.id === "chapter-video-completion"
          ? t`Video del capitolo completati: +${results[0].awardedExp} EXP.${unlock}`
          : t`Traguardo completato: ${localized(results[0].achievement.title)} · +${results[0].awardedExp} EXP.${unlock}`)
      : t`Ricompense ottenute: ${results.map((result) =>
          result.achievement.id === "chapter-video-completion"
            ? t`video del capitolo +${result.awardedExp} EXP`
            : `${localized(result.achievement.title)} +${result.awardedExp} EXP`,
        ).join(" · ")}.${unlock}`;
    window.StudyWingNotifications?.show({
      message,
      type: "success",
      key: `achievement:${results.map((result) => result.achievement.id).join("+")}`,
      terminal: true,
    });
  }

  function queueAchievementNotification(result) {
    if (visualStyle !== "gaming") return;
    const progress = courseProgressVisiblePercent();
    const shouldWaitForExpAnimation =
      visualStyle === "gaming" &&
      courseProgressOverlayEnabled &&
      progress !== null &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!shouldWaitForExpAnimation) {
      showAchievementNotifications([result]);
      return;
    }
    pendingAchievementNotifications.push(result);
    if (achievementNotificationTimer) return;
    achievementNotificationTimer = setTimeout(() => {
      achievementNotificationTimer = null;
      showAchievementNotifications(pendingAchievementNotifications.splice(0));
    }, 1450);
  }

  function courseBatchRunning() {
    return turboTestsRunning || objectivesRunning;
  }

  function rememberHandledExportOperation(operationId) {
    handledExportOperationIds.add(operationId);

    if (handledExportOperationIds.size > MAX_HANDLED_EXPORT_OPERATIONS) {
      handledExportOperationIds.delete(
        handledExportOperationIds.values().next().value,
      );
    }
  }

  function logStartup(extensionVersion) {
    if (startupLogged || typeof extensionVersion !== "string" || !extensionVersion) return;
    startupLogged = true;
    log(
      `PlumePilot ${extensionVersion} started. Sections:`,
      sections().length,
      "Rendered chapters:",
      chapters().length,
      "Lessons:",
      lessons().length,
    );
  }

  // Receives the enabled/paused state from bridge.js, which runs in the
  // extension's isolated world and therefore has access to chrome.storage.
  window.addEventListener("message", (event) => {
    if (event.source !== window) {
      return;
    }

    if (!event.data) {
      return;
    }

    if (["STUDYWING_AUTH_CONTEXT_RETIRED", "STUDYWING_ACADEMIC_VISIT_CHANGED", "STUDYWING_AUTH_CREDENTIAL_IDLE"].includes(event.data.type) && window === window.top) {
      if (event.data.type !== "STUDYWING_AUTH_CREDENTIAL_IDLE") retireAcademicCache();
      else cancelPendingAcademicReads();
      return;
    }

    if (event.data.type === TURBO_API_RESPONSE) {
      const pending = pendingTurboApiRequests.get(event.data.requestId);
      if (!pending) return;
      pendingTurboApiRequests.delete(event.data.requestId);
      clearTimeout(pending.timeout);
      if (pending.courseCode !== courseCodeFromUrl()) {
        pending.resolve({ ok: false, error: "REQUEST_ABORTED" });
        return;
      }
      pending.resolve({
        ok: event.data.ok === true,
        data: event.data.data || null,
        error: event.data.error || null,
      });
      return;
    }

    if (event.data.type === PAGE_LESSON_SNAPSHOT) {
      if (window !== window.top || (!enabled && !courseProgressOverlayEnabled)) return;
      const courseCode = courseCodeFromUrl();
      const { displayOrder, lpId, paragraphId, items } = event.data;
      if (!courseCode || event.data.courseCode !== courseCode ||
          ![displayOrder, lpId, paragraphId].every(value => Number.isSafeInteger(value) && value > 0) ||
          displayOrder > 1000 || !Array.isArray(items) || items.length > 200 ||
          items.some(item => !item || !["intro", "video", "test"].includes(item.contentType) ||
            !Number.isFinite(item.percentage) || item.percentage < 0 || item.percentage > 100 ||
            ![item.lp_item_id, item.lp_id, item.paragNumber].every(value => value === null || Number.isSafeInteger(value)))) return;
      // Presentation only. Passive observations do not populate caches used to
      // complete activities or award persisted chapter achievements.
      rememberCourseProgressSnapshot(courseCode, displayOrder,
        items.map(({ contentType, lp_item_id, lp_id, percentage, paragNumber }) =>
          ({ contentType, lp_item_id, lp_id, percentage, paragNumber })),
        true, { lpId, paragraphId }, true);
      return;
    }

    if (event.data.type === "PEGASO_COLLECT_COURSE_MATERIALS_REQUEST") {
      const operationId =
        typeof event.data.operationId === "string"
          ? event.data.operationId.trim()
          : "";
      const format = ["materials", "epub"].includes(event.data.format)
        ? event.data.format
        : "pdf";

      if (!operationId) {
        log("Ignored export collection request without an operation ID.");
        return;
      }

      if (handledExportOperationIds.has(operationId)) {
        log("Ignored duplicate export collection request:", operationId);
        return;
      }

      rememberHandledExportOperation(operationId);
      log("Export collection request accepted.", { operationId, format });
      void collectCourseMaterials(format, operationId).finally(() => {
        log("Export collection request finished.", { operationId, format });
      });
      return;
    }

    if (event.data.type === "PEGASO_COLLECT_COURSE_TESTS_REQUEST") {
      const operationId =
        typeof event.data.operationId === "string"
          ? event.data.operationId.trim()
          : "";
      if (!operationId || handledExportOperationIds.has(operationId)) return;
      rememberHandledExportOperation(operationId);
      void collectCourseTests(operationId);
      return;
    }

    if (event.data.type === "PEGASO_EXPORT_HANDOFF_STATUS") {
      const key = `export:${event.data.operationId}`;
      if (key !== lastExportNotification?.key) return;
      const message = {
        "invalid-collection": t`La raccolta contiene dati non validi. Avvia una nuova raccolta.`,
        "collection-limit": t`La raccolta supera i limiti di dimensione o di contenuto. Nessun file è stato creato.`,
        "builder-unavailable": t`Impossibile aprire lo strumento di esportazione. Avvia una nuova raccolta.`,
        "collection-cancelled": t`Raccolta annullata. Nessun file è stato creato.`,
        "handoff-unverified": t`Impossibile verificare l’apertura dello strumento di esportazione.`,
      }[event.data.outcome];
      if (typeof message !== "string") return;
      const isError = event.data.outcome !== "collection-cancelled";
      lastExportNotification = { key, message, isError };
      exportCollectionToast()?.show({ message, key, type: isError ? "error" : "info", terminal: true, durationMs: 15000 });
      return;
    }

    if (event.data.type === "PEGASO_CANCEL_EXPORT_COLLECTION") {
      const operationId =
        typeof event.data.operationId === "string"
          ? event.data.operationId.trim()
          : "";
      if (
        collectingCourseMaterials &&
        operationId &&
        operationId === activeExportOperationId
      ) {
        exportCancelRequested = true;
        window.postMessage({ type: TURBO_API_CANCEL }, "*");
        setExportCollectionStatus(
          t`Interruzione della raccolta in corso…`,
          false,
          operationId,
        );
      }
      return;
    }

    if (event.data.type === "PEGASO_INVALIDATE_MATERIAL_CACHE") {
      const invalidated = invalidateMaterialLinks(courseCodeFromUrl(), event.data.cacheKeys);

      if (invalidated) {
        log(
          `Invalidated ${invalidated} material cache entr${invalidated === 1 ? "y" : "ies"} after a builder download failure.`,
        );
      }
      return;
    }

    if (event.data.type === "PEGASO_TURBO_TESTS_COMMAND") {
      if (event.data.action === "stop") {
        if (turboTestsRunning) {
          turboTestsCancelRequested = true;
          window.postMessage({ type: TURBO_API_CANCEL }, "*");
          setTurboTestStatus({
            running: true,
            stopping: true,
            message: "Interruzione dopo l’operazione corrente…",
          });
        }
      } else if (event.data.action === "start") {
        turboOperationId = event.data.operationId || null;
        runTurboTests();
      }
      return;
    }

    if (event.data.type === "PEGASO_OBJECTIVES_COMMAND") {
      if (event.data.action === "stop") {
        if (objectivesRunning) {
          objectivesCancelRequested = true;
          window.postMessage({ type: TURBO_API_CANCEL }, "*");
          setObjectivesStatus({
            running: true,
            stopping: true,
            message: "Interruzione dopo l’operazione corrente…",
          });
        }
      } else if (event.data.action === "start") {
        objectivesOperationId = event.data.operationId || null;
        runObjectivesBatch();
      }
      return;
    }

    if (event.data.type === "PEGASO_FIND_FIRST_INCOMPLETE_REQUEST") {
      void startFirstIncompleteDiscovery(
        event.data.source === "floating-menu"
          ? "floating menu button"
          : "toolbar popup button",
      );
      return;
    }

    if (event.data.type === "PEGASO_CHAPTER_LIMIT_STATUS_REQUEST") {
      void refreshChapterLimitStatus();
      return;
    }

    if (event.data.type === "PEGASO_COURSE_PROGRESS_STATUS_REQUEST") {
      scheduleCourseProgressInitialization(0);
      publishCourseProgressStatus();
      return;
    }

    if (event.data.type === "STUDYWING_PENDING_LESSONS_STATUS") {
      if (String(event.data.courseCode || "") !== courseCodeFromUrl()) return;
      void verifyPendingLessonCompletions(event.data.candidates || []);
      return;
    }

    if (event.data.type === "STUDYWING_ACHIEVEMENT_AWARDED") {
      const result = event.data.result;
      if (!result?.accepted || !result.achievement) return;
      queueAchievementNotification(result);
      return;
    }

    if (event.data.type !== "PEGASO_AUTONEXT_STATE") {
      return;
    }

    logStartup(event.data.extensionVersion);

    const wasEnabled = enabled;
    const wasStoppingAtTests = stopAtTests;
    const wasAutoCompletingTests = autoCompleteTests;
    const wasAutoRecoveringPlaybackErrors = autoRecoverPlaybackErrors;
    const initialSync = event.data.initialSync === true;

    enabled = event.data.enabled !== false;
    autoCompleteTests = event.data.autoCompleteTests === true;
    autoplaySkipCompletedVideos = event.data.autoplaySkipCompletedVideos === true;
    chapterLimitEnabled = event.data.autoplayChapterLimitEnabled === true;
    courseProgressOverlayEnabled = event.data.courseProgressOverlayEnabled === true;
    autoplayStopAt70Enabled = event.data.autoplayStopAt70Enabled === true;
    visualStyle = event.data.visualStyle === "gaming" ? "gaming" : "standard";
    const limitCourseCode = courseCodeFromUrl();
    const storedLimits = event.data.autoplayChapterLimits || {};
    const storedSessions = event.data.autoplayChapterLimitSessions || {};
    const thresholdBypasses = event.data.autoplayStopAt70BypassedCourses || {};
    chapterLimit = Math.max(1, Math.floor(Number(storedLimits[limitCourseCode]) || 1));
    chapterLimitSession = storedSessions[limitCourseCode] || null;
    autoplayStopAt70Bypassed = thresholdBypasses[limitCourseCode] === true;
    stopAtTests = event.data.stopAtTests !== false && !autoCompleteTests && !chapterLimitEnabled;
    autoRecoverPlaybackErrors = event.data.playbackErrorRecovery !== "manual";

    log(
      enabled ? "Extension enabled." : "Extension paused.",
      "Stop at tests:",
      stopAtTests,
      "Auto-complete pending tests:",
      autoCompleteTests,
      "Automatic playback-error recovery:",
      autoRecoverPlaybackErrors,
    );
    void refreshChapterLimitStatus();

    if (wasAutoRecoveringPlaybackErrors !== autoRecoverPlaybackErrors) {
      log(
        autoRecoverPlaybackErrors
          ? "Automatic playback-error recovery enabled."
          : "Recognized playback-error dialogs will be left open for the user.",
      );
      scheduleSessionConflictScan();
    }

    if (!settingsInitialized) {
      settingsInitialized = true;

      if (!enabled) {
        clearTimeout(timer);
        timer = null;
      }

    }

    if (!enabled) {
      smartResumeGeneration++;
    }

    if (initialSync) {
      scheduleCourseProgressInitialization(250);
      return;
    }

    if (!enabled) {
      clearTimeout(timer);
      timer = null;
      return;
    }

    /*
     * Extension has just been resumed.
     */
    if (!wasEnabled && enabled) {
      resumeIfVideoAlreadyEnded();
      return;
    }

    if (smartResumeRunning) {
      log("Autoplay options updated during first-incomplete discovery.");
      return;
    }

    /*
     * If the user disables "Stop at end-of-lesson tests" after automation
     * stopped at a test, resume automatically when the current video is done.
     */
    if (wasStoppingAtTests && !stopAtTests) {
      log("Stop at tests disabled. Resuming automatic progression.");

      const context = stoppedAtTestContext;
      stoppedAtTestContext = null;

      if (context) {
        resumeAfterTestBoundary(context);
      } else {
        resumeIfVideoAlreadyEnded();
      }

      return;
    }

    if (!wasAutoCompletingTests && autoCompleteTests) {
      log(
        "Automatic test completion enabled. Checking whether progression can resume.",
      );

      resumeIfVideoAlreadyEnded();
    }
  });

  // bridge.js may have sent its startup state before this document-idle
  // listener existed. Request an explicit synchronization after subscribing.
  window.postMessage({ type: "PEGASO_AUTONEXT_STATE_REQUEST" }, "*");

  function chapterLimitMax(total) {
    const half = Math.floor(Number(total) / 2);
    return Math.max(1, half < 5 ? half : Math.floor(half / 5) * 5);
  }

  function publishChapterLimitStatus() {
    const courseCode = courseCodeFromUrl();
    if (!courseCode) return;
    const completed = Math.max(0, Number(chapterLimitSession?.completed) || 0);
    window.postMessage({
      type: "PEGASO_CHAPTER_LIMIT_STATUS",
      status: {
        courseCode,
        enabled: chapterLimitEnabled,
        limit: Math.min(chapterLimit, chapterLimitMaximum),
        maximum: chapterLimitMaximum,
        completed,
        reached: chapterLimitSession?.reached === true,
      },
    }, "*");
  }

  async function refreshChapterLimitStatus() {
    const courseCode = courseCodeFromUrl();
    if (!courseCode) return;
    try {
      const index = await getPlaybackCourseIndex(courseCode);
      if (index?.length) {
        chapterLimitMaximum = chapterLimitMax(index.length);
        chapterLimitRefreshAttempts = 0;
        clearTimeout(chapterLimitRefreshTimer);
        chapterLimitRefreshTimer = null;
        requestPendingLessonVerification(courseCode);
      } else if (chapterLimitRefreshAttempts < 10) {
        chapterLimitRefreshAttempts++;
        clearTimeout(chapterLimitRefreshTimer);
        chapterLimitRefreshTimer = setTimeout(refreshChapterLimitStatus, 3000);
      }
    } catch (_) {}
    chapterLimit = Math.min(chapterLimit, chapterLimitMaximum);
    publishChapterLimitStatus();
    scheduleCourseProgressInitialization(0);
  }

  function persistChapterLimitSession() {
    const courseCode = courseCodeFromUrl();
    if (!courseCode) return;
    window.postMessage({
      type: "PEGASO_CHAPTER_LIMIT_SESSION_UPDATE",
      courseCode,
      session: chapterLimitSession,
    }, "*");
    publishChapterLimitStatus();
  }

  function chapterLimitReached(identity) {
    if (!chapterLimitEnabled) return false;
    const courseCode = courseCodeFromUrl();
    // The visible chapter label is not a stable identifier: Pegaso may rebuild
    // it while lesson percentages change. The URL lesson number is the same
    // display-order identity used by the course APIs and remains stable while
    // PlumePilot moves between videos of the same chapter.
    const lessonNumber = lessonNumberFromUrl();
    const titleNumber = Number(String(identity?.chapterText || "").match(/^\s*(\d+)\s*-/)?.[1]);
    const stableLessonNumber = lessonNumber || (Number.isInteger(titleNumber) ? titleNumber : null);
    const key = stableLessonNumber
      ? `${courseCode}:${stableLessonNumber}`
      : `${courseCode}:${identity?.sectionText || ""}\u001f${identity?.chapterText || ""}`;
    const activeLimit = Math.min(chapterLimit, chapterLimitMaximum);
    const previous = chapterLimitSession?.courseCode === courseCode
      ? chapterLimitSession
      : { courseCode, completed: 0, reached: false, lastChapterKey: "", soundSessionId: Date.now() };
    if (previous.lastChapterKey === key) return previous.reached === true;
    const completed = Math.max(0, Number(previous.completed) || 0) + 1;
    chapterLimitSession = {
      courseCode,
      completed,
      reached: completed >= activeLimit,
      lastChapterKey: key,
      lastLessonNumber: stableLessonNumber,
      soundSessionId: Number(previous.soundSessionId) || Date.now(),
    };
    persistChapterLimitSession();
    return chapterLimitSession.reached;
  }

  function lessons() {
    return [...document.querySelectorAll("div.border-t")].filter((x) =>
      x.querySelector(":scope > div.cursor-pointer"),
    );
  }

  function currentLesson() {
    return (
      lessons().find((x) =>
        x.querySelector(
          ":scope > div.cursor-pointer > div:first-child > div.visible.bg-platform-primary",
        ),
      ) || null
    );
  }

  function rememberPlaybackLesson(row, videoElement = video()) {
    if (!row || !videoElement) return;
    const chapter = currentChapter(row);
    const identity = chapterIdentity(chapter);
    const rows = chapterRows(chapter);
    const index = rows.indexOf(row);
    if (!identity || index < 0) return;
    playbackContext = {
      videoElement,
      courseCode: courseCodeFromUrl(),
      lessonNumber: lessonNumberFromUrl(),
      identity,
      name: lessonName(row),
      index,
    };
  }

  function playbackLessonRow(context) {
    if (!context || context.courseCode !== courseCodeFromUrl() ||
        context.lessonNumber !== lessonNumberFromUrl()) return null;
    const chapter = findChapter(context.identity);
    const rows = chapterRows(chapter);
    const indexed = rows[context.index];
    if (indexed && lessonName(indexed) === context.name) return indexed;
    const matches = rows.filter((row) => lessonName(row) === context.name);
    return matches.length === 1 ? matches[0] : null;
  }

  async function recoverPlaybackLesson(videoElement) {
    const visible = currentLesson();
    if (visible) {
      rememberPlaybackLesson(visible, videoElement);
      return visible;
    }
    const context = playbackContext;
    if (!context || context.videoElement !== videoElement ||
        context.courseCode !== courseCodeFromUrl() ||
        context.lessonNumber !== lessonNumberFromUrl()) return null;
    if (!(await openChapter(context.identity))) return null;
    const row = await waitFor(() => playbackLessonRow(context));
    if (row) rememberPlaybackLesson(row, videoElement);
    return row;
  }

  function lessonName(row) {
    return (
      row?.querySelector(".text-base")?.innerText.trim().replace(/\s+/g, " ") ||
      ""
    );
  }

  function nextLesson(row) {
    const chapter = currentChapter(row);

    if (!chapter) {
      log("Could not determine current chapter.");
      return null;
    }

    const rows = chapterRows(chapter);
    const index = rows.indexOf(row);

    if (index < 0) {
      log("Current lesson was not found inside its chapter.");
      return null;
    }

    // Only search inside the current chapter.
    // Autoplay follows the course order, including videos being replayed.
    for (let i = index + 1; i < rows.length; i++) {
      const candidate = rows[i];

      if (lessonName(candidate).toLowerCase() === "obiettivi") continue;

      if (lessonName(candidate) &&
          (!autoplaySkipCompletedVideos || getProgress(candidate) < 100)) return candidate;
    }

    // No more videos in this chapter.
    return null;
  }

  function video() {
    const a = [...document.querySelectorAll("video")];
    return a.find((v) => v.getBoundingClientRect().width > 0) || a[0] || null;
  }

  function normalizedText(value) {
    return String(value || "")
      .trim()
      .replace(/\\'/g, "'")
      .replace(/[’‘]/g, "'")
      .replace(/\s+/g, " ");
  }

  function isVisibleElement(element) {
    if (!element?.isConnected) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findPlaybackBlockedModal(messageMatches) {
    if (window !== window.top) return null;

    const title = [
      ...document.querySelectorAll("h1, h2, h3, h4, h5, h6, p, span, div"),
    ].find(
      (element) =>
        normalizedText(element.textContent) === SESSION_CONFLICT_TITLE &&
        isVisibleElement(element),
    );

    if (!title) return null;

    let container = title;

    for (let depth = 0; container && depth < 10; depth++) {
      const text = normalizedText(container.textContent).toLowerCase();

      if (messageMatches(text)) {
        const okButton = [...container.querySelectorAll("button")].find(
          (button) =>
            normalizedText(button.textContent).toLowerCase() === "ok" &&
            isVisibleElement(button),
        );

        if (okButton) {
          return { container, okButton };
        }
      }

      container = container.parentElement;
    }

    return null;
  }

  function findSessionConflictModal() {
    return findPlaybackBlockedModal((text) =>
      text.includes(SESSION_CONFLICT_MESSAGE),
    );
  }

  function findWatchValidationModal() {
    return findPlaybackBlockedModal((text) =>
      WATCH_VALIDATION_MESSAGE_PARTS.every((part) => text.includes(part)),
    );
  }

  function readSessionConflictRecovery() {
    try {
      const raw = sessionStorage.getItem(SESSION_CONFLICT_RECOVERY_KEY);
      if (!raw) return null;

      const state = JSON.parse(raw);
      const age = Date.now() - Number(state?.createdAt || 0);

      if (
        state?.attempts !== 1 ||
        !Number.isFinite(age) ||
        age < 0 ||
        age > SESSION_CONFLICT_RECOVERY_MAX_AGE_MS
      ) {
        sessionStorage.removeItem(SESSION_CONFLICT_RECOVERY_KEY);
        return null;
      }

      return state;
    } catch {
      sessionStorage.removeItem(SESSION_CONFLICT_RECOVERY_KEY);
      return null;
    }
  }

  function writeSessionConflictRecovery() {
    const row = currentLesson();
    const chapter = currentChapter(row);

    sessionStorage.setItem(
      SESSION_CONFLICT_RECOVERY_KEY,
      JSON.stringify({
        attempts: 1,
        createdAt: Date.now(),
        lesson: lessonName(row),
        chapter: chapterIdentity(chapter),
        path: location.pathname,
      }),
    );
  }

  function handleSessionConflictModal() {
    const modal = findSessionConflictModal();

    if (!modal) {
      sessionConflictManualLogged = false;
      return;
    }

    if (sessionConflictRecoveryPending) return;

    if (!autoRecoverPlaybackErrors) {
      clearTimeout(timer);
      timer = null;

      if (!sessionConflictManualLogged) {
        sessionConflictManualLogged = true;
        log(
          "UniPegaso session-conflict dialog detected. Leaving it open according to the user's preference.",
        );
        setResumeDiscoveryStatus(
          t`Conflitto tra lezioni rilevato.\nPlumePilot ha lasciato aperto l’avviso e attende una tua scelta.`,
          "fallback",
        );
      }

      return;
    }

    sessionConflictManualLogged = false;

    if (readSessionConflictRecovery()) {
      if (!sessionConflictBlockedLogged) {
        sessionConflictBlockedLogged = true;
        log(
          "The UniPegaso session-conflict dialog returned after automatic recovery. Leaving it open to prevent a reload loop.",
        );
        setResumeDiscoveryStatus(
          t`Conflitto di sessione ancora presente.\nRipristino automatico interrotto per evitare ricaricamenti continui.`,
          "fallback",
        );
      }

      return;
    }

    sessionConflictRecoveryPending = true;
    clearTimeout(timer);
    timer = null;
    writeSessionConflictRecovery();

    log(
      "UniPegaso session-conflict dialog detected. Confirming its one-time recovery reload.",
    );
    setResumeDiscoveryStatus(
      t`Conflitto tra lezioni rilevato.\nPlumePilot ricaricherà la lezione una sola volta.`,
      "fallback",
    );

    setTimeout(() => {
      const freshModal = findSessionConflictModal();

      if (!autoRecoverPlaybackErrors) {
        sessionConflictRecoveryPending = false;
        sessionStorage.removeItem(SESSION_CONFLICT_RECOVERY_KEY);
        handleSessionConflictModal();
        return;
      }

      if (!freshModal) {
        sessionConflictRecoveryPending = false;
        return;
      }

      freshModal.okButton.click();
    }, SESSION_CONFLICT_CLICK_DELAY_MS);
  }

  function scheduleSessionConflictScan() {
    if (window !== window.top || sessionConflictScanTimer !== null) return;

    sessionConflictScanTimer = setTimeout(() => {
      sessionConflictScanTimer = null;
      maintainWatchValidationRecovery();
      handleSessionConflictModal();
      handleWatchValidationModal();
    }, 100);
  }

  async function verifySessionConflictRecoveryAfterReload() {
    const recovery = readSessionConflictRecovery();

    if (!recovery) return;

    log(
      "Session-conflict recovery reload detected. Waiting for stable playback:",
      recovery,
    );

    const recoveredVideo = await waitFor(() => video(), 30000);

    if (!recoveredVideo) {
      log("Session-conflict recovery could not find the restored video.");
      return;
    }

    await sleep(SESSION_CONFLICT_HEALTH_DELAY_MS);

    if (findSessionConflictModal()) {
      handleSessionConflictModal();
      return;
    }

    if (video() === recoveredVideo) {
      sessionStorage.removeItem(SESSION_CONFLICT_RECOVERY_KEY);
      sessionConflictBlockedLogged = false;
      log("Session-conflict recovery completed. Video state is stable.");
    }
  }

  function readWatchValidationRecovery() {
    try {
      const raw = sessionStorage.getItem(WATCH_VALIDATION_RECOVERY_KEY);
      if (!raw) return null;

      const state = JSON.parse(raw);
      const age = Date.now() - Number(state?.createdAt || 0);

      if (
        state?.attempts !== 1 ||
        !Number.isFinite(age) ||
        age < 0 ||
        age > WATCH_VALIDATION_RECOVERY_MAX_AGE_MS
      ) {
        sessionStorage.removeItem(WATCH_VALIDATION_RECOVERY_KEY);
        return null;
      }

      return state;
    } catch {
      sessionStorage.removeItem(WATCH_VALIDATION_RECOVERY_KEY);
      return null;
    }
  }

  function clearWatchValidationRecovery(reason) {
    if (!sessionStorage.getItem(WATCH_VALIDATION_RECOVERY_KEY)) return;

    sessionStorage.removeItem(WATCH_VALIDATION_RECOVERY_KEY);
    watchValidationRecoveryPending = false;
    watchValidationBlockedLogged = false;
    log("Viewing-validation recovery guard cleared:", reason);
  }

  function writeWatchValidationRecovery() {
    const row = currentLesson();
    const chapter = row ? currentChapter(row) : null;

    sessionStorage.setItem(
      WATCH_VALIDATION_RECOVERY_KEY,
      JSON.stringify({
        attempts: 1,
        createdAt: Date.now(),
        lesson: lessonName(row),
        chapter: chapterIdentity(chapter),
        path: location.pathname,
      }),
    );
  }

  function maintainWatchValidationRecovery() {
    const recovery = readWatchValidationRecovery();

    if (!recovery) return;

    if (recovery.path && recovery.path !== location.pathname) {
      clearWatchValidationRecovery("the course path changed");
      return;
    }

    const row = currentLesson();
    if (!row) return;

    if (getProgress(row) >= 100) {
      clearWatchValidationRecovery("UniPegaso registered the lesson at 100%");

      if (enabled && !busy) {
        resumeIfVideoAlreadyEnded();
      }

      return;
    }

    const currentLessonName = lessonName(row);
    const currentChapterIdentity = chapterIdentity(currentChapter(row));
    const stablePlaybackExists = Boolean(video());

    if (
      stablePlaybackExists &&
      recovery.lesson &&
      currentLessonName &&
      recovery.lesson !== currentLessonName
    ) {
      clearWatchValidationRecovery("the user selected another lesson");
      return;
    }

    if (
      stablePlaybackExists &&
      recovery.chapter &&
      currentChapterIdentity &&
      !sameChapterIdentity(recovery.chapter, currentChapterIdentity)
    ) {
      clearWatchValidationRecovery("the user selected another chapter");
    }
  }

  function handleWatchValidationModal() {
    const modal = findWatchValidationModal();

    if (!modal) {
      watchValidationManualLogged = false;
      return;
    }

    if (watchValidationRecoveryPending) return;

    clearTimeout(timer);
    timer = null;

    if (!autoRecoverPlaybackErrors) {
      if (!watchValidationManualLogged) {
        watchValidationManualLogged = true;
        log(
          "UniPegaso viewing-validation dialog detected. Leaving it open according to the user's preference.",
        );
        setResumeDiscoveryStatus(
          t`Errore di convalida della visione rilevato.\nPlumePilot ha lasciato aperto l’avviso e attende una tua scelta.`,
          "fallback",
        );
      }

      return;
    }

    watchValidationManualLogged = false;

    if (readWatchValidationRecovery()) {
      if (!watchValidationBlockedLogged) {
        watchValidationBlockedLogged = true;
        log(
          "The UniPegaso viewing-validation dialog returned after automatic recovery. Leaving it open to prevent a reload loop.",
        );
        setResumeDiscoveryStatus(
          t`UniPegaso continua a rifiutare la visione della lezione.\nRipristino automatico interrotto per evitare ricaricamenti continui.`,
          "fallback",
        );
      }

      return;
    }

    watchValidationRecoveryPending = true;
    writeWatchValidationRecovery();

    log(
      "UniPegaso viewing-validation dialog detected. Confirming its one-time recovery reload.",
    );
    setResumeDiscoveryStatus(
      t`UniPegaso non ha convalidato la visione del video.\nLa lezione verrà ricaricata una sola volta dall’inizio.`,
      "fallback",
    );

    setTimeout(() => {
      const freshModal = findWatchValidationModal();

      if (!autoRecoverPlaybackErrors) {
        watchValidationRecoveryPending = false;
        clearWatchValidationRecovery(
          "automatic recovery was disabled before confirmation",
        );
        handleWatchValidationModal();
        return;
      }

      if (!freshModal) {
        watchValidationRecoveryPending = false;
        clearWatchValidationRecovery(
          "the dialog disappeared before confirmation",
        );
        return;
      }

      freshModal.okButton.click();
    }, WATCH_VALIDATION_CLICK_DELAY_MS);
  }

  async function verifyWatchValidationRecoveryAfterReload() {
    const recovery = readWatchValidationRecovery();

    if (!recovery) return;

    log(
      "Viewing-validation recovery reload detected. The guard will remain active until UniPegaso registers 100% or the lesson changes:",
      recovery,
    );

    await waitFor(() => (currentLesson() && video() ? true : null), 30000);
    maintainWatchValidationRecovery();
  }

  function pegasoStyleSections() {
    return [
      ...document.querySelectorAll("div.flex-wrap.bg-platform-light-gray"),
    ]
      .map((outer) => {
        const header = outer.querySelector(
          ":scope > div.relative.capitalize > div.cursor-pointer",
        );
        const span = header?.querySelector("span");

        return span
          ? { outer, header, span, text: span.textContent.trim() }
          : null;
      })
      .filter(Boolean);
  }

  function mercatorumChapterRows() {
    if (!IS_MERCATORUM) return [];
    const seen = new Set();
    return [...document.querySelectorAll("span")]
      .filter((span) => /^\s*\d+\s*-\s+/.test(span.textContent || ""))
      .map((span) => {
        const clickable =
          span.closest("div.cursor-pointer.relative.align-middle") ||
          span.closest("div.cursor-pointer");
        if (!clickable || seen.has(clickable)) return null;
        seen.add(clickable);
        return {
          span,
          clickable,
          text: span.textContent.trim(),
          sectionText: MERCATORUM_STATIC_SECTION,
        };
      })
      .filter(Boolean);
  }

  function sections() {
    const nativeSections = pegasoStyleSections();
    if (nativeSections.length) return nativeSections;
    const fallbackChapters = mercatorumChapterRows();
    if (!fallbackChapters.length) return [];
    return [{
      outer: document.documentElement,
      header: null,
      span: fallbackChapters[0].clickable,
      text: MERCATORUM_STATIC_SECTION,
      static: true,
    }];
  }

  function chapters() {
    const nativeSections = pegasoStyleSections();
    if (!nativeSections.length) return mercatorumChapterRows();
    return nativeSections.flatMap((section) =>
      [...section.outer.querySelectorAll("span")]
        .filter((span) => /^\s*\d+\s*-\s+/.test(span.textContent || ""))
        .filter(
          (span) =>
            span.closest("div.flex-wrap.bg-platform-light-gray") ===
            section.outer,
        )
        .map((span) => ({
          span,
          clickable: span,
          text: span.textContent.trim(),
          sectionText: section.text,
        })),
    );
  }

  function chapterIdentity(chapter) {
    return chapter
      ? { sectionText: chapter.sectionText, chapterText: chapter.text }
      : null;
  }

  function findChapter(identity) {
    return (
      chapters().find(
        (chapter) =>
          chapter.sectionText === identity?.sectionText &&
          chapter.text === identity?.chapterText,
      ) || null
    );
  }

  function currentChapter(row) {
    if (!row) return null;

    let result = null;
    for (const h of chapters()) {
      if (
        h.clickable.compareDocumentPosition(row) &
        Node.DOCUMENT_POSITION_FOLLOWING
      )
        result = h;
    }
    return result;
  }

  function chapterRows(ch) {
    const hs = chapters(),
      i = hs.findIndex((x) => x.clickable === ch?.clickable);
    if (i < 0) return [];
    const next = hs[i + 1];
    return lessons().filter((row) => {
      const after =
        ch.clickable.compareDocumentPosition(row) &
        Node.DOCUMENT_POSITION_FOLLOWING;
      const before =
        !next ||
        next.clickable.compareDocumentPosition(row) &
          Node.DOCUMENT_POSITION_PRECEDING;
      return after && before;
    });
  }

  function getKnownProgress(row) {
    const progressElements = [...row.querySelectorAll(".text-xs")];

    const progress = progressElements
      .map((el) => el.textContent.trim())
      .find((text) => /^\d+(?:[.,]\d+)?\s*%$/.test(text));

    if (!progress) return null;
    const percentage = Number.parseFloat(progress.replace(",", "."));
    return percentage >= 0 && percentage <= 100 ? percentage : null;
  }

  function getProgress(row) {
    return getKnownProgress(row) ?? 0;
  }

  async function waitForLessonCompletion(row, videoElement) {
    if (!row) {
      return false;
    }

    log(
      "Waiting for UniPegaso to register lesson completion:",
      lessonName(row),
    );

    const completed = await waitFor(() => {
      const progress = getProgress(row);

      if (progress >= 100) {
        return true;
      }

      return null;
    });

    if (!completed) {
      if (findWatchValidationModal()) {
        handleWatchValidationModal();
        log(
          "Lesson completion was rejected by UniPegaso. Automatic progression stopped.",
        );
        return false;
      }

      maintainWatchValidationRecovery();
      const watchValidationRecovery = readWatchValidationRecovery();

      const duration = videoElement?.duration;
      const currentTime = videoElement?.currentTime;

      const validDuration = Number.isFinite(duration) && duration > 0;

      const genuinelyReachedEnd =
        videoElement?.ended ||
        (validDuration &&
          Number.isFinite(currentTime) &&
          currentTime >= duration - VIDEO_END_TOLERANCE_SECONDS);

      if (genuinelyReachedEnd) {
        recordKnownVideoProgress(row, getProgress(row));
        if (watchValidationRecovery) {
          clearWatchValidationRecovery(
            "the recovered video genuinely reached its real end",
          );
          log(
            "Recovered video genuinely reached its real end without another validation dialog. Continuing despite UniPegaso not reporting 100%:",
            lessonName(row),
            `${Math.round(currentTime)}s / ${Math.round(duration)}s`,
          );
        } else {
          log(
            "Video reached its real end, but UniPegaso did not register 100%. Continuing:",
            lessonName(row),
            `${Math.round(currentTime)}s / ${Math.round(duration)}s`,
          );
        }

        await sleep(LESSON_CLOSE_DELAY_MS);

        return true;
      }

      if (watchValidationRecovery) {
        log(
          "Viewing-validation recovery is active, but the video has not genuinely reached its real end. Stopping safely.",
        );
        return false;
      }

      log(
        "Lesson did not reach 100% and the video has not genuinely ended:",
        lessonName(row),
      );

      return false;
    }

    recordKnownVideoProgress(row, getProgress(row));
    clearWatchValidationRecovery("UniPegaso registered the lesson at 100%");
    log("Lesson registered as 100%. Waiting for session cleanup.");

    // The sidebar can reach 100% slightly before UniPegaso fully releases
    // the current player/session.
    await sleep(LESSON_CLOSE_DELAY_MS);

    return true;
  }

  function firstUnfinishedVideo(identity) {
    return firstVideoInChapter(identity, true);
  }

  function visibleIncompleteActivity(identity, verifiedActivities = []) {
    const chapter = findChapter(identity);
    if (!chapter) return null;
    for (const row of chapterRows(chapter)) {
      const title = lessonName(row);
      if (!title) continue;
      const contentType = title.toLowerCase() === "obiettivi" ? "intro" : "video";
      const verified = verifiedActivities.find((item) =>
        item.contentType === contentType && item.percentageKnown !== false &&
        (contentType === "intro" || normalizedText(item.title) === normalizedText(title)));
      const percentage = verified ? Number(verified.percentage) : getKnownProgress(row);
      if (percentage === null || !Number.isFinite(percentage)) {
        return {contentType: "unknown", title};
      }
      if (percentage < 100) return {contentType, title, percentage};
    }
    const test = getEndOfLessonTest(chapter);
    return test && !isEndOfLessonTestCompleted(test)
      ? {contentType: "test", title: "Test di autovalutazione", percentage: 0}
      : null;
  }

  function firstVideoInChapter(identity, incompleteOnly = false) {
    const chapter = findChapter(identity);

    if (!chapter) {
      log("Could not reacquire chapter:", identity);
      return null;
    }

    return (
      chapterRows(chapter).find((row) => {
        const name = lessonName(row).toLowerCase();

        if (!name || name === "obiettivi") {
          return false;
        }

        const progress = getProgress(row);

        log("Checking:", lessonName(row), "Progress:", progress + "%");

        return !incompleteOnly || progress < 100;
      }) || null
    );
  }

  function clickRow(row) {
    const el = row?.querySelector(":scope > div.cursor-pointer");
    if (!el) return false;
    log("Click:", lessonName(row));
    el.scrollIntoView({ block: "center", behavior: "instant" });
    el.click();
    return true;
  }

  function resumeFromObjectives(objectiveRow) {
    const identity = chapterIdentity(currentChapter(objectiveRow));
    const courseCode = courseCodeFromUrl();
    const selectionEpoch = objectivesSelectionEpoch;

    if (!identity) {
      log("Could not determine the chapter opened from Obiettivi.");
      return;
    }

    clearTimeout(timer);

    log(
      "Obiettivi selected. Waiting before opening the first unfinished video:",
      identity,
    );

    timer = setTimeout(async () => {
      timer = null;

      if (!enabled || collectingCourseMaterials || courseBatchRunning() ||
          courseCode !== courseCodeFromUrl() ||
          selectionEpoch !== objectivesSelectionEpoch) {
        log("Obiettivi handoff cancelled because PlumePilot is not available.");
        return;
      }

      const activeRow = currentLesson();

      // Do not override a lesson that the user selected during the delay.
      if (
        activeRow &&
        activeRow !== objectiveRow &&
        lessonName(activeRow).toLowerCase() !== "obiettivi"
      ) {
        log("Obiettivi handoff cancelled because another lesson is active.");
        return;
      }

      const progressCourseCode = courseCodeFromUrl();
      const progressLessonNumber = lessonNumberFromUrl();
      const objectivePercentage = getProgress(objectiveRow);
      const progressEntry = progressCourseCode && progressLessonNumber
        ? lessonApiCache.get(lessonApiCacheKey(progressCourseCode, progressLessonNumber))
        : null;
      if (objectivePercentage > 0 && progressEntry?.objective?.lpItemId) {
        if (objectivePercentage >= 100 && progressEntry.objective.lpId) {
          markCachedObjectiveCompleted(
            progressCourseCode,
            progressLessonNumber,
            progressEntry.objective.lpId,
            progressEntry.objective.lpItemId,
          );
        } else {
          markKnownCourseProgressActivity(
            progressCourseCode,
            progressLessonNumber,
            "intro",
            progressEntry.objective.lpItemId,
            objectivePercentage,
          );
        }
      }

      let unfinished = firstVideoInChapter(identity, autoplaySkipCompletedVideos);
      const chapter = findChapter(identity);
      if (!unfinished && (!chapter || chapterRows(chapter).length === 0)) {
        if (await openChapter(identity)) {
          if (!enabled || collectingCourseMaterials || courseBatchRunning() ||
              courseCode !== courseCodeFromUrl() ||
              selectionEpoch !== objectivesSelectionEpoch) return;
          const selected = currentLesson();
          if (selected && lessonName(selected).toLowerCase() !== "obiettivi") return;
          unfinished = firstVideoInChapter(identity, autoplaySkipCompletedVideos);
        }
      }

      if (!unfinished) {
        log("No video was found after Obiettivi:", identity);
        if (autoplaySkipCompletedVideos && chapterRows(findChapter(identity)).length > 0) {
          await openNextAvailableChapter(identity, video(), false, {
            sequential: true, includeCurrent: true,
          });
        }
        return;
      }

      log("Opening the first video after Obiettivi in course order.");
      clickRow(unfinished);

      const nextVideo = await waitFor(() => video());

      if (nextVideo) {
        attach(nextVideo);
      } else {
        log("Could not find the video after leaving Obiettivi.");
      }
    }, OBJECTIVES_SETTLE_DELAY_MS);
  }

  document.addEventListener(
    "click",
    (event) => {
      if (
        !event.isTrusted ||
        !enabled ||
        collectingCourseMaterials ||
        courseBatchRunning()
      ) {
        return;
      }

      const row = event.target.closest?.("div.border-t");

      if (!row) return;
      if (smartResumeRunning) smartResumeGeneration++;
      if (lessonName(row).toLowerCase() !== "obiettivi") {
        objectivesSelectionEpoch++;
        return;
      }

      resumeFromObjectives(row);
    },
    true,
  );

  async function waitFor(fn, timeout = WAIT_MS) {
    let start = Date.now();
    const hiddenEpochAtStart = pageHiddenEpoch;
    const startedHidden = documentIsHidden();

    while (Date.now() - start < timeout) {
      const x = fn();

      if (x) {
        return x;
      }

      await sleep(100);
    }

    const hiddenDuringWait =
      startedHidden ||
      documentIsHidden() ||
      pageHiddenEpoch !== hiddenEpochAtStart;

    if (await waitForDocumentVisibleAfterTimeout(hiddenDuringWait)) {
      start = Date.now();

      while (Date.now() - start < timeout) {
        const x = fn();

        if (x) return x;
        await sleep(100);
      }
    }

    return null;
  }

  function exportAbortError() {
    const error = new Error(t`Operazione annullata dall’utente`);
    error.name = "AbortError";
    return error;
  }

  function ensureExportNotCancelled(operationId) {
    if (
      exportCancelRequested &&
      operationId &&
      operationId === activeExportOperationId
    ) {
      throw exportAbortError();
    }
  }

  async function exportSleep(ms, operationId) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      ensureExportNotCancelled(operationId);
      await sleep(Math.min(100, end - Date.now()));
    }
    ensureExportNotCancelled(operationId);
  }

  async function waitForExport(fn, timeout, operationId) {
    let start = Date.now();
    const hiddenEpochAtStart = pageHiddenEpoch;
    const startedHidden = documentIsHidden();
    while (Date.now() - start < timeout) {
      ensureExportNotCancelled(operationId);
      const result = fn();
      if (result) return result;
      await exportSleep(100, operationId);
    }

    const hiddenDuringWait =
      startedHidden ||
      documentIsHidden() ||
      pageHiddenEpoch !== hiddenEpochAtStart;

    if (
      await waitForDocumentVisibleAfterTimeout(hiddenDuringWait, operationId)
    ) {
      start = Date.now();

      while (Date.now() - start < timeout) {
        ensureExportNotCancelled(operationId);
        const result = fn();
        if (result) return result;
        await exportSleep(100, operationId);
      }
    }
    ensureExportNotCancelled(operationId);
    return null;
  }

  async function openSection(sectionText, exportOperationId = null) {
    const getSection = () =>
      sections().find((section) => section.text === sectionText);
    const isOpen = () => {
      const section = getSection();
      return !!section?.header.querySelector('[id*="chevron-up"]');
    };
    let section = getSection();

    if (!section) {
      log("Course section not found:", sectionText);
      return false;
    }

    if (section.static === true) {
      return chapters().some((chapter) => chapter.sectionText === sectionText);
    }

    if (isOpen()) {
      return true;
    }

    log("Opening course section:", sectionText);
    section.span.scrollIntoView({ block: "center", behavior: "instant" });
    section.span.click();

    const opened = exportOperationId ? await waitForExport(() => {
      section = getSection();
      return isOpen() && section ? section : null;
    }, WAIT_MS, exportOperationId) : await waitFor(() => {
      section = getSection();
      return isOpen() && section ? section : null;
    });

    if (!opened) {
      log("Course section did not open:", sectionText);
      return false;
    }

    const rendered = exportOperationId
      ? await waitForExport(
          () => chapters().some((chapter) => chapter.sectionText === sectionText),
          WAIT_MS,
          exportOperationId,
        )
      : await waitFor(() =>
          chapters().some((chapter) => chapter.sectionText === sectionText),
        );

    if (!rendered) {
      log(
        "Course section opened but its chapters were not rendered:",
        sectionText,
      );
      return false;
    }

    return true;
  }

  function readChapterRecovery() {
    try {
      const raw = sessionStorage.getItem(CHAPTER_RECOVERY_KEY);

      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearChapterRecovery() {
    sessionStorage.removeItem(CHAPTER_RECOVERY_KEY);
  }

  function reloadForChapterRecovery(currentIdentity, options = {}) {
    if (documentIsHidden()) {
      log(
        "Chapter recovery reload deferred because the page is hidden:",
        currentIdentity,
      );
      return false;
    }

    const recovery = readChapterRecovery();
    const recoveryKey = JSON.stringify(currentIdentity);

    const attempts =
      recovery?.recoveryKey === recoveryKey ? recovery.attempts || 0 : 0;

    if (attempts >= MAX_CHAPTER_RELOADS) {
      log(
        "Chapter recovery reload already attempted. Stopping to avoid a reload loop.",
      );

      clearChapterRecovery();
      return false;
    }

    sessionStorage.setItem(
      CHAPTER_RECOVERY_KEY,
      JSON.stringify({
        currentIdentity,
        sequential: options.sequential === true,
        recoveryKey,
        attempts: attempts + 1,
      }),
    );

    log(
      "Chapter contents are stuck. Reloading page for recovery:",
      currentIdentity,
    );

    location.reload();
    return true;
  }

  async function waitForCourseReadyAfterReload(currentIdentity) {
    log("Waiting for UniPegaso course state to initialize.");

    /*
     * The course HTML may appear before UniPegaso's internal Vue/API state
     * is ready. Give the application a minimum initialization window first.
     */
    await sleep(RECOVERY_READY_DELAY_MS);

    let stableSince = null;

    const ready = await waitFor(() => {
      const sectionList = sections();
      const currentExists = sectionList.some(
        (section) => section.text === currentIdentity.sectionText,
      );

      /*
       * Recovery needs a stable chapter structure, not just the first partial
       * DOM render. Require the expected chapter and at least one following
       * chapter to remain present for RECOVERY_STABLE_MS.
       */
      if (!currentExists || sectionList.length < 1) {
        stableSince = null;
        return null;
      }

      if (stableSince === null) {
        stableSince = Date.now();
        return null;
      }

      if (Date.now() - stableSince < RECOVERY_STABLE_MS) {
        return null;
      }

      return true;
    });

    if (!ready) {
      log("UniPegaso course state did not become stable after reload.");

      return false;
    }

    log("UniPegaso course state appears stable.");

    return true;
  }

  async function recoverAfterReload() {
    const recovery = readChapterRecovery();

    if (!recovery?.currentIdentity) {
      return;
    }

    log(
      "Recovering interrupted chapter transition after reload:",
      recovery.currentIdentity,
    );

    const ready = await waitForCourseReadyAfterReload(recovery.currentIdentity);

    if (!ready) {
      log("Could not safely recover after reload.");
      clearChapterRecovery();
      return;
    }

    const oldVideo = video();

    const sectionOpened = await openSection(
      recovery.currentIdentity.sectionText,
    );

    if (!sectionOpened) {
      log("Could not reopen the recovery course section.");
      clearChapterRecovery();
      return;
    }

    const result = await openNextAvailableChapter(
      recovery.currentIdentity,
      oldVideo,
      true,
      { sequential: recovery.sequential === true },
    );

    if (result === "reloaded") {
      return;
    }

    clearChapterRecovery();

    if (result === true) {
      log("Chapter recovery completed.");
    } else {
      log("Chapter recovery stopped safely.");
    }
  }

  function getChapterContainer(chapter) {
    if (!chapter?.span) {
      return null;
    }

    return chapter.span.closest(
      ".bg-white.text-base.border.font-sans.font-semibold",
    );
  }

  function courseTitle() {
    return (
      document.querySelector("h1[title]")?.getAttribute("title")?.trim() ||
      document.querySelector("h1[title]")?.textContent?.trim() ||
      "UniPegaso course"
    );
  }

  function getChapterDispensa(chapter) {
    const container = getChapterContainer(chapter);

    if (!container) {
      return null;
    }

    const links = [...container.querySelectorAll('a[href*="cloudfront.net"]')];

    return (
      links.find((link) => {
        const href = link.href || "";
        const text = link.textContent
          ?.replace(/\s+/g, " ")
          .trim()
          .toLowerCase();

        return (
          /^https:\/\/[^/]+\.cloudfront\.net\//i.test(href) &&
          /\.pdf(?:[?#]|$)/i.test(href) &&
          text?.includes("visualizza")
        );
      }) || null
    );
  }

  function validMaterialUrl(value) {
    if (typeof value !== "string" || !value) return null;

    try {
      const url = new URL(value);
      return url.protocol === "https:" &&
        /(?:^|\.)cloudfront\.net$/i.test(url.hostname) &&
        /\.pdf$/i.test(url.pathname)
        ? url.href
        : null;
    } catch {
      return null;
    }
  }

  function retireAcademicCache() {
    academicCacheGeneration++;
    lessonApiCache.clear();
    courseProgressChapters.clear();
    courseProgressState = null;
    pendingLessonVerificationAttempts.clear();
    materialLinkCache.clear();
    materialOutlineCache.clear();
    testSourceCache.clear();
    playbackCourseOutline = null;
    playbackOutlineCourseCode = null;
    playbackCourseIndex = null;
    playbackCourseIndexCode = null;
    if (collectingCourseMaterials) exportCancelRequested = true;
    cancelPendingAcademicReads();
  }

  function cancelPendingAcademicReads() {
    for (const { timeout, resolve } of pendingTurboApiRequests.values()) {
      clearTimeout(timeout);
      resolve({ ok: false, error: "REQUEST_ABORTED" });
    }
    pendingTurboApiRequests.clear();
    pendingAcademicReads.clear();
  }

  window.addEventListener("pagehide", retireAcademicCache);

  function storeAcademicEntry(cache, key, value, limit = 1200) {
    cache.delete(key);
    cache.set(key, value);
    if (cache.size > limit) cache.delete(cache.keys().next().value);
  }

  function cachedResourceExpiry(value) {
    try {
      const query = new URL(value).searchParams;
      const expires = query.get("Expires");
      if (expires !== null) return /^\d{1,12}$/.test(expires) ? Number(expires) * 1000 : null;
      const aws = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(query.get("X-Amz-Date") || "");
      const seconds = query.get("X-Amz-Expires");
      if (aws && /^\d{1,7}$/.test(seconds || "")) {
        const [, y, m, d, h, min, sec] = aws;
        const issued = Date.parse(`${y}-${m}-${d}T${h}:${min}:${sec}Z`);
        return Number.isFinite(issued) ? issued + Number(seconds) * 1000 : null;
      }
      // Opaque query parameters convey no lifetime. The builder still
      // validates the exact reference and can retire it on a failed download.
      return query.size ? null : Infinity;
    } catch {
      return null;
    }
  }

  function reusableMaterial(entry) {
    return entry.expiry === null || Date.now() + 30_000 < entry.expiry;
  }

  function invalidateMaterialLinks(courseCode, cacheKeys) {
    if (!courseCode || !Array.isArray(cacheKeys)) return 0;
    let invalidated = 0;
    for (const token of cacheKeys) {
      if (typeof token !== "string" || !token.startsWith(courseCode + ":")) continue;
      const key = token.slice(0, token.lastIndexOf(":"));
      if (materialLinkCache.get(key)?.token === token && materialLinkCache.delete(key)) invalidated++;
    }
    return invalidated;
  }

  function materialCacheKey(courseCode, lessonNumber) {
    return `${courseCode}:${Number(lessonNumber)}`;
  }

  function cachedMaterial(courseCode, { lessonNumber, identity }) {
    const entry = materialLinkCache.get(
      materialCacheKey(courseCode, lessonNumber),
    );
    const url = entry?.status === "ready" && entry.section === identity.sectionText &&
      entry.chapterTitle === identity.chapterText && reusableMaterial(entry) ? validMaterialUrl(entry.url) : null;
    return url ? { ...entry, url } : null;
  }

  function rememberMaterial(courseCode, entry, url, source) {
    const safeUrl = validMaterialUrl(url);
    if (!safeUrl) return false;

    const key = materialCacheKey(courseCode, entry.lessonNumber);
    const previous = materialLinkCache.get(key);
    // Opaque version avoids evicting a newer link when an earlier builder fails.
    const token = key + ":" + ++materialLinkRevision;
    storeAcademicEntry(materialLinkCache, key, {
      status: "ready",
      token,
      url: safeUrl,
      expiry: cachedResourceExpiry(safeUrl),
      section: entry.identity.sectionText,
      chapterTitle: entry.identity.chapterText,
      order: entry.order,
      lessonNumber: entry.lessonNumber,
      source,
      attempts: (previous?.attempts || 0) + 1,
      lastAttemptAt: Date.now(),
      error: null,
    });
    return token;
  }

  function rememberMaterialFailure(courseCode, entry, status, error) {
    const key = materialCacheKey(courseCode, entry.lessonNumber);
    const previous = materialLinkCache.get(key);
    if (previous?.status === "ready" && reusableMaterial(previous)) return;

    storeAcademicEntry(materialLinkCache, key, {
      status,
      url: null,
      section: entry.identity.sectionText,
      chapterTitle: entry.identity.chapterText,
      order: entry.order,
      lessonNumber: entry.lessonNumber,
      source: previous?.source || null,
      attempts: (previous?.attempts || 0) + 1,
      lastAttemptAt: Date.now(),
      error,
    });
  }

  function cachedMaterialAsExport(courseCode, entry, cached) {
    return {
      chapter: `${entry.identity.sectionText} — ${entry.identity.chapterText}`,
      section: entry.identity.sectionText,
      chapterTitle: entry.identity.chapterText,
      url: cached.url,
      order: entry.order,
      lessonNumber: entry.lessonNumber,
      cacheKey: cached.token,
      fromCache: true,
    };
  }

  async function waitForChapterDispensa(identity, timeout, operationId) {
    let stableSince = null;
    let lastSignature = null;

    return waitForExport(() => {
      const chapter = findChapter(identity);
      const link = getChapterDispensa(chapter);

      if (link) {
        return link;
      }

      const container = getChapterContainer(chapter);
      const rows = chapterRows(chapter);

      if (!container || !isChapterOpen(identity) || rows.length === 0) {
        stableSince = null;
        lastSignature = null;
        return null;
      }

      const signature = [
        container.querySelectorAll("*").length,
        container.querySelectorAll("a").length,
        rows.length,
        container.textContent?.replace(/\s+/g, " ").trim().length || 0,
      ].join(":");

      if (signature !== lastSignature) {
        lastSignature = signature;
        stableSince = Date.now();
        return null;
      }

      if (Date.now() - stableSince >= MATERIAL_CONTENT_SETTLE_MS) {
        return MATERIAL_LINK_ABSENT;
      }

      return null;
    }, timeout, operationId);
  }

  async function openSectionForEpub(sectionText, operationId) {
    const hasVisibleChapters = () =>
      chapters().some(
        (chapter) =>
          chapter.sectionText === sectionText &&
          chapter.span.getClientRects().length > 0,
      );

    for (let attempt = 1; attempt <= EPUB_SECTION_ATTEMPTS; attempt++) {
      ensureExportNotCancelled(operationId);
      if (hasVisibleChapters() || (await openSection(sectionText, operationId))) {
        return true;
      }

      if (attempt === EPUB_SECTION_ATTEMPTS) {
        break;
      }

      log(
        `EPUB collector: retrying section ${sectionText} ` +
          `(${attempt + 1}/${EPUB_SECTION_ATTEMPTS}).`,
      );
      await exportSleep(EPUB_RETRY_DELAY_MS, operationId);

      const section = sections().find(
        (candidate) => candidate.text === sectionText,
      );

      if (section?.header) {
        section.header.scrollIntoView({
          block: "center",
          behavior: "instant",
        });
        section.header.click();

        const rendered = await waitForExport(
          hasVisibleChapters,
          WAIT_MS,
          operationId,
        );

        if (rendered) {
          return true;
        }
      }
    }

    return false;
  }

  function closeChapterForEpubRetry(identity) {
    const chapter = findChapter(identity);
    const container = getChapterContainer(chapter);
    const expanded = container?.querySelector('[id*="chevron-up"]');

    if (!chapter?.span || !expanded) {
      return false;
    }

    chapter.span.scrollIntoView({
      block: "center",
      behavior: "instant",
    });
    chapter.span.click();
    return true;
  }

  async function getChapterDispensaForEpub(identity, operationId) {
    for (let attempt = 1; attempt <= EPUB_CHAPTER_ATTEMPTS; attempt++) {
      ensureExportNotCancelled(operationId);
      const sectionReady = await openSectionForEpub(identity.sectionText, operationId);

      if (!sectionReady) {
        await exportSleep(EPUB_RETRY_DELAY_MS, operationId);
        continue;
      }

      const alreadyRendered = getChapterDispensa(findChapter(identity));

      if (alreadyRendered) {
        return alreadyRendered;
      }

      const opened = await openChapter(identity, true, operationId);

      if (opened) {
        const link = await waitForChapterDispensa(
          identity,
          EPUB_LINK_TIMEOUT_MS,
          operationId,
        );

        if (link === MATERIAL_LINK_ABSENT) {
          log(
            "EPUB collector: chapter rendered without a Dispensa:",
            identity,
          );
          return null;
        }

        if (link) {
          return link;
        }
      }

      if (attempt === EPUB_CHAPTER_ATTEMPTS) {
        break;
      }

      log(
        `EPUB collector: Dispensa not ready for ${identity.chapterText}; ` +
          `reopening chapter (${attempt + 1}/${EPUB_CHAPTER_ATTEMPTS}).`,
      );
      closeChapterForEpubRetry(identity);
      await exportSleep(EPUB_RETRY_DELAY_MS, operationId);
    }

    return null;
  }

  async function resetSectionForEpub(sectionText, operationId) {
    const hasVisibleChapters = () =>
      chapters().some(
        (chapter) =>
          chapter.sectionText === sectionText &&
          chapter.span.getClientRects().length > 0,
      );
    let section = sections().find(
      (candidate) => candidate.text === sectionText,
    );

    if (!section) {
      return false;
    }

    if (section.static === true) {
      return hasVisibleChapters();
    }

    if (hasVisibleChapters()) {
      ensureExportNotCancelled(operationId);
      log("EPUB recovery: collapsing section:", sectionText);
      section.header.scrollIntoView({
        block: "center",
        behavior: "instant",
      });
      section.header.click();
      await waitForExport(() => !hasVisibleChapters(), 5000, operationId);
      await exportSleep(EPUB_RETRY_DELAY_MS, operationId);
    }

    section = sections().find((candidate) => candidate.text === sectionText);

    if (!section) {
      return false;
    }

    log("EPUB recovery: reopening section:", sectionText);
    section.header.scrollIntoView({
      block: "center",
      behavior: "instant",
    });
    section.header.click();

    const reopened = await waitForExport(
      hasVisibleChapters,
      EPUB_LINK_TIMEOUT_MS,
      operationId,
    );

    if (reopened) {
      await exportSleep(EPUB_RETRY_DELAY_MS, operationId);
      return true;
    }

    return openSectionForEpub(sectionText, operationId);
  }

  async function recoverMissingEpubDispense(materials, missing, operationId) {
    const retryable = missing.filter((item) => item.identity);
    const courseCode = courseCodeFromUrl();

    if (retryable.length === 0) {
      return;
    }

    const sectionNames = [
      ...new Set(retryable.map((item) => item.identity.sectionText)),
    ];

    for (
      let sectionIndex = 0;
      sectionIndex < sectionNames.length;
      sectionIndex++
    ) {
      ensureExportNotCancelled(operationId);
      const sectionText = sectionNames[sectionIndex];
      setExportCollectionStatus(
        t`Recupero ${sectionIndex + 1}/${sectionNames.length}: ripristino della sezione ${sectionText}`,
        false,
        operationId,
      );

      const sectionReady = await resetSectionForEpub(sectionText, operationId);

      if (!sectionReady) {
        log("EPUB recovery: section could not be reset:", sectionText);
        continue;
      }

      const sectionMissing = retryable.filter(
        (item) => item.identity.sectionText === sectionText,
      );

      for (let itemIndex = 0; itemIndex < sectionMissing.length; itemIndex++) {
        ensureExportNotCancelled(operationId);
        const item = sectionMissing[itemIndex];
        setExportCollectionStatus(
          t`Recupero: ${itemIndex + 1}/${sectionMissing.length} in ${sectionText}: ${item.identity.chapterText}`,
          false,
          operationId,
        );

        const link = await getChapterDispensaForEpub(item.identity, operationId);
        ensureExportNotCancelled(operationId);

        if (!link) {
          continue;
        }

        materials.push({
          chapter: item.chapter,
          section: item.identity.sectionText,
          chapterTitle: item.identity.chapterText,
          url: link.href,
          order: item.order,
          lessonNumber: item.lessonNumber,
          cacheKey: courseCode && item.lessonNumber
            ? rememberMaterial(courseCode, item, link.href, "visual-recovery") || null
            : null,
          fromCache: false,
        });

        const missingIndex = missing.indexOf(item);
        if (missingIndex >= 0) {
          missing.splice(missingIndex, 1);
        }

        log("EPUB recovery: Dispensa recovered:", item.chapter);
        await exportSleep(EPUB_CHAPTER_PACING_MS, operationId);
      }
    }

    materials.sort((first, second) => (first.order ?? 0) - (second.order ?? 0));
  }

  async function recoverMissingPdfDispense(materials, missing, operationId) {
    const retryable = missing.filter((item) => item.identity);
    const courseCode = courseCodeFromUrl();

    for (let index = 0; index < retryable.length; index++) {
      ensureExportNotCancelled(operationId);
      const item = retryable[index];
      setExportCollectionStatus(
        t`Recupero PDF ${index + 1}/${retryable.length}: ${item.identity.chapterText}`,
        false,
        operationId,
      );

      const opened = await openChapter(item.identity, false, operationId);
      const link = opened
        ? await waitForChapterDispensa(
            item.identity,
            WAIT_MS,
            operationId,
          )
        : null;

      ensureExportNotCancelled(operationId);
      if (!link || link === MATERIAL_LINK_ABSENT) {
        log("PDF recovery: Dispensa still unavailable:", item.chapter);
        continue;
      }

      materials.push({
        chapter: item.chapter,
        section: item.identity.sectionText,
        chapterTitle: item.identity.chapterText,
        url: link.href,
        order: item.order,
        lessonNumber: item.lessonNumber,
        cacheKey: courseCode && item.lessonNumber
          ? rememberMaterial(courseCode, item, link.href, "visual-recovery") || null
          : null,
        fromCache: false,
      });

      const missingIndex = missing.indexOf(item);
      if (missingIndex >= 0) missing.splice(missingIndex, 1);
      log("PDF recovery: Dispensa recovered:", item.chapter);
    }

    materials.sort((first, second) => (first.order ?? 0) - (second.order ?? 0));
  }

  function exportCollectionToast() {
    return window.StudyWingNotifications;
  }

  function setExportCollectionStatus(
    message,
    isError = false,
    operationId = null,
  ) {
    const notifications = exportCollectionToast();
    const key = `export:${operationId || activeExportOperationId || "current"}`;
    lastExportNotification = { message, isError, key };
    notifications?.show({ message, type: isError ? "error" : "info", key, progress: true });
    window.postMessage(
      { type: "PEGASO_EXPORT_COLLECTION_STATUS", operationId, message },
      "*",
    );
  }

  function removeExportCollectionToastAfter(message, delayMs) {
    if (lastExportNotification?.message !== message) return;
    window.StudyWingNotifications?.show({
      message,
      type: lastExportNotification.isError ? "error" : "success",
      key: lastExportNotification.key,
      terminal: true,
      durationMs: delayMs,
    });
  }

  function hasRequiredLessonData(response, requiredData) {
    if (response.data?.dataAvailable !== true) return false;
    if (requiredData === "material") return Boolean(response.data.material);
    if (requiredData === "test") return Boolean(response.data.test);
    if (requiredData === "objective") return Boolean(response.data.objective);
    if (requiredData === "playback") {
      return response.data.playbackDataComplete === true;
    }
    return true;
  }

  function lessonApiCacheKey(courseCode, lessonNumber) {
    return `${courseCode}:${Number(lessonNumber)}`;
  }

  function rememberLessonResponse(
    courseCode,
    lessonNumber,
    response,
    routeIdentity = null,
    preserveConflictingCache = false,
  ) {
    if (!response.ok || response.data?.dataAvailable !== true) return;

    const key = lessonApiCacheKey(courseCode, lessonNumber);
    const storedPrevious = lessonApiCache.get(key) || {};
    const routeKey = courseProgressRouteKey(courseCode, routeIdentity);
    if (
      preserveConflictingCache &&
      routeKey &&
      storedPrevious.routeKey &&
      storedPrevious.routeKey !== routeKey
    ) {
      rememberCourseProgressSnapshot(
        courseCode,
        lessonNumber,
        response.data.progressItems,
        response.data.progressDataComplete === true,
        routeIdentity,
      );
      return;
    }
    const sameRoute =
      !routeKey ||
      !storedPrevious.routeKey ||
      storedPrevious.routeKey === routeKey;
    const previous = sameRoute ? storedPrevious : {};
    const cacheActivity = (activity, previousActivity) => {
      if (!activity) return null;
      const lpId = Number(activity.lp_id);
      const lpItemId = Number(activity.lp_item_id);
      const sameActivity =
        previousActivity?.lpId === lpId &&
        previousActivity?.lpItemId === lpItemId;
      const percentage = Math.max(
        Number(activity.percentage) || 0,
        sameActivity ? Number(previousActivity.percentage) || 0 : 0,
      );
      return {
        id: Number(activity.id) || previousActivity?.id || null,
        lpId,
        lpItemId,
        testImported: Number(activity.testImported) === 1
          ? 1
          : previousActivity?.testImported || 0,
        testEmpty: Number(activity.testEmpty) === 1
          ? 1
          : previousActivity?.testEmpty || 0,
        percentage,
        completed: percentage >= 100 || (sameActivity && previousActivity.completed === true),
        title: activity.title || previousActivity?.title || null,
      };
    };
    const objective = response.data.objective
      ? cacheActivity(response.data.objective, previous.objective)
      : previous.objective || null;
    const test = response.data.test
      ? cacheActivity(response.data.test, previous.test)
      : previous.test || null;
    const responseVideos = Array.isArray(response.data.playbackItems)
      ? response.data.playbackItems.map((item) => {
          const lpItemId = Number(item.lp_item_id) || null;
          const previousItem = previous.videos?.find(
            (candidate) => candidate.lp_item_id === lpItemId,
          );
          return {
            contentType: item.contentType,
            lp_item_id: lpItemId,
            lp_id: Number(item.lp_id) || null,
            previous_item_id: Number.isFinite(Number(item.previous_item_id))
              ? Number(item.previous_item_id)
              : null,
            next_item_id: Number.isFinite(Number(item.next_item_id))
              ? Number(item.next_item_id)
              : null,
            percentage: Math.max(
              Number(item.percentage) || 0,
              Number(previousItem?.percentage) || 0,
            ),
            paragNumber: Number(item.paragNumber) || null,
            title: item.title || previousItem?.title || null,
          };
        })
      : [];
    const playbackDataComplete =
      response.data.playbackDataComplete === true ||
      previous.playbackDataComplete === true;
    const videos = response.data.playbackDataComplete === true || !previous.videos?.length
      ? responseVideos
      : previous.videos;
    const responseProgressItems = normalizedProgressItems(response.data.progressItems);
    const previousProgressByKey = new Map(
      (previous.progressItems || []).map((item) => [progressItemKey(item), item]),
    );
    const progressItems = response.data.progressDataComplete === true
      ? responseProgressItems.map((item) => {
          const old = previousProgressByKey.get(progressItemKey(item));
          return old
            ? { ...item, percentage: Math.max(old.percentage, item.percentage) }
            : item;
        })
      : previous.progressItems || [];
    const progressDataComplete =
      response.data.progressDataComplete === true || previous.progressDataComplete === true;
    const nextEntry = {
      dataAvailable: true,
      objective,
      videos,
      playbackDataComplete,
      test,
      progressItems,
      progressDataComplete,
      routeKey,
      fetchedAt: Date.now(),
    };
    storeAcademicEntry(lessonApiCache, key, nextEntry);
    rememberCourseProgressSnapshot(
      courseCode,
      lessonNumber,
      progressItems,
      progressDataComplete,
      routeIdentity,
    );
  }

  function cachedLessonResponse(
    courseCode,
    lessonNumber,
    requiredData,
    allowStaleMutableData = false,
  ) {
    const entry = lessonApiCache.get(lessonApiCacheKey(courseCode, lessonNumber));
    if (entry?.dataAvailable !== true) return null;
    const fresh = Date.now() - Number(entry.fetchedAt || 0) <= API_LESSON_CACHE_FRESH_MS;
    if (!allowStaleMutableData) {
      if (requiredData === "data" && !fresh) return null;
      if (requiredData === "playback" && !fresh) return null;
      if (requiredData === "test" && !fresh && entry.test?.completed !== true) return null;
      if (requiredData === "objective" && !fresh && entry.objective?.completed !== true) return null;
    }
    const activityPayload = (activity) => activity ? {
      id: activity.id,
      lp_item_id: activity.lpItemId,
      lp_id: activity.lpId,
      testImported: activity.testImported || 0,
      testEmpty: activity.testEmpty || 0,
      percentage: activity.completed ? 100 : activity.percentage,
      title: activity.title,
    } : null;
    const response = {
      ok: true,
      cached: true,
      data: {
        dataAvailable: true,
        objective: activityPayload(entry.objective),
        test: activityPayload(entry.test),
        playbackItems: entry.videos || [],
        playbackDataComplete: entry.playbackDataComplete === true,
        progressItems: entry.progressItems || [],
        progressDataComplete: entry.progressDataComplete === true,
      },
    };
    return hasRequiredLessonData(response, requiredData) ? response : null;
  }

  function cachedCompletedTest(courseCode, lessonNumber) {
    const entry = lessonApiCache.get(
      lessonApiCacheKey(courseCode, lessonNumber),
    );
    return entry?.test?.completed === true ? entry.test : null;
  }

  function cachedCompletedObjective(courseCode, lessonNumber) {
    const entry = lessonApiCache.get(lessonApiCacheKey(courseCode, lessonNumber));
    return entry?.objective?.completed === true ? entry.objective : null;
  }

  function markCachedTestCompleted(
    courseCode,
    lessonNumber,
    lpId,
    lpItemId,
  ) {
    const key = lessonApiCacheKey(courseCode, lessonNumber);
    const previous = lessonApiCache.get(key) || {};
    const progressItems = (previous.progressItems || []).map((item) =>
      item.contentType === "test" && item.lpItemId === Number(lpItemId)
        ? { ...item, percentage: 100 }
        : item,
    );
    markKnownCourseProgressActivity(
      courseCode,
      lessonNumber,
      "test",
      lpItemId,
      100,
    );
    storeAcademicEntry(lessonApiCache, key, {
      ...previous,
      test: {
        id: previous.test?.id || null,
        lpId: Number(lpId),
        lpItemId: Number(lpItemId),
        testImported: previous.test?.testImported || 0,
        testEmpty: previous.test?.testEmpty || 0,
        percentage: 100,
        completed: true,
        title: previous.test?.title || null,
      },
      progressItems,
      fetchedAt: Date.now(),
    });
  }

  function markCachedObjectiveCompleted(courseCode, lessonNumber, lpId, lpItemId) {
    const key = lessonApiCacheKey(courseCode, lessonNumber);
    const previous = lessonApiCache.get(key) || {};
    const progressItems = (previous.progressItems || []).map((item) =>
      item.contentType === "intro" && item.lpItemId === Number(lpItemId)
        ? { ...item, percentage: 100 }
        : item,
    );
    markKnownCourseProgressActivity(
      courseCode,
      lessonNumber,
      "intro",
      lpItemId,
      100,
    );
    storeAcademicEntry(lessonApiCache, key, {
      ...previous,
      objective: {
        lpId: Number(lpId),
        lpItemId: Number(lpItemId),
        percentage: 100,
        completed: true,
        title: previous.objective?.title || "Obiettivi",
      },
      progressItems,
      fetchedAt: Date.now(),
    });
  }

  async function completeTestViaApi(courseCode, lessonNumber, test) {
    const completed = await turboApiRequest("complete", {
      courseCode,
      lpItemId: test.lp_item_id,
      lpId: test.lp_id,
    });

    if (completed.ok && completed.data?.completed === true) {
      markCachedTestCompleted(
        courseCode,
        lessonNumber,
        test.lp_id,
        test.lp_item_id,
      );
    }

    return completed;
  }

  async function completeObjectiveViaApi(courseCode, lessonNumber, objective) {
    const completed = await turboApiRequest("complete", {
      courseCode,
      lpItemId: objective.lp_item_id,
      lpId: objective.lp_id,
    });
    if (completed.ok && completed.data?.completed === true) {
      markCachedObjectiveCompleted(
        courseCode,
        lessonNumber,
        objective.lp_id,
        objective.lp_item_id,
      );
    }
    return completed;
  }

  async function requestLessonWithRetry(
    courseCode,
    lessonNumber,
    requiredData = "data",
    onRetry = null,
    exportOperationId = null,
    lessonLpId = lessonNumber,
    allowStaleMutableCache = false,
    lessonParagraphId = lessonLpId,
    forceFresh = false,
  ) {
    const cachedResponse = forceFresh || requiredData === "material" ? null : cachedLessonResponse(
      courseCode,
      lessonNumber,
      requiredData,
      allowStaleMutableCache,
    );
    if (cachedResponse) return cachedResponse;

    let response = null;
    for (
      let attempt = 0;
      attempt <= API_LESSON_RETRY_DELAYS_MS.length;
      attempt++
    ) {
      if (exportOperationId) ensureExportNotCancelled(exportOperationId);
      if (attempt === 0) {
        log("Detailed lesson API route:", {
          displayOrder: lessonNumber,
          lpId: lessonLpId,
          paragraphId: lessonParagraphId,
          requiredData,
        });
      }
      response = await turboApiRequest("lesson", {
        courseCode,
        lessonNumber,
        lpId: lessonLpId,
        paragraphId: lessonParagraphId,
        includeMaterial: requiredData === "material" && Boolean(exportOperationId),
      });
      if (exportOperationId) ensureExportNotCancelled(exportOperationId);
      if (!response.ok) return response;

      rememberLessonResponse(courseCode, lessonNumber, response, {
        lpId: lessonLpId,
        paragraphId: lessonParagraphId,
      });

      if (hasRequiredLessonData(response, requiredData)) return response;

      if (attempt === API_LESSON_RETRY_DELAYS_MS.length) break;
      const delay = API_LESSON_RETRY_DELAYS_MS[attempt];
      log(
        `API lesson data incomplete for module ${lessonNumber}; ` +
          `retry ${attempt + 1}/${API_LESSON_RETRY_DELAYS_MS.length} in ${delay}ms.`,
      );
      onRetry?.(attempt + 1, API_LESSON_RETRY_DELAYS_MS.length, delay);
      if (exportOperationId) await exportSleep(delay, exportOperationId);
      else await sleep(delay);
    }

    return { ok: false, error: "LESSON_DATA_INCOMPLETE" };
  }

  async function apiCourseOutline(
    initialSections,
    onSection = null,
    exportOperationId = null,
    shouldCancel = null,
  ) {
    const outline = [];
    for (
      let sectionIndex = 0;
      sectionIndex < initialSections.length;
      sectionIndex++
    ) {
      if (exportOperationId) ensureExportNotCancelled(exportOperationId);
      if (shouldCancel?.()) return null;
      const sectionText = initialSections[sectionIndex];
      onSection?.(sectionText, sectionIndex, initialSections.length);
      if (!(await openSection(sectionText, exportOperationId))) return null;
      if (shouldCancel?.()) return null;
      const readChapters = () => {
        const rendered = chapters()
          .filter((chapter) => chapter.sectionText === sectionText)
          .map(chapterIdentity);
        return rendered.length ? rendered : null;
      };
      const sectionChapters = exportOperationId
        ? await waitForExport(readChapters, WAIT_MS, exportOperationId)
        : await waitFor(readChapters);
      if (!sectionChapters) return null;
      for (
        let chapterIndex = 0;
        chapterIndex < sectionChapters.length;
        chapterIndex++
      ) {
        outline.push({
          identity: sectionChapters[chapterIndex],
          sectionIndex,
          sectionCount: initialSections.length,
          chapterIndex,
          chapterCount: sectionChapters.length,
          order: outline.length,
          lessonNumber: outline.length + 1,
        });
      }
    }
    return outline.length ? outline : null;
  }

  async function apiMaterialOutline(courseCode, initialSections, operationId) {
    const sectionSignature = initialSections.join("\u001f");
    const cached = materialOutlineCache.get(courseCode);

    if (cached?.sectionSignature === sectionSignature && cached.outline?.length &&
        Date.now() - cached.fetchedAt <= API_LESSON_CACHE_FRESH_MS) {
      setExportCollectionStatus(
        t`Struttura del corso recuperata dalla cache: ${cached.outline.length} dispense.`,
        false,
        operationId,
      );
      return cached.outline;
    }

    const outline = await apiCourseOutline(
      initialSections,
      (sectionText, sectionIndex, sectionCount) =>
        setExportCollectionStatus(
          t`Preparazione API: lettura sezione ${sectionIndex + 1}/${sectionCount}: ${sectionText}`,
          false,
          operationId,
        ),
      operationId,
    );

    ensureExportNotCancelled(operationId);
    if (outline?.length) {
      storeAcademicEntry(materialOutlineCache, courseCode, { sectionSignature, outline, fetchedAt: Date.now() }, 4);
    }

    return outline;
  }

  function courseIndexRouteMap(courseIndex, outline) {
    const entries = Array.isArray(courseIndex) ? courseIndex : [];
    const availableIndexes = new Set(entries.map((_, index) => index));
    const routes = new Map();

    for (const outlineEntry of outline || []) {
      const chapterLabel = normalizedText(outlineEntry?.identity?.chapterText);
      const expectedTitle = chapterLabel
        .replace(/^\d+\s*-\s+/, "")
        .toLocaleLowerCase("it");
      const titleMatches = [...availableIndexes].filter((index) =>
        expectedTitle &&
        normalizedText(entries[index]?.title)
          .replace(/^\d+\s*-\s+/, "")
          .toLocaleLowerCase("it") === expectedTitle,
      );
      let selectedIndex = titleMatches.length === 1 ? titleMatches[0] : null;

      if (selectedIndex === null) {
        const labelNumber = Number(chapterLabel.match(/^(\d+)\s*-\s+/)?.[1]);
        const expectedOrder = Number.isInteger(labelNumber) && labelNumber > 0
          ? labelNumber
          : outlineEntry.lessonNumber;
        const orderMatches = [...availableIndexes].filter(
          (index) => entries[index]?.displayOrder === expectedOrder,
        );
        if (orderMatches.length === 1) selectedIndex = orderMatches[0];
      }

      if (selectedIndex === null) continue;
      availableIndexes.delete(selectedIndex);
      routes.set(outlineEntry.lessonNumber, entries[selectedIndex]);
    }

    return routes;
  }

  function playbackCourseRouteMap(courseIndex, outline) {
    const routes = courseIndexRouteMap(courseIndex, outline);
    const titleKey = (value) => normalizedText(value)
      .replace(/^\d+\s*-\s*/, "")
      .toLocaleLowerCase("it");

    // A matching course-wide order is stronger than a display_order, which
    // can restart at 1 in each folder. Use it only when every title agrees.
    const ordered = [...(courseIndex || [])].sort(
      (first, second) => first.masterOrder - second.masterOrder,
    );
    if (ordered.length === outline.length && ordered.every((route, index) =>
      Number.isInteger(route.masterOrder) && route.masterOrder === index &&
      titleKey(route.title) &&
      titleKey(route.title) === titleKey(outline[index].identity.chapterText),
    )) {
      return new Map(outline.map((entry, index) => [entry.lessonNumber, ordered[index]]));
    }

    // Otherwise use only unambiguous title/number matches. A stale label
    // must never make us skip a genuinely unfinished chapter as "100%".
    for (const entry of outline) {
      const route = routes.get(entry.lessonNumber);
      if (route && titleKey(route.title) &&
          titleKey(route.title) !== titleKey(entry.identity.chapterText)) {
        routes.delete(entry.lessonNumber);
      }
    }
    return routes;
  }

  // Display numbers are local labels, never chapter identities.
  function testRouteKey(route) {
    return [route.folderId, route.lpId, route.id].join(":");
  }

  async function recoverCourseTestOutline(initialSections, initialOutline, courseIndex, operationId) {
    if (!courseIndex?.length) throw new Error(t`Indice master dei test non disponibile`);
    const routes = [...courseIndex].sort((a, b) => a.masterOrder - b.masterOrder);
    const seen = new Set();
    for (const route of routes) {
      if (![route.lpId, route.id].every(value => Number.isInteger(value) && value > 0) ||
          !Number.isInteger(route.folderId) || route.folderId < 0 ||
          !Number.isInteger(route.masterOrder) || seen.has(testRouteKey(route))) {
        throw new Error(t`Identità dei capitoli ambigua nell’indice master`);
      }
      seen.add(testRouteKey(route));
    }
    const titleKey = value => normalizedText(value).replace(/^\d+\s*-\s+/, "").toLocaleLowerCase("it");
    const folderSections = new Map();
    // Only unambiguous title matches establish folder-to-section membership.
    for (const entry of initialOutline) {
      const matches = routes.filter(route => titleKey(route.title) === titleKey(entry.identity.chapterText));
      if (matches.length !== 1) continue;
      const folder = matches[0].folderId;
      if (!folderSections.has(folder)) folderSections.set(folder, new Set());
      folderSections.get(folder).add(entry.identity.sectionText);
    }
    return routes.map((route, order) => {
      const sections = folderSections.get(route.folderId);
      const section = sections?.size === 1 ? [...sections][0] : null;
      const matches = initialOutline.filter(entry =>
        section && entry.identity.sectionText === section &&
        titleKey(entry.identity.chapterText) === titleKey(route.title));
      const entry = matches.length === 1 ? matches[0] : null;
      return {
        identity: {
          sectionText: section || (route.folderId > 0 ? `Modulo ${route.folderId}` : "Lezioni"),
          chapterText: entry?.identity.chapterText ||
            `${route.displayOrder} - ${normalizedText(route.title) || "Capitolo"}`,
        },
        route,
        chapterKey: testRouteKey(route),
        order,
        lessonNumber: order + 1,
      };
    });
  }

  async function requestExportTestLesson(courseCode, entry, operationId) {
    ensureExportNotCancelled(operationId);
    // Exact provider route, distinct from the playback cache's display index.
    const key = `export-test:${courseCode}:${entry.route.lpId}:${entry.route.id}`;
    const cached = lessonApiCache.get(key);
    if (cached && Date.now() - cached.fetchedAt <= API_LESSON_CACHE_FRESH_MS) {
      return { ok: true, data: { test: cached.test } };
    }
    let response;
    for (let attempt = 0; attempt <= API_LESSON_RETRY_DELAYS_MS.length; attempt++) {
      ensureExportNotCancelled(operationId);
      response = await turboApiRequest("lesson", {
        courseCode, lessonNumber: entry.lessonNumber,
        lpId: entry.route.lpId, paragraphId: entry.route.id,
      });
      ensureExportNotCancelled(operationId);
      if (response.ok && response.data?.test &&
          Number(response.data.test.lp_id) === entry.route.lpId) {
        storeAcademicEntry(lessonApiCache, key, { test: response.data.test, fetchedAt: Date.now() });
        return response;
      }
      if (response.error === "AUTH_UNAVAILABLE") return response;
      if (attempt < API_LESSON_RETRY_DELAYS_MS.length) {
        setExportCollectionStatus(t`Recupero test: ${entry.identity.chapterText}…`, false, operationId);
        await exportSleep(API_LESSON_RETRY_DELAYS_MS[attempt], operationId);
      }
    }
    return { ok: false, error: response?.error || "LESSON_DATA_INCOMPLETE" };
  }

  async function collectCourseMaterialsViaApi(
    format,
    initialSections,
    materials,
    missing,
    operationId,
  ) {
    const courseCode = courseCodeFromUrl();
    if (!courseCode) {
      log("API material collection unavailable: course code not found.");
      return false;
    }

    const outline = await apiMaterialOutline(
      courseCode,
      initialSections,
      operationId,
    );
    if (!outline) {
      log("API material collection unavailable: course outline not found.");
      return false;
    }

    const courseIndex = await getPlaybackCourseIndex(courseCode, {
      allowCollection: true,
      ignoreEnabled: true,
    });
    const routeByLessonNumber = courseIndexRouteMap(courseIndex, outline);
    const lessonRoute = (lessonNumber) => {
      const entry = routeByLessonNumber.get(lessonNumber);
      return {
        lpId: entry?.lpId || lessonNumber,
        paragraphId: entry?.id || lessonNumber,
      };
    };

    const cachedCount = outline.filter((entry) =>
      cachedMaterial(courseCode, entry),
    ).length;
    setExportCollectionStatus(
      cachedCount
        ? t`${cachedCount}/${outline.length} dispense già disponibili in cache.`
        : t`Verifica accesso API per ${outline.length} dispense…`,
      false,
      operationId,
    );
    const firstCached = cachedMaterial(courseCode, outline[0]);
    const firstLesson = firstCached
      ? { ok: true, data: { material: { url: firstCached.url } }, cached: true }
      : await requestLessonWithRetry(
          courseCode,
          1,
          "material",
          (attempt, total) =>
            setExportCollectionStatus(
              t`Risposta incompleta per ${outline[0].identity.chapterText}. Nuovo tentativo ${attempt}/${total}…`,
              false,
              operationId,
            ),
          operationId,
          lessonRoute(1).lpId,
          false,
          lessonRoute(1).paragraphId,
        );
    const apiAccessible =
      firstLesson.ok || firstLesson.error === "LESSON_DATA_INCOMPLETE";
    if (!apiAccessible) {
      log(
        "API material collection unavailable; using visual fallback:",
        firstLesson.error,
      );
      return false;
    }

    const apiMaterials = [];
    const apiMissing = [];
    log("API material collection started.", {
      courseCode,
      modules: outline.length,
      format,
    });

    for (let index = 0; index < outline.length; index++) {
      ensureExportNotCancelled(operationId);
      const entry = outline[index];
      const identity = entry.identity;
      const qualifiedChapter = `${identity.sectionText} — ${identity.chapterText}`;
      const cached = cachedMaterial(courseCode, entry);

      if (cached) {
        apiMaterials.push(cachedMaterialAsExport(courseCode, entry, cached));
        continue;
      }

      setExportCollectionStatus(
        t`Raccolta API ${index + 1}/${outline.length}: ${identity.chapterText}`,
        false,
        operationId,
      );

      const lesson =
        index === 0
          ? firstLesson
          : await requestLessonWithRetry(
              courseCode,
              entry.lessonNumber,
              "material",
              (attempt, total) =>
                setExportCollectionStatus(
                  t`Risposta incompleta per ${identity.chapterText}. Nuovo tentativo ${attempt}/${total}…`,
                  false,
                  operationId,
                ),
              operationId,
              lessonRoute(entry.lessonNumber).lpId,
              false,
              lessonRoute(entry.lessonNumber).paragraphId,
            );

      if (!lesson.ok) {
        log(
          `API material collection: module ${entry.lessonNumber} failed:`,
          lesson.error,
        );
        const failure = {
          chapter: qualifiedChapter,
          reason: t`Dati della dispensa non disponibili tramite API`,
        };
        failure.identity = identity;
        failure.order = entry.order;
        failure.lessonNumber = entry.lessonNumber;
        apiMissing.push(failure);
        rememberMaterialFailure(
          courseCode,
          entry,
          "error",
          lesson.error || failure.reason,
        );
        if (index + 1 < outline.length) {
          await exportSleep(API_MATERIAL_PACING_MS, operationId);
        }
        continue;
      }

      const material = lesson.data?.material;
      const materialUrl = validMaterialUrl(material?.url);
      if (!materialUrl) {
        const failure = {
          chapter: qualifiedChapter,
          reason: t`Dispensa non trovata`,
        };
        failure.identity = identity;
        failure.order = entry.order;
        failure.lessonNumber = entry.lessonNumber;
        apiMissing.push(failure);
        rememberMaterialFailure(
          courseCode,
          entry,
          "missing",
          failure.reason,
        );
        if (index + 1 < outline.length) {
          await exportSleep(API_MATERIAL_PACING_MS, operationId);
        }
        continue;
      }

      apiMaterials.push({
        chapter: qualifiedChapter,
        section: identity.sectionText,
        chapterTitle: identity.chapterText,
        url: materialUrl,
        order: entry.order,
        lessonNumber: entry.lessonNumber,
        cacheKey: rememberMaterial(courseCode, entry, materialUrl, "api") || null,
        fromCache: false,
      });
      if (index + 1 < outline.length) {
        await exportSleep(API_MATERIAL_PACING_MS, operationId);
      }
    }

    if (!apiMaterials.length) {
      log(
        "API material collection returned no usable PDF links; using visual fallback.",
      );
      return false;
    }

    materials.push(...apiMaterials);
    missing.push(...apiMissing);
    materials.sort((first, second) => (first.order ?? 0) - (second.order ?? 0));
    log("API material collection completed.", {
      total: outline.length,
      reused: cachedCount,
      requested: outline.length - cachedCount,
      ready: apiMaterials.length,
      missing: apiMissing.length,
    });
    return true;
  }

  async function collectCourseMaterials(requestedFormat, operationId) {
    const format = ["materials", "epub"].includes(requestedFormat)
      ? requestedFormat
      : "pdf";
    const collectionFormat = format === "materials" ? "epub" : format;
    const label = format === "materials" ? "dispense" : format.toUpperCase();
    if (collectingCourseMaterials) {
      setExportCollectionStatus(
        format === "materials"
          ? t`La raccolta delle dispense è già in esecuzione.`
          : t`La raccolta per il ${label} è già in esecuzione.`,
        true,
        operationId,
      );
      window.postMessage(
        { type: "PEGASO_EXPORT_COLLECTION_FAILED", operationId },
        "*",
      );
      return;
    }

    if (courseBatchRunning()) {
      setExportCollectionStatus(
        t`Interrompi l’operazione automatica prima di raccogliere le dispense.`,
        true,
        operationId,
      );
      window.postMessage(
        { type: "PEGASO_EXPORT_COLLECTION_FAILED", operationId },
        "*",
      );
      return;
    }

    if (window !== window.top) {
      return;
    }

    const initialSections = sections().map((section) => section.text);
    const collectionCourseTitle = courseTitle();

    if (initialSections.length === 0) {
      setExportCollectionStatus(
        t`Nessuna sezione trovata. Apri prima la pagina dei contenuti del corso.`,
        true,
        operationId,
      );
      window.postMessage(
        { type: "PEGASO_EXPORT_COLLECTION_FAILED", operationId },
        "*",
      );
      return;
    }

    collectingCourseMaterials = true;
    exportCancelRequested = false;
    activeExportOperationId = operationId;
    const materials = [];
    const missing = [];
    let chapterOrder = 0;
    const collectionCourseCode = courseCodeFromUrl();

    try {
      ensureExportNotCancelled(operationId);
      const apiHandled = await collectCourseMaterialsViaApi(
        collectionFormat,
        initialSections,
        materials,
        missing,
        operationId,
      );

      if (!apiHandled) {
        ensureExportNotCancelled(operationId);
        materials.length = 0;
        missing.length = 0;
        setExportCollectionStatus(
          t`API non disponibile. Avvio della raccolta visuale di sicurezza…`,
          false,
          operationId,
        );

        for (
          let sectionIndex = 0;
          sectionIndex < initialSections.length;
          sectionIndex++
        ) {
          ensureExportNotCancelled(operationId);
          const sectionText = initialSections[sectionIndex];
          setExportCollectionStatus(
            t`Apertura sezione ${sectionIndex + 1} di ${initialSections.length}: ${sectionText}`,
            false,
            operationId,
          );

          const sectionOpened =
            collectionFormat === "epub"
              ? await openSectionForEpub(sectionText, operationId)
              : await openSection(sectionText, operationId);

          if (!sectionOpened) {
            missing.push({
              chapter: sectionText,
              reason: t`Impossibile aprire la sezione`,
            });
            continue;
          }

          const sectionChapters = chapters()
            .filter((chapter) => chapter.sectionText === sectionText)
            .map(chapterIdentity);

          for (
            let chapterIndex = 0;
            chapterIndex < sectionChapters.length;
            chapterIndex++
          ) {
            ensureExportNotCancelled(operationId);
            const identity = sectionChapters[chapterIndex];
            const qualifiedChapter = `${identity.sectionText} — ${identity.chapterText}`;
            const materialOrder = chapterOrder++;
            const cacheEntry = {
              identity,
              order: materialOrder,
              lessonNumber: materialOrder + 1,
            };
            const cached = collectionCourseCode
              ? cachedMaterial(collectionCourseCode, cacheEntry)
              : null;

            if (cached) {
              materials.push(
                cachedMaterialAsExport(
                  collectionCourseCode,
                  cacheEntry,
                  cached,
                ),
              );
              continue;
            }

            setExportCollectionStatus(
              t`Sezione ${sectionIndex + 1}/${initialSections.length}, capitolo ${chapterIndex + 1}/${sectionChapters.length}: ${identity.chapterText}`,
              false,
              operationId,
            );

            let link = null;

            if (collectionFormat === "epub") {
              link = await getChapterDispensaForEpub(identity, operationId);
            } else {
              const opened = await openChapter(identity, false, operationId);

              if (!opened) {
                missing.push({
                  chapter: qualifiedChapter,
                  reason: t`Impossibile aprire il capitolo`,
                  identity,
                  order: materialOrder,
                  lessonNumber: cacheEntry.lessonNumber,
                });
                if (collectionCourseCode) {
                  rememberMaterialFailure(
                    collectionCourseCode,
                    cacheEntry,
                    "error",
                    t`Impossibile aprire il capitolo`,
                  );
                }
                continue;
              }

              link = await waitForChapterDispensa(
                identity,
                WAIT_MS,
                operationId,
              );
            }

            ensureExportNotCancelled(operationId);
            if (!link || link === MATERIAL_LINK_ABSENT) {
              const failure = {
                chapter: qualifiedChapter,
                reason: t`Dispensa non trovata`,
              };

              if (collectionFormat === "epub") {
                failure.identity = identity;
                failure.order = materialOrder;
              }

              failure.lessonNumber = cacheEntry.lessonNumber;
              if (collectionCourseCode) {
                rememberMaterialFailure(
                  collectionCourseCode,
                  cacheEntry,
                  "missing",
                  failure.reason,
                );
              }

              missing.push(failure);
              continue;
            }

            materials.push({
              chapter: qualifiedChapter,
              section: identity.sectionText,
              chapterTitle: identity.chapterText,
              url: link.href,
              order: materialOrder,
              lessonNumber: cacheEntry.lessonNumber,
              cacheKey: collectionCourseCode
                ? rememberMaterial(collectionCourseCode, cacheEntry, link.href, "visual") || null
                : null,
              fromCache: false,
            });

            if (collectionFormat === "epub") {
              await exportSleep(EPUB_CHAPTER_PACING_MS, operationId);
            }
          }
        }
      }

      if (
        apiHandled &&
        collectionFormat === "pdf" &&
        missing.some((item) => item.identity)
      ) {
        ensureExportNotCancelled(operationId);
        setExportCollectionStatus(
          t`Raccolta API completata: ${missing.filter((item) => item.identity).length} dispense da recuperare visivamente…`,
          false,
          operationId,
        );
        await recoverMissingPdfDispense(materials, missing, operationId);
      }

      if (collectionFormat === "epub" && missing.some((item) => item.identity)) {
        ensureExportNotCancelled(operationId);
        setExportCollectionStatus(
          t`Prima raccolta completata: ${missing.filter((item) => item.identity).length} dispense mancanti. Avvio del recupero…`,
          false,
          operationId,
        );
        await recoverMissingEpubDispense(materials, missing, operationId);
      }

      ensureExportNotCancelled(operationId);

      materials.sort(
        (first, second) => (first.order ?? 0) - (second.order ?? 0),
      );

      if (materials.length === 0) {
        const noMaterialsMessage = format === "materials"
          ? t`Nessuna dispensa trovata. L’esportazione non è stata avviata.`
          : t`Nessuna dispensa trovata. La creazione del ${label} non è stata avviata.`;
        setExportCollectionStatus(
          noMaterialsMessage,
          true,
          operationId,
        );
        window.postMessage(
          { type: "PEGASO_EXPORT_COLLECTION_FAILED", operationId },
          "*",
        );
        removeExportCollectionToastAfter(noMaterialsMessage, 15000);
        return;
      }

      setExportCollectionStatus(
        format === "materials"
          ? t`Raccolte ${materials.length} dispense. Apertura della scelta del formato…`
          : t`Raccolte ${materials.length} dispense. Apertura dello strumento ${label}…`,
        false,
        operationId,
      );

      window.postMessage(
        {
          type: "PEGASO_COURSE_MATERIALS_COLLECTED",
          format,
          operationId,
          payload: {
            courseTitle: collectionCourseTitle,
            materials,
            missing,
          },
        },
        "*",
      );

      removeExportCollectionToastAfter(
        format === "materials"
          ? t`Raccolte ${materials.length} dispense. Apertura della scelta del formato…`
          : t`Raccolte ${materials.length} dispense. Apertura dello strumento ${label}…`,
        8000,
      );
    } catch (error) {
      if (error?.name === "AbortError") {
        log(`Course ${label} collection cancelled by the user.`);
        const cancelledMessage = t`Raccolta ${label} annullata. Nessun file è stato creato.`;
        setExportCollectionStatus(
          cancelledMessage,
          false,
          operationId,
        );
        window.postMessage(
          { type: "PEGASO_EXPORT_COLLECTION_FAILED", operationId },
          "*",
        );
        removeExportCollectionToastAfter(cancelledMessage, 8000);
        return;
      }
      log(`Course ${label} collection failed:`, error);
      const failedMessage = t`Raccolta ${label} non riuscita: ${error?.message || t`Errore sconosciuto`}`;
      setExportCollectionStatus(
        failedMessage,
        true,
        operationId,
      );
      window.postMessage(
        { type: "PEGASO_EXPORT_COLLECTION_FAILED", operationId },
        "*",
      );
      removeExportCollectionToastAfter(failedMessage, 15000);
    } finally {
      collectingCourseMaterials = false;
      exportCancelRequested = false;
      activeExportOperationId = null;

      if (enabled) {
        resumeIfVideoAlreadyEnded();
      }
    }
  }

  function testSourceExpiry(source) {
    let expiresAt = Infinity;
    for (const question of source.questions) {
      for (const item of [question, ...(question.answers || [])]) {
        for (const image of item.images || []) {
          expiresAt = Math.min(expiresAt, cachedResourceExpiry(image.url) ?? 0);
        }
      }
    }
    return expiresAt;
  }

  function testSourceCacheKey(courseCode, lessonNumber, testId) {
    return `${courseCode}:${Number(lessonNumber)}:${Number(testId)}`;
  }

  function testSourceMatchesChapter(source, chapterTitle) {
    const expectedTitle = normalizedText(chapterTitle)
      .replace(/^\d+\s*-\s+/, "")
      .toLocaleLowerCase("it");
    const sourceTitles = [...new Set(
      (source?.questions || [])
        .map((question) => normalizedText(question?.lessonTitle)
          .replace(/^\d+\s*-\s+/, "")
          .toLocaleLowerCase("it"))
        .filter(Boolean),
    )];
    return !expectedTitle || !sourceTitles.length ||
      (sourceTitles.length === 1 && sourceTitles[0] === expectedTitle);
  }

  function testSourceMatchesExpectedTest(source, test, chapterTitle) {
    const expectedTestId = Number(test?.id);
    const receivedTestId = Number(source?.testId);
    if (
      Number.isInteger(expectedTestId) && expectedTestId > 0 &&
      Number.isInteger(receivedTestId) && receivedTestId > 0
    ) {
      return receivedTestId === expectedTestId;
    }
    return testSourceMatchesChapter(source, chapterTitle);
  }

  async function requestTestSourceWithRetry(
    courseCode,
    test,
    operationId,
    onRetry,
    expectedChapterTitle,
  ) {
    let response = null;
    for (let attempt = 0; attempt <= API_LESSON_RETRY_DELAYS_MS.length; attempt++) {
      ensureExportNotCancelled(operationId);
      response = await turboApiRequest("test-source", {
        courseCode,
        testId: test.id,
        lpId: test.lp_id,
        testImported: test.testImported,
      });
      ensureExportNotCancelled(operationId);
      if (response.ok && response.data?.questions?.length) {
        if (testSourceMatchesExpectedTest(response.data, test, expectedChapterTitle)) {
          return response;
        }
        response = {
          ok: false,
          error: "TEST_SOURCE_IDENTITY_MISMATCH",
          data: response.data,
        };
      }
      if (response.ok && Number(response.data?.testEmpty) === 1) return response;
      if (response.error === "AUTH_UNAVAILABLE" || attempt === API_LESSON_RETRY_DELAYS_MS.length) break;
      const delay = API_LESSON_RETRY_DELAYS_MS[attempt];
      onRetry?.(attempt + 1, API_LESSON_RETRY_DELAYS_MS.length);
      await exportSleep(delay, operationId);
    }
    return response || { ok:false, error:"TEST_SOURCE_UNAVAILABLE" };
  }

  async function collectCourseTests(operationId) {
    if (collectingCourseMaterials || courseBatchRunning() || window !== window.top) {
      setExportCollectionStatus(
        t`Un’altra operazione del corso è già in esecuzione.`,
        true,
        operationId,
      );
      window.postMessage({ type: "PEGASO_EXPORT_COLLECTION_FAILED", operationId }, "*");
      return;
    }

    const courseCode = courseCodeFromUrl();
    const initialSections = sections().map((section) => section.text);
    const collectionCourseTitle = courseTitle();
    if (!courseCode || !initialSections.length) {
      setExportCollectionStatus(
        t`Apri prima la pagina dei contenuti di un corso.`,
        true,
        operationId,
      );
      window.postMessage({ type: "PEGASO_EXPORT_COLLECTION_FAILED", operationId }, "*");
      return;
    }

    collectingCourseMaterials = true;
    exportCancelRequested = false;
    activeExportOperationId = operationId;
    const collected = [];
    const missing = [];

    try {
      let outline = await apiMaterialOutline(courseCode, initialSections, operationId);
      if (!outline?.length) throw new Error(t`Struttura del corso non disponibile`);

      const masterResponse = await turboApiRequest("outline", { courseCode });
      ensureExportNotCancelled(operationId);
      const courseIndex = masterResponse.ok ? masterResponse.data?.entries : null;
      outline = await recoverCourseTestOutline(
        initialSections,
        outline,
        courseIndex,
        operationId,
      );
      for (let index = 0; index < outline.length; index++) {
        ensureExportNotCancelled(operationId);
        const entry = outline[index];
        const route = entry.route;
        const qualifiedChapter = `${entry.identity.sectionText} — ${entry.identity.chapterText}`;
        setExportCollectionStatus(
          t`Raccolta test ${index + 1}/${outline.length}: ${entry.identity.chapterText}`,
          false,
          operationId,
        );

        const lesson = await requestExportTestLesson(courseCode, entry, operationId);
        if (!lesson.ok) {
          missing.push({ chapter: qualifiedChapter, reason: lesson.error || t`Dati del capitolo non disponibili` });
          continue;
        }

        const test = lesson.data?.test;
        if (!Number.isInteger(Number(test?.id)) || Number(test.id) < 1) {
          missing.push({ chapter: qualifiedChapter, reason: t`Test di autovalutazione non disponibile` });
          continue;
        }
        if (Number(test.testEmpty) === 1) {
          missing.push({ chapter: qualifiedChapter, reason: t`Test privo di domande` });
          continue;
        }

        const cacheKey = `${courseCode}:${entry.chapterKey}:${test.id}`;
        const cached = testSourceCache.get(cacheKey);
        let source = cached && Date.now() - cached.fetchedAt <= API_LESSON_CACHE_FRESH_MS &&
          cached.expiry > Date.now() + 30_000 ? cached.source : null;
        if (source && !testSourceMatchesExpectedTest(source, test, entry.identity.chapterText)) {
          testSourceCache.delete(cacheKey);
          source = null;
        }
        if (!source) {
          const response = await requestTestSourceWithRetry(
            courseCode,
            test,
            operationId,
            (attempt, total) => setExportCollectionStatus(
              t`Domande non disponibili per ${entry.identity.chapterText}. Nuovo tentativo ${attempt}/${total}…`,
              false,
              operationId,
            ),
            entry.identity.chapterText,
          );
          ensureExportNotCancelled(operationId);
          if (!response.ok || !response.data?.questions?.length) {
            missing.push({
              chapter: qualifiedChapter,
              reason: response.error === "TEST_SOURCE_IDENTITY_MISMATCH"
                ? t`Le domande ricevute non corrispondono al test richiesto`
                : response.error || t`Domande del test non disponibili`,
            });
            continue;
          }
          source = response.data;
          if (JSON.stringify(source).length <= 128 * 1024) {
            storeAcademicEntry(testSourceCache, cacheKey,
              { source, expiry: testSourceExpiry(source), fetchedAt: Date.now() }, 128);
          }
        }

        collected.push({
          chapter: qualifiedChapter,
          section: entry.identity.sectionText,
          chapterTitle: entry.identity.chapterText,
          lessonNumber: entry.lessonNumber,
          order: entry.order,
          testId: Number(test.id),
          questions: source.questions,
        });
        if (index + 1 < outline.length) {
          await exportSleep(TURBO_API_PACING_MS, operationId);
        }
      }

      ensureExportNotCancelled(operationId);
      if (!collected.length) {
        throw new Error(t`Nessun test con domande è stato trovato`);
      }
      collected.sort((first, second) => first.order - second.order);
      const completedMessage = t`Raccolti ${collected.length} test. Apertura dello strumento di esportazione…`;
      setExportCollectionStatus(completedMessage, false, operationId);
      window.postMessage({
        type: "PEGASO_COURSE_TESTS_COLLECTED",
        operationId,
        payload: { courseTitle: collectionCourseTitle, tests: collected, missing },
      }, "*");
      removeExportCollectionToastAfter(completedMessage, 5000);
    } catch (error) {
      const cancelled = error?.name === "AbortError";
      const terminalMessage = cancelled
        ? t`Raccolta dei test annullata. Nessun file è stato creato.`
        : t`Raccolta dei test non riuscita: ${error?.message || t`Errore sconosciuto`}`;
      setExportCollectionStatus(terminalMessage, !cancelled, operationId);
      window.postMessage({ type: "PEGASO_EXPORT_COLLECTION_FAILED", operationId }, "*");
      removeExportCollectionToastAfter(terminalMessage, cancelled ? 5000 : 15000);
    } finally {
      collectingCourseMaterials = false;
      exportCancelRequested = false;
      activeExportOperationId = null;
      if (enabled) resumeIfVideoAlreadyEnded();
    }
  }

  function getEndOfLessonTest(chapter) {
    if (!chapter?.span) {
      return null;
    }

    const chapterList = chapters();
    const chapterIndex = chapterList.findIndex(
      (candidate) => candidate.span === chapter.span,
    );

    if (chapterIndex < 0) {
      return null;
    }

    const nextChapter = chapterList[chapterIndex + 1] || null;
    const rows = [...document.querySelectorAll("div.border-t")];

    return (
      rows.find((row) => {
        const testIcon = row.querySelector("path#test");

        // Ensure this is the actual test row, not a parent container.
        if (!testIcon || testIcon.closest("div.border-t") !== row) {
          return false;
        }

        const afterCurrentChapter =
          chapter.span.compareDocumentPosition(row) &
          Node.DOCUMENT_POSITION_FOLLOWING;

        const beforeNextChapter =
          !nextChapter ||
          nextChapter.span.compareDocumentPosition(row) &
            Node.DOCUMENT_POSITION_PRECEDING;

        const executeButton = [...row.querySelectorAll("button")].find(
          (button) => button.textContent?.trim().toLowerCase() === "esegui",
        );

        return (
          Boolean(afterCurrentChapter) &&
          Boolean(beforeNextChapter) &&
          Boolean(executeButton)
        );
      }) || null
    );
  }

  function isEndOfLessonTestCompleted(row) {
    const testIcon = row?.querySelector("path#test");
    const fill = testIcon?.getAttribute("fill")?.trim().toUpperCase();

    log("Detected test icon color:", fill);

    return fill === "#2FA33D";
  }

  function isElementVisible(element) {
    if (!element?.isConnected || element.getClientRects().length === 0) {
      return false;
    }

    const style = window.getComputedStyle(element);

    return style.display !== "none" && style.visibility !== "hidden";
  }

  function buttonByText(text) {
    const expected = text.trim().toLowerCase();

    return (
      [...document.querySelectorAll("button")].find(
        (button) =>
          button.textContent?.trim().toLowerCase() === expected &&
          isElementVisible(button),
      ) || null
    );
  }

  function testAnswerGroups(visibleOnly = true) {
    return [...document.querySelectorAll("div.divide-y-2")].filter((group) => {
      const answers = [...group.children];

      return (
        (!visibleOnly || isElementVisible(group)) &&
        answers.length >= 2 &&
        answers[0]?.id === "0" &&
        answers.every((answer, index) => answer.id === String(index))
      );
    });
  }

  function answerGroupSignature(group) {
    return [...group.children]
      .map(
        (answer) =>
          `${answer.id}:${answer.textContent?.replace(/\s+/g, " ").trim() || ""}`,
      )
      .join("||");
  }

  function captureAnswerRender(groups = testAnswerGroups(false)) {
    return {
      groups,
      nodes: new Set(groups),
      signatures: new Map(
        groups.map((group) => [group, answerGroupSignature(group)]),
      ),
      signature: groups.map(answerGroupSignature).join("|||"),
    };
  }

  function currentAnswerGroups(previousRender) {
    const current = testAnswerGroups();

    if (!current.length || !previousRender.groups.length) {
      return current;
    }

    const sameOrderedNodes =
      current.length === previousRender.groups.length &&
      current.every((group, index) => group === previousRender.groups[index]);
    const currentSignature = current.map(answerGroupSignature).join("|||");

    /*
     * Vue can reuse the same nodes for the next test. In that case, changed
     * answer text proves that the current render replaced the previous one.
     */
    if (sameOrderedNodes && currentSignature !== previousRender.signature) {
      return current;
    }

    /*
     * During a route transition, UniPegaso can briefly keep the previous
     * test mounted while it adds the next one. Exclude every unchanged old
     * group so turbo mode cannot click stale answers.
     */
    return current.filter(
      (group) =>
        !previousRender.nodes.has(group) ||
        previousRender.signatures.get(group) !== answerGroupSignature(group),
    );
  }

  async function waitForFreshAnswerGroups(previousRender) {
    const start = Date.now();
    let stableKey = "";
    let stableSince = null;
    let stableGroups = null;

    while (Date.now() - start < WAIT_MS) {
      const groups = currentAnswerGroups(previousRender);
      const key = groups.map(answerGroupSignature).join("|||");

      if (!groups.length) {
        stableKey = "";
        stableSince = null;
        stableGroups = null;
      } else if (key !== stableKey || groups.length !== stableGroups?.length) {
        stableKey = key;
        stableSince = Date.now();
        stableGroups = groups;
      } else if (Date.now() - stableSince >= TEST_GROUPS_STABLE_MS) {
        return groups;
      }

      await sleep(100);
    }

    return null;
  }

  function isAnswerASelected(group) {
    const answerA = group?.children?.[0];

    if (!answerA) {
      return false;
    }

    if (answerA.classList.contains("bg-platform-active-color")) {
      return true;
    }

    const selectionIndicator = answerA.lastElementChild;
    const selectionPath = selectionIndicator?.querySelector("svg path");
    const fill = selectionPath?.getAttribute("fill")?.trim().toUpperCase();

    return fill === "#CF1D56";
  }

  async function selectAndVerifyAnswerA(
    previousRender,
    groupIndex,
    expectedGroupCount,
    mode,
  ) {
    for (let attempt = 1; attempt <= ANSWER_SELECTION_ATTEMPTS; attempt++) {
      if (!canContinueTestCompletion(mode)) {
        return false;
      }

      const groups = currentAnswerGroups(previousRender);
      const group =
        groups.length === expectedGroupCount ? groups[groupIndex] : null;
      const answerA = group?.children?.[0];

      if (!answerA) {
        await sleep(150);
        continue;
      }

      if (!isAnswerASelected(group)) {
        answerA.scrollIntoView({ block: "center", behavior: "instant" });
        answerA.click();
      }

      const selected = await waitFor(() => {
        const freshGroups = currentAnswerGroups(previousRender);
        const freshGroup =
          freshGroups.length === expectedGroupCount
            ? freshGroups[groupIndex]
            : null;

        return isAnswerASelected(freshGroup) ? true : null;
      }, ANSWER_SELECTION_TIMEOUT_MS);

      if (selected) {
        return true;
      }

      log(
        `Answer A was not registered for question ${groupIndex + 1}; retry ${attempt}/${ANSWER_SELECTION_ATTEMPTS}.`,
      );
    }

    return false;
  }

  function canContinueTestCompletion(mode) {
    return mode === "turbo"
      ? turboTestsRunning && !turboTestsCancelRequested
      : enabled && autoCompleteTests && !stopAtTests;
  }

  async function completeEndOfLessonTest(
    identity,
    testRow,
    mode = "automatic",
  ) {
    if (isEndOfLessonTestCompleted(testRow)) {
      log("End-of-lesson test is already completed. It will not be repeated.");
      return true;
    }

    const executeButton = [...testRow.querySelectorAll("button")].find(
      (button) => button.textContent?.trim().toLowerCase() === "esegui",
    );

    if (!executeButton) {
      log("Could not find the Esegui button for the pending test.");
      return false;
    }

    const previousRender = captureAnswerRender();

    log("Opening pending end-of-lesson test.");
    executeButton.scrollIntoView({ block: "center", behavior: "smooth" });
    executeButton.click();

    const groups = await waitForFreshAnswerGroups(previousRender);

    if (!groups) {
      log("Fresh test questions were not rendered before timeout.");
      return false;
    }

    log("Selecting answer A for", groups.length, "questions.");

    for (let index = 0; index < groups.length; index++) {
      if (!canContinueTestCompletion(mode)) {
        log("Automatic test completion was cancelled from the popup.");
        return false;
      }

      const selected = await selectAndVerifyAnswerA(
        previousRender,
        index,
        groups.length,
        mode,
      );

      if (!selected) {
        log(`Could not safely select answer A for question ${index + 1}.`);
        return false;
      }
    }

    const verifiedGroups = currentAnswerGroups(previousRender);
    const everyAnswerSelected =
      verifiedGroups.length === groups.length &&
      verifiedGroups.every(isAnswerASelected);

    if (!everyAnswerSelected) {
      log("At least one answer was not selected after verification.");
      return false;
    }

    log("Answer A selection verified for every question.");

    const submitButton = await waitFor(() => buttonByText("Invia"));

    if (!submitButton) {
      log("Invia did not appear after answering every question.");
      return false;
    }

    log("Submitting end-of-lesson test.");
    submitButton.scrollIntoView({ block: "center", behavior: "smooth" });
    submitButton.click();

    const submitted = await waitFor(() => buttonByText("Ripeti"));

    if (!submitted) {
      log("Test submission was not confirmed by the Ripeti button.");
      return false;
    }

    const registered = await waitFor(() => {
      const freshChapter = findChapter(identity);
      const freshTest = getEndOfLessonTest(freshChapter);

      return isEndOfLessonTestCompleted(freshTest) ? true : null;
    });

    if (!registered) {
      log(
        "Test was submitted, but its green completion state was not registered.",
      );
      return false;
    }

    log("End-of-lesson test completed and registered as green.");
    const progressCourseCode = courseCodeFromUrl();
    const progressLessonNumber = lessonNumberFromUrl();
    const progressEntry = progressCourseCode && progressLessonNumber
      ? lessonApiCache.get(lessonApiCacheKey(progressCourseCode, progressLessonNumber))
      : null;
    if (progressEntry?.test?.lpId && progressEntry.test.lpItemId) {
      markCachedTestCompleted(
        progressCourseCode,
        progressLessonNumber,
        progressEntry.test.lpId,
        progressEntry.test.lpItemId,
      );
    }
    await sleep(TEST_COMPLETION_SETTLE_MS);
    return true;
  }

  async function completeEndOfLessonTestViaApi(
    identity,
    requestedLessonNumber = null,
    knownTest = null,
    requestedLessonLpId = null,
    requestedParagraphId = null,
  ) {
    const courseCode = courseCodeFromUrl();
    const requestedNumber = Number(requestedLessonNumber);
    const lessonNumber =
      Number.isInteger(requestedNumber) && requestedNumber > 0
        ? requestedNumber
        : lessonNumberFromUrl();
    const courseIndex = courseCode
      ? await getPlaybackCourseIndex(courseCode)
      : null;
    const indexedChapter = courseIndex?.find(
      (entry) => entry.displayOrder === lessonNumber,
    );
    const requestedLpId = Number(requestedLessonLpId);
    const lessonLpId =
      Number.isInteger(requestedLpId) && requestedLpId > 0
        ? requestedLpId
        : indexedChapter?.lpId || lessonNumber;
    const requestedParagraph = Number(requestedParagraphId);
    const lessonParagraphId =
      Number.isInteger(requestedParagraph) && requestedParagraph > 0
        ? requestedParagraph
        : indexedChapter?.id || lessonNumber;

    if (!courseCode || !lessonNumber) {
      log(
        "Autoplay API unavailable: course or module number not found in the current URL.",
      );
      return false;
    }

    if (!canContinueTestCompletion("automatic")) return false;

    let test = knownTest;
    if (!test) {
      const lesson = await requestLessonWithRetry(
        courseCode,
        lessonNumber,
        "test",
        null,
        null,
        lessonLpId,
        false,
        lessonParagraphId,
      );

      if (!canContinueTestCompletion("automatic")) {
        log("Autoplay API test completion was cancelled before submission.");
        return false;
      }

      if (!lesson.ok) {
        log(
          "Autoplay API could not read the end-of-lesson test; using the visual fallback:",
          lesson.error,
        );
        return false;
      }

      test = lesson.data?.test;
    }

    if (Number(test?.percentage) >= 100) {
      log("Autoplay API: end-of-lesson test is already completed:", identity);
      return true;
    }

    const completed = await completeTestViaApi(
      courseCode,
      lessonNumber,
      test,
    );

    if (!completed.ok || completed.data?.completed !== true) {
      log(
        "Autoplay API test completion failed; using the visual fallback:",
        completed.error,
      );
      return false;
    }

    log("Autoplay API: end-of-lesson test completed.", {
      lessonNumber,
      lpId: test.lp_id,
      lpItemId: test.lp_item_id,
    });

    if (!canContinueTestCompletion("automatic")) {
      log(
        "Autoplay API completed the test, but automatic progression is now paused.",
      );
      return false;
    }

    await sleep(TEST_COMPLETION_SETTLE_MS);
    return true;
  }

  async function completeAutomaticEndOfLessonTest(
    identity,
    testRow,
    requestedLessonNumber = null,
    requestedLessonLpId = null,
    requestedParagraphId = null,
  ) {
    if (
      await completeEndOfLessonTestViaApi(
        identity,
        requestedLessonNumber,
        null,
        requestedLessonLpId,
        requestedParagraphId,
      )
    ) {
      return true;
    }
    if (!canContinueTestCompletion("automatic")) return false;

    await sleep(TURBO_API_PACING_MS);
    const freshTest = getEndOfLessonTest(findChapter(identity)) || testRow;
    if (!freshTest) {
      log("Visual test completion fallback unavailable: test row not found.");
      return false;
    }
    log("Using visual test completion fallback:", identity);
    return completeEndOfLessonTest(identity, freshTest, "automatic");
  }

  function turboTestToast() {
    return window.StudyWingNotifications;
  }

  function setTurboTestStatus(status) {
    const normalized = {
      running: status.running === true,
      stopping: status.stopping === true,
      outcome: ["success", "cancelled", "error"].includes(status.outcome) ? status.outcome : null,
      message: status.message || "",
    };
    const notifications = turboTestToast();
    const key = `turbo:${turboOperationId || "current"}`;
    notifications?.show({
      message: normalized.message,
      type: status.error ? "error" : normalized.running ? "info" : "success",
      key,
      progress: normalized.running,
      terminal: !normalized.running,
    });

    window.postMessage(
      {
        type: "PEGASO_TURBO_TESTS_STATUS",
        operationId: turboOperationId,
        status: normalized,
      },
      "*",
    );

  }

  function setObjectivesStatus(status) {
    const normalized = {
      running: status.running === true,
      stopping: status.stopping === true,
      outcome: ["success", "cancelled", "error"].includes(status.outcome) ? status.outcome : null,
      message: status.message || "",
    };
    const notifications = turboTestToast();
    const key = `objectives:${objectivesOperationId || "current"}`;
    notifications?.show({
      message: normalized.message,
      type: status.error ? "error" : normalized.running ? "info" : "success",
      key,
      progress: normalized.running,
      terminal: !normalized.running,
    });
    window.postMessage(
      {
        type: "PEGASO_OBJECTIVES_STATUS",
        operationId: objectivesOperationId,
        status: normalized,
      },
      "*",
    );
  }

  function courseCodeFromUrl() {
    const match = location.pathname.match(/\/videolezioni\/([^/?#]+)/i);
    if (!match) return null;
    try {
      const courseCode = decodeURIComponent(match[1]);
      return /^[A-Za-z0-9_-]{3,80}$/.test(courseCode) ? courseCode : null;
    } catch {
      return null;
    }
  }

  function lessonNumberFromUrl() {
    const match = location.pathname.match(
      /\/videolezioni\/[^/?#]+\/(\d+)(?:\/|$)/i,
    );
    if (!match) return null;
    const lessonNumber = Number(match[1]);
    return Number.isInteger(lessonNumber) && lessonNumber > 0
      ? lessonNumber
      : null;
  }

  function readPegasoCoursePercentage() {
    const candidates = [...document.querySelectorAll("div.percent")]
      .filter((element) =>
        element.querySelector("circle.circular-progress") &&
        element.querySelector(".number-container"),
      )
      .map((element) => {
        const match = String(element.textContent || "").trim().match(/^(\d{1,3})%$/);
        const rect = element.getBoundingClientRect();
        return match && rect.width > 0 && rect.height > 0
          ? Math.max(0, Math.min(100, Number(match[1])))
          : null;
      })
      .filter((value) => value !== null);
    return candidates.length === 1 ? candidates[0] : null;
  }

  function courseProgressRouteKey(courseCode, routeIdentity, items = null, lessonNumber = null) {
    const lpId = Number(routeIdentity?.lpId);
    const paragraphId = Number(routeIdentity?.paragraphId);
    if (
      Number.isInteger(lpId) && lpId > 0 &&
      Number.isInteger(paragraphId) && paragraphId > 0
    ) {
      return `${courseCode}:route:${lpId}:${paragraphId}`;
    }

    const itemLpIds = [...new Set(
      normalizedProgressItems(items)
        .map((item) => Number(item.lpId))
        .filter((value) => Number.isInteger(value) && value > 0),
    )];
    if (itemLpIds.length === 1) return `${courseCode}:lp:${itemLpIds[0]}`;

    const fallbackOrder = Number(lessonNumber);
    return Number.isInteger(fallbackOrder) && fallbackOrder > 0
      ? `${courseCode}:order:${fallbackOrder}`
      : null;
  }

  function courseProgressExpectedKeys(courseCode) {
    if (playbackCourseIndexCode !== courseCode || !playbackCourseIndex?.length) return null;
    const keys = playbackCourseIndex.map((entry) =>
      courseProgressRouteKey(courseCode, {
        lpId: entry.lpId,
        paragraphId: entry.id,
      }),
    );
    if (keys.some((key) => !key) || new Set(keys).size !== keys.length) return null;
    return keys;
  }

  function synchronizeCourseProgressOutline(state) {
    const expectedKeys = courseProgressExpectedKeys(state.courseCode);
    if (!expectedKeys) {
      if (!state.expectedKeys?.length) {
        state.chapterCount = Math.max(state.chapterCount, chapters().length);
      }
      return;
    }

    const signature = expectedKeys.join("\u001f");
    if (state.expectedSignature !== signature) {
      state.expectedKeys = expectedKeys;
      state.expectedSignature = signature;
      state.chapterCount = expectedKeys.length;
      state.sessionDelta = 0;
      state.exactPercent = null;
    }
  }

  function ensureCourseProgressState() {
    if (window !== window.top) return null;
    const courseCode = courseCodeFromUrl();
    if (!courseCode) return null;
    if (courseProgressState?.courseCode !== courseCode) {
      courseProgressChapters.clear();
      courseProgressState = {
        courseCode,
        baselinePercent: null,
        domPercent: null,
        sessionDelta: 0,
        exactPercent: null,
        chapterCount: 0,
        expectedKeys: null,
        expectedSignature: null,
      };
    }
    synchronizeCourseProgressOutline(courseProgressState);
    const domPercent = readPegasoCoursePercentage();
    if (domPercent !== null && courseProgressState.baselinePercent === null) {
      courseProgressState.baselinePercent = domPercent;
      courseProgressState.domPercent = domPercent;
    } else if (
      domPercent !== null &&
      courseProgressState.domPercent !== null &&
      domPercent !== courseProgressState.domPercent
    ) {
      courseProgressState.baselinePercent = domPercent;
      courseProgressState.domPercent = domPercent;
      courseProgressState.sessionDelta = 0;
      courseProgressState.exactPercent = null;
      log("Course progress rebased from Pegaso DOM:", `${domPercent}%`);
    }
    return courseProgressState;
  }

  function courseProgressVisiblePercent(state = courseProgressState) {
    const value = courseProgressComputedPercent(state);
    return value === null ? null : Math.floor(value + 1e-7);
  }

  function courseProgressComputedPercent(state = courseProgressState) {
    if (!state || state.baselinePercent === null) return null;
    const exactAvailable = state.exactPercent !== null && Number.isFinite(Number(state.exactPercent));
    const value = exactAvailable
      ? Number(state.exactPercent)
      : state.baselinePercent + Math.max(0, Number(state.sessionDelta) || 0);
    return Math.max(0, Math.min(100, value));
  }

  function autoplayThresholdReached() {
    if (!autoplayStopAt70Enabled || autoplayStopAt70Bypassed) return false;
    const percent = courseProgressComputedPercent(ensureCourseProgressState());
    return percent !== null && percent >= 70;
  }

  function publishCourseProgressStatus() {
    const state = ensureCourseProgressState();
    if (!state) return;
    const percent = courseProgressVisiblePercent(state);
    const exactAvailable = state.exactPercent !== null && Number.isFinite(Number(state.exactPercent));
    window.postMessage({
      type: "PEGASO_COURSE_PROGRESS_STATUS",
      status: {
        courseCode: state.courseCode,
        available: percent !== null && state.chapterCount > 0,
        percent,
        chapterCount: state.chapterCount,
        knownChapters: courseProgressChapters.size,
        exact: exactAvailable,
        updatedByStudyWing: exactAvailable || state.sessionDelta >= 1,
        message: exactAvailable
          ? "Calcolato sui dati completi del corso."
          : state.sessionDelta > 0
            ? "Aggiornato in tempo reale da PlumePilot."
            : `Sincronizzato con ${window.location.hostname.includes("mercatorum.multiversity.click") ? "Mercatorum" : window.location.hostname.includes("utsr.multiversity.click") ? "San Raffaele" : "Pegaso"}.`,
      },
    }, "*");
  }

  function scheduleCourseProgressInitialization(delayMs = 250) {
    if (window !== window.top) return;
    clearTimeout(courseProgressInitTimer);
    courseProgressInitTimer = setTimeout(() => {
      courseProgressInitTimer = null;
      ensureCourseProgressState();
      publishCourseProgressStatus();
    }, Math.max(0, Number(delayMs) || 0));
  }

  function normalizedProgressItems(items) {
    if (!Array.isArray(items)) return [];
    return items
      .filter((item) => ["intro", "video", "test"].includes(item?.contentType))
      .map((item, index) => ({
        contentType: item.contentType,
        lpItemId: Number(item.lp_item_id ?? item.lpItemId) || null,
        lpId: Number(item.lp_id ?? item.lpId) || null,
        percentage: Math.max(0, Math.min(100, Number(item.percentage) || 0)),
        paragNumber: Number(item.paragNumber) || null,
        title: item.title || null,
        fallbackKey: `${item.contentType}:${Number(item.paragNumber) || index}`,
      }));
  }

  function progressItemKey(item) {
    return item.lpItemId ? `${item.contentType}:${item.lpItemId}` : item.fallbackKey;
  }

  function submitChapterVideoSnapshot(routeKey, items) {
    if (!routeKey || !Array.isArray(items)) return;
    const videos = items
      .filter((item) => item?.contentType === "video" && item.lpItemId)
      .map((item) => ({ id: item.lpItemId, percentage: item.percentage }));
    if (!videos.length) return;
    window.postMessage({
      type: "STUDYWING_CHAPTER_VIDEOS_CLAIM_REQUEST",
      chapterKey: routeKey,
      videos,
    }, "*");
  }

  function maybeRecalculateExactCourseProgress() {
    const state = ensureCourseProgressState();
    if (!state?.expectedKeys?.length) return false;
    const models = [];
    for (const key of state.expectedKeys) {
      const model = courseProgressChapters.get(key);
      if (!model?.complete || !model.items.length) return false;
      models.push(model);
    }
    const candidate = models.reduce((courseTotal, model) => {
      const chapterPercentage = model.items.reduce(
        (total, item) => total + item.percentage,
        0,
      ) / model.items.length;
      return courseTotal + chapterPercentage;
    }, 0) / models.length;
    if (
      state.baselinePercent !== null &&
      Math.floor(candidate + 1e-7) < state.baselinePercent
    ) {
      state.exactPercent = null;
      log("Course progress exact calculation rejected because it is below Pegaso DOM:", {
        calculated: candidate,
        pegaso: state.baselinePercent,
      });
      return false;
    }
    state.exactPercent = candidate;
    return true;
  }

  function rememberCourseProgressSnapshot(
    courseCode,
    lessonNumber,
    items,
    complete,
    routeIdentity = null,
    presentationOnly = false,
  ) {
    if (!complete) return;
    const state = ensureCourseProgressState();
    if (!state || state.courseCode !== courseCode || !state.chapterCount) return;
    const normalized = normalizedProgressItems(items);
    if (!normalized.length) return;
    const key = courseProgressRouteKey(courseCode, routeIdentity, normalized, lessonNumber);
    if (!key) return;
    const stored = courseProgressChapters.get(key);
    if (presentationOnly && stored?.presentationOnly === false) return;
    const previous = stored?.presentationOnly === presentationOnly ? stored : null;
    const previousByKey = new Map(
      (previous?.items || []).map((item) => [progressItemKey(item), item]),
    );
    const merged = normalized.map((item) => {
      const old = previousByKey.get(progressItemKey(item));
      return old ? { ...item, percentage: Math.max(old.percentage, item.percentage) } : item;
    });
    if (!presentationOnly) submitChapterVideoSnapshot(key, normalized);
    if (previous?.complete && previous.items.length === merged.length) {
      const increase = merged.reduce((total, item) => {
        const old = previousByKey.get(progressItemKey(item));
        return total + Math.max(0, item.percentage - (old?.percentage || 0));
      }, 0);
      if (
        increase > 0 &&
        state.exactPercent === null &&
        state.expectedKeys?.includes(key)
      ) {
        state.sessionDelta += increase / (state.chapterCount * merged.length);
      }
    }
    storeAcademicEntry(courseProgressChapters, key, { complete: true, items: merged, presentationOnly });
    maybeRecalculateExactCourseProgress();
    publishCourseProgressStatus();
  }

  let completedLessonAchievementQueue = Promise.resolve();

  function outlineChapterProgressKeys(courseCode, outlineEntry, courseIndexEntry) {
    const keys = [];
    const canonical = courseProgressRouteKey(courseCode, {
      lpId: courseIndexEntry?.lpId,
      paragraphId: courseIndexEntry?.id,
    });
    if (canonical) keys.push(canonical);
    const lpId = Number(courseIndexEntry?.lpId);
    if (Number.isInteger(lpId) && lpId > 0) keys.push(`${courseCode}:lp:${lpId}`);
    const lessonNumber = Number(outlineEntry?.lessonNumber);
    if (Number.isInteger(lessonNumber) && lessonNumber > 0) {
      keys.push(`${courseCode}:order:${lessonNumber}`);
    }
    return [...new Set(keys)];
  }

  async function claimCompletedLessonIfEligible(courseCode, completedChapterKey) {
    const options = {
      ignoreEnabled: true,
      allowCollection: true,
      allowBatch: true,
    };
    const outline = await getPlaybackCourseOutline(courseCode, options);
    const courseIndex = await getPlaybackCourseIndex(courseCode, options);
    if (
      courseCodeFromUrl() !== courseCode ||
      !outline?.length ||
      !courseIndex?.length
    ) {
      return false;
    }

    const routeByLessonNumber = courseIndexRouteMap(courseIndex, outline);
    const mapped = outline.map((outlineEntry) => {
      const courseIndexEntry = routeByLessonNumber.get(outlineEntry.lessonNumber) || null;
      return {
        outlineEntry,
        courseIndexEntry,
        keys: outlineChapterProgressKeys(courseCode, outlineEntry, courseIndexEntry),
      };
    });
    const completedEntry = mapped.find((entry) =>
      entry.keys.includes(completedChapterKey),
    );
    const sectionText = completedEntry?.outlineEntry?.identity?.sectionText;
    if (!sectionText || !completedEntry.courseIndexEntry) return false;

    const lessonChapters = mapped.filter(
      (entry) => entry.outlineEntry?.identity?.sectionText === sectionText,
    );
    if (
      !lessonChapters.length ||
      lessonChapters.some((entry) => !entry.courseIndexEntry)
    ) {
      log("Achievement not claimed: the lesson outline could not be mapped completely.", {
        sectionText,
      });
      return false;
    }

    const chaptersSnapshot = lessonChapters.map((entry) => {
      const model = entry.keys
        .map((key) => courseProgressChapters.get(key))
        .find((candidate) => candidate?.complete && !candidate.presentationOnly && candidate.items?.length);
      const modelComplete = model?.items.every((item) => item.percentage >= 100) === true;
      return {
        key: entry.keys[0],
        percentage: modelComplete ? 100 : Number(entry.courseIndexEntry.percentage) || 0,
      };
    });
    const lessonComplete = chaptersSnapshot.every((chapter) => chapter.percentage >= 100);
    if (!lessonComplete) {
      log("Lesson completion awaits Pegaso confirmation; a reload can confirm rounded progress.", {
        sectionText,
      });
    }

    window.postMessage({
      type: "STUDYWING_LESSON_COMPLETION_CANDIDATE_REQUEST",
      lessonKey: `${courseCode}:lesson:${Number(completedEntry.outlineEntry.sectionIndex) + 1}`,
      chapters: chaptersSnapshot,
      candidate: true,
    }, "*");
    return lessonComplete;
  }

  function requestPendingLessonVerification(courseCode) {
    const attempt = Number(pendingLessonVerificationAttempts.get(courseCode)) || 0;
    if (!courseCode || attempt >= 3) return;
    pendingLessonVerificationAttempts.set(courseCode, attempt + 1);
    window.postMessage({
      type: "STUDYWING_PENDING_LESSONS_REQUEST",
      courseCode,
    }, "*");
  }

  async function verifyPendingLessonCompletions(candidates) {
    const courseCode = courseCodeFromUrl();
    if (!courseCode || !Array.isArray(candidates) || !candidates.length) return;
    const courseIndex = await getPlaybackCourseIndex(courseCode, {
      ignoreEnabled: true,
      allowCollection: true,
      allowBatch: true,
      forceRefresh: true,
    });
    if (!courseIndex?.length || courseCodeFromUrl() !== courseCode) return;

    const progressByKey = new Map();
    for (const entry of courseIndex) {
      const routeKey = courseProgressRouteKey(courseCode, {
        lpId: entry.lpId,
        paragraphId: entry.id,
      }, null, entry.displayOrder);
      if (routeKey) progressByKey.set(routeKey, entry.percentage);
      const lpId = Number(entry.lpId);
      if (Number.isInteger(lpId) && lpId > 0) {
        progressByKey.set(`${courseCode}:lp:${lpId}`, entry.percentage);
      }
      progressByKey.set(`${courseCode}:order:${entry.displayOrder}`, entry.percentage);
    }

    let stillPending = false;
    for (const candidate of candidates.slice(0, 50)) {
      const chapterKeys = Array.isArray(candidate?.chapterKeys)
        ? candidate.chapterKeys.slice(0, 100)
        : [];
      if (!chapterKeys.length || chapterKeys.some((key) => !progressByKey.has(key))) {
        stillPending = true;
        continue;
      }
      const chapters = chapterKeys.map((key) => ({
        key,
        percentage: Number(progressByKey.get(key)) || 0,
      }));
      if (!chapters.every((chapter) => chapter.percentage >= 100)) {
        stillPending = true;
      }
      window.postMessage({
        type: "STUDYWING_LESSON_COMPLETION_CANDIDATE_REQUEST",
        lessonKey: candidate.lessonKey,
        chapters,
        candidate: false,
      }, "*");
    }

    const attempts = Number(pendingLessonVerificationAttempts.get(courseCode)) || 0;
    if (stillPending && attempts < 3) {
      setTimeout(() => requestPendingLessonVerification(courseCode), attempts === 1 ? 2500 : 6000);
    }
  }

  function scheduleCompletedLessonAchievementCheck(courseCode, completedChapterKey) {
    completedLessonAchievementQueue = completedLessonAchievementQueue
      .then(() => claimCompletedLessonIfEligible(courseCode, completedChapterKey))
      .catch((error) => {
        log("Completed-lesson achievement check failed safely:", error);
        return false;
      });
  }

  function markKnownCourseProgressActivity(
    courseCode,
    lessonNumber,
    contentType,
    lpItemId,
    percentage = 100,
  ) {
    const state = ensureCourseProgressState();
    if (!state || state.courseCode !== courseCode) return false;
    const modelEntry = [...courseProgressChapters.entries()].find(([, candidate]) =>
      candidate?.complete && !candidate.presentationOnly && candidate.items?.some(
        (item) => item.contentType === contentType && item.lpItemId === Number(lpItemId),
      ),
    );
    const modelKey = modelEntry?.[0] || null;
    const model = modelEntry?.[1] || null;
    if (!model?.complete || !model.items.length) return false;
    const target = model.items.find(
      (item) => item.contentType === contentType && item.lpItemId === Number(lpItemId),
    );
    const nextPercentage = Math.max(0, Math.min(100, Number(percentage) || 0));
    if (!target || nextPercentage <= target.percentage) return false;
    const chapterWasCompletionCandidate = model.items.every(
      (item) => item.percentage >= 99.9,
    );
    const increase = nextPercentage - target.percentage;
    target.percentage = nextPercentage;
    if (target.contentType === "video") submitChapterVideoSnapshot(modelKey, model.items);
    if (
      state.exactPercent === null &&
      state.expectedKeys?.includes(modelKey)
    ) {
      state.sessionDelta += increase / (state.chapterCount * model.items.length);
    }
    maybeRecalculateExactCourseProgress();
    publishCourseProgressStatus();
    if (
      !chapterWasCompletionCandidate &&
      model.items.every((item) => item.percentage >= 99.9)
    ) {
      scheduleCompletedLessonAchievementCheck(courseCode, modelKey);
    }
    return true;
  }

  function normalizedActivityTitle(value) {
    return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("it");
  }

  function knownVideoForRow(courseCode, lessonNumber, row) {
    const cachedItems = lessonApiCache.get(
      lessonApiCacheKey(courseCode, lessonNumber),
    )?.progressItems || [];
    const cachedLpIds = new Set(
      cachedItems
        .map((item) => Number(item.lpId))
        .filter((value) => Number.isInteger(value) && value > 0),
    );
    const candidates = [...courseProgressChapters.values()].filter((candidate) =>
      candidate?.complete && !candidate.presentationOnly && (
        cachedLpIds.size === 0 ||
        candidate.items?.some((item) => cachedLpIds.has(Number(item.lpId)))
      ),
    );
    const model = candidates.length === 1 ? candidates[0] : null;
    if (!model?.complete) return null;
    const videos = model.items.filter((item) => item.contentType === "video");
    const title = normalizedActivityTitle(lessonName(row));
    const titleMatches = videos.filter(
      (item) => normalizedActivityTitle(item.title) === title,
    );
    if (titleMatches.length === 1) return titleMatches[0];
    const chapter = currentChapter(row);
    const videoRows = chapterRows(chapter).filter((candidate) => {
      const name = normalizedActivityTitle(lessonName(candidate));
      return name && name !== "obiettivi" && !name.includes("test di autovalutazione");
    });
    const rowIndex = videoRows.indexOf(row);
    return rowIndex >= 0
      ? [...videos].sort((first, second) =>
          (first.paragNumber || 0) - (second.paragNumber || 0),
        )[rowIndex] || null
      : null;
  }

  function recordKnownVideoProgress(row, percentage) {
    const courseCode = courseCodeFromUrl();
    const lessonNumber = lessonNumberFromUrl();
    if (!courseCode || !lessonNumber || !row) return false;
    const target = knownVideoForRow(courseCode, lessonNumber, row);
    if (!target?.lpItemId) return false;
    const changed = markKnownCourseProgressActivity(
      courseCode,
      lessonNumber,
      "video",
      target.lpItemId,
      percentage,
    );
    if (!changed) return false;
    const entry = lessonApiCache.get(lessonApiCacheKey(courseCode, lessonNumber));
    if (entry?.progressItems) {
      entry.progressItems = entry.progressItems.map((item) =>
        item.contentType === "video" && item.lpItemId === target.lpItemId
          ? { ...item, percentage: Math.max(item.percentage, Number(percentage) || 0) }
          : item,
      );
    }
    return true;
  }

  async function captureEndedVideoProgress(videoElement) {
    const initialRow = currentLesson() ||
      (playbackContext?.videoElement === videoElement ? playbackLessonRow(playbackContext) : null);
    if (!initialRow) return;
    const registered = await waitFor(() => {
      const row = currentLesson() ||
        (playbackContext?.videoElement === videoElement ? playbackLessonRow(playbackContext) : null);
      if (!row || video() !== videoElement) return null;
      const percentage = getProgress(row);
      return percentage > 0 ? { row, percentage } : null;
    });
    const row = registered?.row || initialRow;
    const percentage = registered?.percentage ?? getProgress(row);
    if (percentage > 0) recordKnownVideoProgress(row, percentage);
  }

  function turboApiRequest(action, payload = {}) {
    const readKey = ["outline", "lesson", "test-source"].includes(action) ? JSON.stringify([action, payload]) : null;
    if (readKey && pendingAcademicReads.has(readKey)) return pendingAcademicReads.get(readKey);
    const request = new Promise((resolve) => {
      const requestId = `studywing-${Date.now()}-${++turboApiRequestSequence}`;
      const timeout = setTimeout(() => {
        pendingTurboApiRequests.delete(requestId);
        resolve({ ok: false, error: "RESPONSE_TIMEOUT" });
      }, TURBO_API_RESPONSE_TIMEOUT_MS);

      pendingTurboApiRequests.set(requestId, { resolve, timeout, courseCode: courseCodeFromUrl() });
      window.postMessage(
        {
          type: TURBO_API_REQUEST,
          requestId,
          action,
          ...payload,
        },
        "*",
      );
    });
    if (!readKey) return request;
    const shared = request.finally(() => {
      if (pendingAcademicReads.get(readKey) === shared) pendingAcademicReads.delete(readKey);
    });
    pendingAcademicReads.set(readKey, shared);
    return shared;
  }

  async function runApiTurboTests(results) {
    const courseCode = courseCodeFromUrl();
    if (!courseCode) {
      log("API turbo unavailable: course code not found in the current URL.");
      return false;
    }

    const batchOptions = {
      allowBatch: true,
      ignoreEnabled: true,
      isCancelled: () => turboTestsCancelRequested,
    };
    const outline = await getPlaybackCourseOutline(courseCode, batchOptions);
    if (turboTestsCancelRequested) return true;
    if (!outline?.length) {
      log(
        "API turbo unavailable: could not determine the course lesson count.",
      );
      return false;
    }

    const courseIndex = await getPlaybackCourseIndex(courseCode, batchOptions);
    if (turboTestsCancelRequested) return true;
    const routeByLessonNumber = courseIndexRouteMap(courseIndex, outline);
    const lessonRoute = (lessonNumber) => {
      const entry = routeByLessonNumber.get(lessonNumber);
      return {
        lpId: entry?.lpId || lessonNumber,
        paragraphId: entry?.id || lessonNumber,
      };
    };

    const lessonCount = outline.length;
    const cachedLessonNumbers = new Set(
      outline
        .filter((entry) =>
          cachedCompletedTest(courseCode, entry.lessonNumber),
        )
        .map((entry) => entry.lessonNumber),
    );
    const firstUncachedEntry = outline.find(
      (entry) => !cachedLessonNumbers.has(entry.lessonNumber),
    );
    let firstUncachedLesson = null;

    if (firstUncachedEntry) {
      setTurboTestStatus({
        running: true,
        message: t`Verifica accesso API per ${lessonCount} moduli…`,
      });
      firstUncachedLesson = await requestLessonWithRetry(
        courseCode,
        firstUncachedEntry.lessonNumber,
        "data",
        null,
        null,
        lessonRoute(firstUncachedEntry.lessonNumber).lpId,
        true,
        lessonRoute(firstUncachedEntry.lessonNumber).paragraphId,
      );

      if (turboTestsCancelRequested) return true;
      if (!firstUncachedLesson.ok && firstUncachedLesson.error === "AUTH_UNAVAILABLE") {
        log(
          "API turbo unavailable; using the visual fallback:",
          firstUncachedLesson.error,
        );
        return false;
      }
      if (!firstUncachedLesson.ok) {
        log(
          `API turbo: module ${firstUncachedEntry.lessonNumber} could not be read; ` +
            "continuing in API mode without opening every chapter:",
          firstUncachedLesson.error,
        );
      }
    }

    log("API turbo mode started.", {
      courseCode,
      lessonCount,
      completedCacheEntries: cachedLessonNumbers.size,
    });
    for (const entry of outline) {
      if (turboTestsCancelRequested) break;

      const lessonNumber = entry.lessonNumber;

      results.checked++;
      setTurboTestStatus({
        running: true,
        message:
          t`Modalità API — modulo ${lessonNumber}/${lessonCount}\n` +
          t`Completati ora: ${results.completed}; già verdi: ${results.alreadyGreen}`,
      });

      const cachedTest = cachedLessonNumbers.has(lessonNumber)
        ? cachedCompletedTest(courseCode, lessonNumber)
        : null;
      if (cachedTest) {
        results.alreadyGreen++;
        results.cached++;
        log(`API turbo: module ${lessonNumber} reused from memory cache.`, {
          lpId: cachedTest.lpId,
          lpItemId: cachedTest.lpItemId,
        });
        continue;
      }

      const lesson =
        lessonNumber === firstUncachedEntry?.lessonNumber
          ? firstUncachedLesson
          : await requestLessonWithRetry(
              courseCode,
              lessonNumber,
              "data",
              null,
              null,
              lessonRoute(lessonNumber).lpId,
              true,
              lessonRoute(lessonNumber).paragraphId,
            );

      if (!lesson.ok) {
        log(
          `API turbo: module ${lessonNumber} could not be read:`,
          lesson.error,
        );
        results.failed++;
        await sleep(TURBO_API_PACING_MS);
        continue;
      }

      const test = lesson.data?.test;
      if (!test) {
        log(
          `API turbo: module ${lessonNumber} has no terminal self-assessment test.`,
        );
        results.unavailable++;
        await sleep(TURBO_API_PACING_MS);
        continue;
      }

      if (Number(test.percentage) >= 100) {
        log(`API turbo: module ${lessonNumber} is already completed.`);
        results.alreadyGreen++;
        await sleep(TURBO_API_PACING_MS);
        continue;
      }

      if (turboTestsCancelRequested) break;
      const completed = await completeTestViaApi(
        courseCode,
        lessonNumber,
        test,
      );

      if (completed.ok && completed.data?.completed === true) {
        results.completed++;
        log(`API turbo: module ${lessonNumber} completed.`, {
          lpId: test.lp_id,
          lpItemId: test.lp_item_id,
        });
      } else if (!turboTestsCancelRequested) {
        results.failed++;
        log(
          `API turbo: module ${lessonNumber} completion failed:`,
          completed.error,
        );
      }

      await sleep(TURBO_API_PACING_MS);
    }

    if (results.completed > 0) await invalidateCourseIndexCache(courseCode);

    return true;
  }

  async function invalidateCourseIndexCache(courseCode) {
    playbackCourseIndex = null;
    playbackCourseIndexCode = null;
    const response = await turboApiRequest("invalidate-outline", { courseCode });
    if (!response.ok) {
      log("Could not invalidate the cached course completion index:", response.error);
    }
  }

  async function runApiObjectives(results) {
    const courseCode = courseCodeFromUrl();
    if (!courseCode) return false;
    const batchOptions = {
      allowBatch: true,
      ignoreEnabled: true,
      isCancelled: () => objectivesCancelRequested,
    };
    const outline = await getPlaybackCourseOutline(courseCode, batchOptions);
    if (objectivesCancelRequested) return true;
    if (!outline?.length) return false;

    const courseIndex = await getPlaybackCourseIndex(courseCode, batchOptions);
    if (objectivesCancelRequested) return true;
    const routeByLessonNumber = courseIndexRouteMap(courseIndex, outline);

    for (const entry of outline) {
      if (objectivesCancelRequested) break;
      const lessonNumber = entry.lessonNumber;
      results.checked++;
      setObjectivesStatus({
        running: true,
        message:
          t`Modalità API — modulo ${lessonNumber}/${outline.length}\n` +
          t`Completati ora: ${results.completed}; già completati: ${results.alreadyCompleted}`,
      });

      const cachedObjective = cachedCompletedObjective(courseCode, lessonNumber);
      if (cachedObjective) {
        results.alreadyCompleted++;
        results.cached++;
        log(`Objectives API: module ${lessonNumber} reused from memory cache.`);
        continue;
      }

      const lesson = await requestLessonWithRetry(
        courseCode,
        lessonNumber,
        "data",
        null,
        null,
        routeByLessonNumber.get(lessonNumber)?.lpId || lessonNumber,
        true,
        routeByLessonNumber.get(lessonNumber)?.id || lessonNumber,
      );
      if (!lesson.ok) {
        results.failed++;
        log(`Objectives API: module ${lessonNumber} could not be read:`, lesson.error);
        await sleep(TURBO_API_PACING_MS);
        continue;
      }

      const objective = lesson.data?.objective;
      if (!objective) {
        results.unavailable++;
        log(`Objectives API: module ${lessonNumber} has no Obiettivi item.`);
        await sleep(TURBO_API_PACING_MS);
        continue;
      }
      if (Number(objective.percentage) >= 100) {
        results.alreadyCompleted++;
        log(`Objectives API: module ${lessonNumber} is already completed.`);
        await sleep(TURBO_API_PACING_MS);
        continue;
      }

      if (objectivesCancelRequested) break;
      const completed = await completeObjectiveViaApi(
        courseCode,
        lessonNumber,
        objective,
      );
      if (completed.ok && completed.data?.completed === true) {
        results.completed++;
        log(`Objectives API: module ${lessonNumber} completed.`, {
          lpId: objective.lp_id,
          lpItemId: objective.lp_item_id,
        });
      } else if (!objectivesCancelRequested) {
        results.failed++;
        log(`Objectives API: module ${lessonNumber} completion failed:`, completed.error);
      }
      await sleep(TURBO_API_PACING_MS);
    }

    if (results.completed > 0) await invalidateCourseIndexCache(courseCode);
    return true;
  }

  async function runObjectivesBatch() {
    if (window !== window.top) return;
    if (objectivesRunning) {
      setObjectivesStatus({ running: true, message: t`Il completamento degli Obiettivi è già in esecuzione.` });
      return;
    }
    if (collectingCourseMaterials || turboTestsRunning) {
      setObjectivesStatus({
        running: false,
        error: true,
        message: t`Attendi il completamento dell’altra operazione di PlumePilot.`,
      });
      return;
    }
    if (sections().length === 0) {
      setObjectivesStatus({
        running: false,
        error: true,
        message: t`Nessuna sezione trovata. Apri prima la pagina dei contenuti del corso.`,
      });
      return;
    }

    objectivesRunning = true;
    objectivesCancelRequested = false;
    clearTimeout(timer);
    timer = null;
    const results = {
      checked: 0,
      completed: 0,
      alreadyCompleted: 0,
      cached: 0,
      unavailable: 0,
      failed: 0,
    };

    try {
      setObjectivesStatus({
        running: true,
        message: t`Completamento degli Obiettivi avviato. Preparazione del corso…`,
      });
      const apiHandled = await runApiObjectives(results);
      if (!apiHandled && !objectivesCancelRequested) {
        throw new Error(t`API non disponibile. Nessun Obiettivo è stato modificato.`);
      }
      const summary =
        t`Controllati ${results.checked} capitoli. ` +
        t`${results.completed} Obiettivi completati, ` +
        t`${results.alreadyCompleted} già completati (${results.cached} dalla cache), ` +
        t`${results.unavailable} non disponibili, ` +
        t`${results.failed} non riusciti.`;
      setObjectivesStatus({
        running: false,
        error: !objectivesCancelRequested && results.failed > 0,
        outcome: objectivesCancelRequested ? "cancelled" : results.failed > 0 ? "error" : "success",
        message: objectivesCancelRequested
          ? t`Completamento degli Obiettivi interrotto in sicurezza. ${summary}`
          : t`Completamento degli Obiettivi terminato. ${summary}`,
      });
    } catch (error) {
      log("Objectives batch failed:", error);
      setObjectivesStatus({
        running: false,
        error: true,
        outcome: "error",
        message: t`Completamento degli Obiettivi interrotto: ${error?.message || t`Errore sconosciuto`}`,
      });
    } finally {
      objectivesRunning = false;
      objectivesCancelRequested = false;
      objectivesOperationId = null;
      if (enabled) resumeIfVideoAlreadyEnded();
    }
  }

  async function runTurboTests() {
    if (window !== window.top) {
      return;
    }

    if (turboTestsRunning) {
      setTurboTestStatus({
        running: true,
        message: t`I test automatici sono già in esecuzione.`,
      });
      return;
    }

    if (collectingCourseMaterials || objectivesRunning) {
      setTurboTestStatus({
        running: false,
        error: true,
        message: t`Attendi il completamento dell’altra operazione di PlumePilot.`,
      });
      return;
    }

    const initialSections = sections().map((section) => section.text);

    if (initialSections.length === 0) {
      setTurboTestStatus({
        running: false,
        error: true,
        message:
          t`Nessuna sezione trovata. Apri prima la pagina dei contenuti del corso.`,
      });
      return;
    }

    turboTestsRunning = true;
    turboTestsCancelRequested = false;
    clearTimeout(timer);
    timer = null;

    const results = {
      checked: 0,
      completed: 0,
      alreadyGreen: 0,
      cached: 0,
      unavailable: 0,
      failed: 0,
    };

    try {
      setTurboTestStatus({
        running: true,
        message: t`Test automatici avviati. Controllo di ${initialSections.length} sezioni…`,
      });

      const apiHandled = await runApiTurboTests(results);
      if (!apiHandled && !turboTestsCancelRequested) {
        Object.assign(results, {
          checked: 0,
          completed: 0,
          alreadyGreen: 0,
          cached: 0,
          unavailable: 0,
          failed: 0,
        });
        setTurboTestStatus({
          running: true,
          message:
            t`API non disponibile. Avvio della modalità visuale di sicurezza…`,
        });

        for (
          let sectionIndex = 0;
          sectionIndex < initialSections.length;
          sectionIndex++
        ) {
          if (turboTestsCancelRequested) {
            break;
          }

          const sectionText = initialSections[sectionIndex];
          setTurboTestStatus({
            running: true,
            message: t`Apertura sezione ${sectionIndex + 1}/${initialSections.length}: ${sectionText}`,
          });

          const sectionOpened = await openSection(sectionText);

          if (!sectionOpened) {
            results.failed++;
            continue;
          }

          const sectionChapters = chapters()
            .filter((chapter) => chapter.sectionText === sectionText)
            .map(chapterIdentity);

          for (
            let chapterIndex = 0;
            chapterIndex < sectionChapters.length;
            chapterIndex++
          ) {
            if (turboTestsCancelRequested) {
              break;
            }

            const identity = sectionChapters[chapterIndex];
            results.checked++;
            setTurboTestStatus({
              running: true,
              message:
                t`Sezione ${sectionIndex + 1}/${initialSections.length}, ` +
                t`capitolo ${chapterIndex + 1}/${sectionChapters.length}\n` +
                `${identity.chapterText}\n` +
                t`Completati ora: ${results.completed}; già verdi: ${results.alreadyGreen}`,
            });

            const opened = await openChapter(identity);

            if (!opened) {
              results.failed++;
              continue;
            }

            const chapterReady = await waitFor(() => {
              const freshChapter = findChapter(identity);
              return freshChapter && chapterRows(freshChapter).length > 0
                ? freshChapter
                : null;
            });

            if (!chapterReady) {
              log("Turbo tests: chapter contents did not render:", identity);
              results.failed++;
              continue;
            }

            const test = getEndOfLessonTest(chapterReady);

            if (!test) {
              log("Turbo tests: no available end-of-lesson test:", identity);
              results.unavailable++;
              continue;
            }

            if (isEndOfLessonTestCompleted(test)) {
              log("Turbo tests: test is already green:", identity);
              results.alreadyGreen++;
              continue;
            }

            const completed = await completeEndOfLessonTest(
              identity,
              test,
              "turbo",
            );

            if (completed) {
              results.completed++;
            } else if (!turboTestsCancelRequested) {
              results.failed++;
            }
          }
        }
      }

      if (!apiHandled && results.completed > 0) {
        const courseCode = courseCodeFromUrl();
        if (courseCode) await invalidateCourseIndexCache(courseCode);
      }

      const summary =
        t`Controllati ${results.checked} capitoli. ` +
        t`${results.completed} test completati, ` +
        t`${results.alreadyGreen} già verdi (${results.cached} dalla cache), ` +
        t`${results.unavailable} non disponibili, ` +
        t`${results.failed} non riusciti.`;

      if (turboTestsCancelRequested) {
        setTurboTestStatus({
          running: false,
          outcome: "cancelled",
          message: t`Test automatici interrotti in sicurezza. ${summary}`,
        });
      } else {
        setTurboTestStatus({
          running: false,
          error: results.failed > 0,
          outcome: results.failed > 0 ? "error" : "success",
          message: t`Test automatici completati. ${summary}`,
        });
      }
    } catch (error) {
      log("Turbo-test run failed:", error);
      setTurboTestStatus({
        running: false,
        error: true,
        outcome: "error",
        message: t`Test automatici interrotti: ${error?.message || t`Errore sconosciuto`}`,
      });
    } finally {
      turboTestsRunning = false;
      turboTestsCancelRequested = false;
      turboOperationId = null;

      if (enabled) {
        resumeIfVideoAlreadyEnded();
      }
    }
  }

  async function openChapter(
    identity,
    skipSectionCheck = false,
    exportOperationId = null,
  ) {
    const sectionOpened =
      skipSectionCheck ||
      (await openSection(identity.sectionText, exportOperationId));

    if (exportOperationId) ensureExportNotCancelled(exportOperationId);

    if (!sectionOpened) {
      return false;
    }

    const getChapter = () => findChapter(identity);

    let chapter = getChapter();

    if (!chapter) {
      log("Chapter not found:", identity);
      return false;
    }

    // Check the surrounding chapter container to see
    // whether the chevron is already pointing up.
    const getOuterChapter = (ch) =>
      ch.span.closest(".bg-white.text-base.border.font-sans.font-semibold");

    const isOpen = () => {
      const fresh = getChapter();

      if (!fresh) {
        return false;
      }

      const outer = getOuterChapter(fresh);

      return !!outer?.querySelector('[id*="chevron-up"]');
    };

    if (isOpen()) {
      log("Chapter already open:", identity);
      return true;
    }

    log("Opening chapter by clicking span:", identity);

    chapter.span.scrollIntoView({
      block: "center",
      behavior: "instant",
    });

    /*
     * This is now equivalent to the successful:
     *
     * $0.click()
     *
     * test you performed in DevTools.
     */
    chapter.span.click();

    const readOpenedChapter = () => (isOpen() ? getChapter() : null);
    const opened = exportOperationId
      ? await waitForExport(readOpenedChapter, WAIT_MS, exportOperationId)
      : await waitFor(readOpenedChapter);

    if (!opened) {
      log("Chapter did not open.");
      return false;
    }

    log("Chapter successfully opened:", identity);

    return true;
  }

  function isChapterOpen(identity) {
    const chapter = findChapter(identity);

    if (!chapter) return false;

    const outer = chapter.span.closest(
      ".bg-white.text-base.border.font-sans.font-semibold",
    );

    return !!outer?.querySelector('[id*="chevron-up"]');
  }

  async function reopenEmptyChapterAfterRecovery(identity) {
    const chapter = findChapter(identity);

    if (!chapter || !isChapterOpen(identity)) {
      return null;
    }

    log(
      "Chromium recovery: chapter is open but empty. Closing it before one controlled retry:",
      identity,
    );

    chapter.span.scrollIntoView({
      block: "center",
      behavior: "instant",
    });
    chapter.span.click();

    const closed = await waitFor(() =>
      findChapter(identity) && !isChapterOpen(identity) ? true : null,
    );

    if (!closed) {
      log("Chromium recovery: the empty chapter could not be closed safely.");
      return null;
    }

    await sleep(CHROMIUM_RECOVERY_REOPEN_DELAY_MS);

    const reopened = await openChapter(identity, true);

    if (!reopened) {
      log("Chromium recovery: controlled chapter reopen failed.");
      return null;
    }

    await sleep(CHAPTER_SETTLE_DELAY_MS);

    return await waitFor(() => {
      const fresh = findChapter(identity);

      return fresh && chapterRows(fresh).length > 0 ? fresh : null;
    });
  }

  function sameChapterIdentity(left, right) {
    return Boolean(
      left &&
      right &&
      left.sectionText === right.sectionText &&
      left.chapterText === right.chapterText,
    );
  }

  function resumeDiscoveryToast() {
    return window.StudyWingNotifications;
  }

  function setResumeDiscoveryStatus(message, state = "running") {
    const notifications = resumeDiscoveryToast();
    const fallbackProgress = state === "fallback" && /in corso|avvio|apertura|controllo|verifica visuale/i.test(message);
    const terminal = state === "success" || (state === "fallback" && !fallbackProgress);
    notifications?.show({
      message,
      type: state === "success" ? "success" : state === "fallback" ? "warning" : "info",
      key: "resume-discovery",
      progress: !terminal,
      terminal,
      durationMs: state === "success" ? 8000 : undefined,
    });
  }

  function removeResumeDiscoveryStatus() {
    window.StudyWingNotifications?.dismiss(false);
  }

  async function stopAtCurrentTestBeforeDiscovery(currentIdentity) {
    if (!stopAtTests || autoCompleteTests) return false;

    const currentChapter = findChapter(currentIdentity);
    const renderedTest = getEndOfLessonTest(currentChapter);

    if (renderedTest) {
      log("Stop at tests: test boundary found before resume discovery.");
      setResumeDiscoveryStatus(
        t`Test di fine lezione raggiunto\n${currentIdentity.chapterText}`,
        "success",
      );
      renderedTest.scrollIntoView({ block: "center", behavior: "smooth" });
      return true;
    }

    const courseCode = courseCodeFromUrl();
    const lessonNumber = lessonNumberFromUrl();
    if (!courseCode || !lessonNumber) {
      log(
        "Stop at tests: current test could not be verified; stopping safely.",
      );
      setResumeDiscoveryStatus(
        t`Impossibile verificare il test corrente. Avanzamento fermato per sicurezza.`,
        "fallback",
      );
      return true;
    }

    setResumeDiscoveryStatus(
      t`Verifica del test di fine lezione…\nModulo ${lessonNumber}: ${currentIdentity.chapterText}`,
    );
    const courseIndex = await getPlaybackCourseIndex(courseCode);
    const indexedChapter = courseIndex?.find(
      (entry) => entry.displayOrder === lessonNumber,
    );
    const lesson = await requestLessonWithRetry(
      courseCode,
      lessonNumber,
      "playback",
      null,
      null,
      indexedChapter?.lpId || lessonNumber,
      false,
      indexedChapter?.id || lessonNumber,
    );

    if (!enabled || !stopAtTests) {
      removeResumeDiscoveryStatus();
      return true;
    }

    if (!lesson.ok) {
      log(
        "Stop at tests: API verification failed; stopping safely:",
        lesson.error,
      );
      setResumeDiscoveryStatus(
        t`Test corrente non verificabile. Avanzamento fermato per sicurezza.`,
        "fallback",
      );
      return true;
    }

    const test = lesson.data.test;
    if (!test) {
      return false;
    }

    log("Stop at tests: API confirmed the current test boundary.", {
      lessonNumber,
      lpId: test.lp_id,
      lpItemId: test.lp_item_id,
    });
    setResumeDiscoveryStatus(
      t`Test di fine lezione raggiunto\n${currentIdentity.chapterText}`,
      "success",
    );

    const freshTest = getEndOfLessonTest(findChapter(currentIdentity));
    freshTest?.scrollIntoView({ block: "center", behavior: "smooth" });
    return true;
  }

  async function getPlaybackCourseOutline(courseCode, options = {}) {
    const generation = academicCacheGeneration;
    if (
      playbackOutlineCourseCode === courseCode &&
      playbackCourseOutline?.length
    ) {
      return playbackCourseOutline;
    }

    const sectionNames = sections().map((section) => section.text);
    if (sectionNames.length === 0) return null;

    const outline = await apiCourseOutline(
      sectionNames,
      null,
      null,
      () => playbackDiscoveryCancelled(options),
    );
    if (!outline || generation !== academicCacheGeneration || courseCode !== courseCodeFromUrl()) return null;

    playbackCourseOutline = outline;
    playbackOutlineCourseCode = courseCode;
    return playbackCourseOutline;
  }

  async function getPlaybackCourseIndex(courseCode, options = {}) {
    const generation = academicCacheGeneration;
    if (
      options.forceRefresh !== true &&
      playbackCourseIndexCode === courseCode &&
      playbackCourseIndex?.length
    ) {
      return playbackCourseIndex;
    }

    let response = null;
    for (
      let attempt = 0;
      attempt <= COURSE_INDEX_RETRY_DELAYS_MS.length;
      attempt++
    ) {
      if (playbackDiscoveryCancelled(options)) return null;
      response = await turboApiRequest("outline", { courseCode });
      if (generation !== academicCacheGeneration || courseCode !== courseCodeFromUrl()) return null;
      if (response.ok && Array.isArray(response.data?.entries)) break;
      if (attempt === COURSE_INDEX_RETRY_DELAYS_MS.length) break;
      await sleep(COURSE_INDEX_RETRY_DELAYS_MS[attempt]);
    }

    if (!response?.ok || !Array.isArray(response.data?.entries)) {
      log(
        "Course completion index unavailable; using detailed lesson discovery:",
        response?.error || "INVALID_COURSE_INDEX",
      );
      return null;
    }

    const entries = response.data.entries
      .map((entry) => {
        const displayOrder = Number(entry?.displayOrder);
        const percentage = Number(entry?.percentage);
        if (!Number.isInteger(displayOrder) || displayOrder < 1) return null;
        return {
          displayOrder,
          percentage: Number.isFinite(percentage) ? percentage : 0,
          masterOrder: entry?.masterOrder != null &&
            Number.isInteger(Number(entry.masterOrder))
            ? Number(entry.masterOrder)
            : null,
          folderId: entry?.folderId != null &&
            Number.isInteger(Number(entry.folderId))
            ? Number(entry.folderId)
            : null,
          id: Number.isInteger(Number(entry?.id)) ? Number(entry.id) : null,
          lpId: Number.isInteger(Number(entry?.lpId))
            ? Number(entry.lpId)
            : null,
          title: typeof entry?.title === "string" ? entry.title : null,
        };
      })
      .filter(Boolean)
      .sort((first, second) => first.displayOrder - second.displayOrder);

    if (!entries.length) return null;
    playbackCourseIndex = entries;
    playbackCourseIndexCode = courseCode;
    log(
      `Course completion index ready: ${entries.length} modules (${response.data.source || "unknown source"}).`,
    );
    return playbackCourseIndex;
  }

  function playbackDiscoveryCancelled(options = {}) {
    return (
      (!enabled && options.ignoreEnabled !== true) ||
      (collectingCourseMaterials && options.allowCollection !== true) ||
      (courseBatchRunning() && options.allowBatch !== true) ||
      options.isCancelled?.() === true
    );
  }

  async function findNextPlaybackTargetViaApi(
    currentIdentity,
    options = {},
  ) {
    const includeCurrent = options.includeCurrent === true;
    const ignoreStopAtTests = options.ignoreStopAtTests === true;
    setResumeDiscoveryStatus(
      includeCurrent
        ? t`Ricerca della prima attività incompleta…`
        : t`Ricerca della prossima attività da completare…`,
    );

    const courseCode = courseCodeFromUrl();
    if (!courseCode) {
      log("API resume discovery unavailable: course code not found.");
      setResumeDiscoveryStatus(
        t`Ricerca API non disponibile. Avvio della verifica visuale dei capitoli…`,
        "fallback",
      );
      return { status: "fallback" };
    }

    const outline = await getPlaybackCourseOutline(courseCode, options);
    if (playbackDiscoveryCancelled(options)) {
      removeResumeDiscoveryStatus();
      return { status: "cancelled" };
    }
    if (!outline) {
      log("API resume discovery unavailable: course outline not found.");
      setResumeDiscoveryStatus(
        t`Indice del corso non disponibile. Avvio della verifica visuale dei capitoli…`,
        "fallback",
      );
      return { status: "fallback" };
    }

    const courseIndex = await getPlaybackCourseIndex(courseCode, {
      ...options, forceRefresh: options.bookmarkSearch === true && options.masterRefreshed !== true,
    });
    if (playbackDiscoveryCancelled(options)) {
      removeResumeDiscoveryStatus();
      return { status: "cancelled" };
    }
    const routeByLessonNumber = playbackCourseRouteMap(courseIndex, outline);

    const currentIndex = outline.findIndex((entry) =>
      sameChapterIdentity(entry.identity, currentIdentity),
    );
    if (currentIndex < 0) {
      log(
        "API resume discovery could not map the current chapter:",
        currentIdentity,
      );
      setResumeDiscoveryStatus(
        t`Capitolo corrente non riconosciuto. Avvio della verifica visuale…`,
        "fallback",
      );
      return { status: "fallback" };
    }

    const firstIndex = includeCurrent ? currentIndex : currentIndex + 1;

    let discoveryOrder = outline.map((_entry, index) => index).filter((index) =>
      index >= firstIndex && !(options.verifiedCompleteChapters || []).some((identity) =>
        sameChapterIdentity(outline[index].identity, identity)));
    // Prefer the master's unfinished candidates, keeping course order within
    // each pass. A second pass verifies 100% summaries if no candidate matches.
    // Forward autoplay must inspect intervening test boundaries when requested.
    if (courseIndex?.length && (options.bookmarkSearch ||
        (options.forwardVideoSearch && !stopAtTests && !autoCompleteTests))) {
      const suspectedIncomplete = (index) => {
        const route = routeByLessonNumber.get(outline[index].lessonNumber);
        return !route || Number(route.percentage) < 100;
      };
      discoveryOrder = [
        ...discoveryOrder.filter(suspectedIncomplete),
        ...discoveryOrder.filter((index) => !suspectedIncomplete(index)),
      ];
    }

    for (const index of discoveryOrder) {
      if (playbackDiscoveryCancelled(options)) {
        removeResumeDiscoveryStatus();
        return { status: "cancelled" };
      }

      const entry = outline[index];
      const indexedChapter = routeByLessonNumber.get(entry.lessonNumber);

      const currentCheck = options.currentActivityCheck;
      if (options.bookmarkSearch && currentCheck?.activity &&
          !["intro", "unknown"].includes(currentCheck.activity.contentType) &&
          sameChapterIdentity(entry.identity, currentCheck.identity)) {
        const activity = currentCheck.activity;
        return {
          status: "target", entry,
          unfinishedItem: activity.contentType === "test" ? null : activity,
          testTarget: activity.contentType === "test" ? activity : null,
          visualVerification: true,
        };
      }

      if (courseIndex?.length && !indexedChapter) {
        log(`Course index cannot safely map module ${entry.lessonNumber}; verifying it visually.`);
        return {
          status: "target",
          entry,
          unfinishedItem: null,
          visualVerification: true,
        };
      }
      const lessonLpId = indexedChapter?.lpId || entry.lessonNumber;

      if (!options.bookmarkSearch && !options.forwardVideoSearch &&
          indexedChapter && Number(indexedChapter.percentage) >= 100) {
        log(
          `Course index: module ${entry.lessonNumber} is 100%; skipping its detailed API call.`,
        );
        continue;
      }

      setResumeDiscoveryStatus(
        `${includeCurrent ? t`Ricerca della prima attività incompleta` : t`Ricerca della prossima attività`}…\n` +
          t`Controllo modulo ${entry.lessonNumber}/${outline.length}: ${entry.identity.chapterText}` +
          (indexedChapter
            ? ` (${Math.round(indexedChapter.percentage)}%)`
            : ""),
      );
      const lesson = await requestLessonWithRetry(
        courseCode,
        entry.lessonNumber,
        "playback",
        null,
        null,
        lessonLpId,
        false,
        indexedChapter?.id || entry.lessonNumber,
        options.bookmarkSearch === true || options.forwardVideoSearch === true,
      );

      if (playbackDiscoveryCancelled(options)) {
        removeResumeDiscoveryStatus();
        return { status: "cancelled" };
      }

      if (!lesson.ok) {
        log(
          `API resume discovery could not read module ${entry.lessonNumber}; ` +
            "opening that module directly for visual verification:",
          lesson.error,
        );
        setResumeDiscoveryStatus(
          t`Dati API incompleti per il modulo ${entry.lessonNumber}. ` +
            t`Verifica visuale diretta del capitolo…`,
          "fallback",
        );
        return {
          status: "target",
          entry,
          unfinishedItem: null,
          visualVerification: true,
        };
      }

      const playbackItems = lesson.data.playbackItems || [];
      const objective = playbackItems.find((item) => item.contentType === "intro") ||
        lesson.data.objective;
      const verifiedActivities = objective && !playbackItems.includes(objective)
        ? [{...objective, contentType: "intro"}, ...playbackItems]
        : playbackItems;
      if ((options.bookmarkSearch || options.forwardVideoSearch) &&
          verifiedActivities.some((item) => item.percentageKnown === false &&
            (!options.forwardVideoSearch || item.contentType === "video"))) {
        return {
          status: "target", entry, unfinishedItem: null,
          visualVerification: true, verifiedActivities,
        };
      }
      const objectivePending = Boolean(objective && objective.percentageKnown !== false &&
        Number(objective.percentage) < 100);
      const unfinishedItem = !options.forwardVideoSearch && objectivePending
        ? { ...objective, contentType: "intro" }
        : playbackItems.find((item) => item.contentType === "video" && Number(item.percentage) < 100);
      const test = lesson.data.test || (options.bookmarkSearch
        ? lesson.data.progressItems?.find((item) => item.contentType === "test")
        : null);
      const pendingTest = test && Number(test.percentage) < 100;
      const testNeedsAttention =
        Boolean(test) &&
        (options.bookmarkSearch ? pendingTest :
          ((!ignoreStopAtTests && stopAtTests &&
            (!options.pendingTestsOnly || pendingTest)) ||
            (autoCompleteTests && pendingTest)));

      if (
        !unfinishedItem &&
        (options.bookmarkSearch || options.forwardVideoSearch
          ? lesson.data.progressDataComplete !== true
          : autoCompleteTests || (!ignoreStopAtTests && stopAtTests)) &&
        !test
      ) {
        log(
          `API resume discovery did not receive test metadata for module ${entry.lessonNumber}; ` +
            "opening that module directly for visual verification.",
        );
        setResumeDiscoveryStatus(
          t`Dati del test non disponibili per il modulo ${entry.lessonNumber}. ` +
            t`Verifica visuale diretta del capitolo…`,
          "fallback",
        );
        return {
          status: "target",
          entry,
          unfinishedItem: null,
          visualVerification: true,
          testMetadataUnavailable: true,
          verifiedActivities,
          objectivePending: Boolean(objectivePending),
        };
      }

      if (unfinishedItem || testNeedsAttention) {
        log(
          "API resume discovery found the next chapter requiring attention.",
          {
            lessonNumber: entry.lessonNumber,
            lpId: lessonLpId,
            chapter: entry.identity,
            itemType: unfinishedItem?.contentType || "test",
            itemTitle: unfinishedItem?.title || test?.title || null,
            percentage: Number(
              unfinishedItem?.percentage ?? test?.percentage ?? 0,
            ),
          },
        );
        const activityTitle =
          unfinishedItem?.title || test?.title || t`Attività successiva`;
        setResumeDiscoveryStatus(
          t`Prossima attività trovata — modulo ${entry.lessonNumber}\n${activityTitle}`,
          "success",
        );
        return {
          status: "target",
          entry,
          unfinishedItem: unfinishedItem || null,
          testTarget: !unfinishedItem && testNeedsAttention ? test : null,
          lessonLpId,
          lessonParagraphId: indexedChapter?.id || entry.lessonNumber,
          verifiedActivities,
          objectivePending,
        };
      }

      log(
        `API resume discovery: module ${entry.lessonNumber} is complete; skipping it.`,
      );
      await sleep(TURBO_API_PACING_MS);
    }

    setResumeDiscoveryStatus(
      options.forwardVideoSearch
        ? t`Non risultano altre videolezioni da riprodurre.`
        : t`Ricerca completata: non risultano altre attività da completare.`,
      "success",
    );
    return { status: "end" };
  }

  async function openNextAvailableChapter(
    currentIdentity,
    oldVideo,
    recovering = false,
    options = {},
  ) {
    const sequential = options.sequential === true;
    const forwardVideoSearch = sequential && autoplaySkipCompletedVideos;
    if ((options.bookmarkSearch || forwardVideoSearch) && !options.discoveryOrigin) {
      options = {...options, discoveryOrigin: {
        identity: currentIdentity, includeCurrent: options.includeCurrent === true,
      }};
    }
    if (playbackDiscoveryCancelled(options)) {
      return false;
    }

    if (
      options.skipCurrentTestBoundary !== true &&
      options.ignoreStopAtTests !== true &&
      (await stopAtCurrentTestBeforeDiscovery(currentIdentity))
    ) {
      stoppedAtTestContext = {
        identity: currentIdentity,
        oldVideo,
      };

      log(
        "Stop at tests is active. Resume discovery will not inspect later modules.",
      );
      return false;
    }

    let nextIdentity = null;
    let apiUnfinishedItem = null;
    let apiTestTarget = null;
    let apiVisualVerification = false;
    let apiLessonLpId = null;
    let apiLessonParagraphId = null;
    let apiVerifiedActivities = [];
    const apiDiscovery = sequential && !forwardVideoSearch
      ? { status: "sequential" }
      : await findNextPlaybackTargetViaApi(currentIdentity, {
          ...options, forwardVideoSearch,
        });
    const continueAfterVerifiedChapter = () => {
      if (apiDiscovery.status === "target" && options.discoveryOrigin) {
        return openNextAvailableChapter(options.discoveryOrigin.identity, oldVideo, false, {
          ...options,
          includeCurrent: options.discoveryOrigin.includeCurrent,
          currentActivityCheck: null,
          verifiedCompleteChapters: [...(options.verifiedCompleteChapters || []), nextIdentity],
        });
      }
      return openNextAvailableChapter(nextIdentity, oldVideo, false,
        {...options, includeCurrent: false});
    };

    if (apiDiscovery.status === "cancelled") {
      log(
        "API resume discovery stopped because autoplay or another operation changed.",
      );
      return false;
    }

    if (apiDiscovery.status === "end") {
      log(
        "API resume discovery found no remaining chapters requiring attention.",
      );
      return false;
    }

    if (apiDiscovery.status === "target") {
      nextIdentity = apiDiscovery.entry.identity;
      apiUnfinishedItem = apiDiscovery.unfinishedItem;
      apiTestTarget = apiDiscovery.testTarget;
      apiVisualVerification = apiDiscovery.visualVerification === true;
      apiLessonLpId = apiDiscovery.lessonLpId || null;
      apiLessonParagraphId = apiDiscovery.lessonParagraphId || null;
      apiVerifiedActivities = apiDiscovery.verifiedActivities || [];
    }

    if (!nextIdentity && options.includeCurrent === true) {
      nextIdentity = currentIdentity;
    }

    if (!nextIdentity) {
      const sectionList = sections();
      const currentSectionIndex = sectionList.findIndex(
        (section) => section.text === currentIdentity.sectionText,
      );

      if (currentSectionIndex < 0) {
        log("Current course section was not found:", currentIdentity);
        return false;
      }

      const sectionOpened = await openSection(currentIdentity.sectionText);
      if (sequential && !sectionOpened) return false;

      const currentSectionChapters = chapters().filter(
        (chapter) => chapter.sectionText === currentIdentity.sectionText,
      );
      const currentChapterIndex = currentSectionChapters.findIndex(
        (chapter) => chapter.text === currentIdentity.chapterText,
      );
      if (sequential && currentChapterIndex < 0) {
        log("Sequential autoplay could not identify the current chapter safely.");
        return false;
      }

      if (
        currentChapterIndex >= 0 &&
        currentChapterIndex + 1 < currentSectionChapters.length
      ) {
        nextIdentity = chapterIdentity(
          currentSectionChapters[currentChapterIndex + 1],
        );
      } else {
        for (
          let sectionIndex = currentSectionIndex + 1;
          sectionIndex < sectionList.length;
          sectionIndex++
        ) {
          const nextSectionText = sectionList[sectionIndex].text;
          const sectionOpened = await openSection(nextSectionText);

          if (!sectionOpened) {
            continue;
          }

          const firstChapter = chapters().find(
            (chapter) => chapter.sectionText === nextSectionText,
          );

          if (firstChapter) {
            nextIdentity = chapterIdentity(firstChapter);
            break;
          }
        }
      }
    }

    if (!nextIdentity) {
      log("No more chapters or course sections available.");
      setResumeDiscoveryStatus(
        t`Verifica completata: non risultano altri capitoli da controllare.`,
        "success",
      );
      return false;
    }

    if (playbackDiscoveryCancelled(options)) {
      removeResumeDiscoveryStatus();
      return false;
    }

    if (
      apiTestTarget &&
      options.bookmarkSearch !== true &&
      autoCompleteTests &&
      Number(apiTestTarget.percentage) < 100
    ) {
      setResumeDiscoveryStatus(
        t`Completamento del test — modulo ${apiDiscovery.entry.lessonNumber}…\n${nextIdentity.chapterText}`,
      );
      log(
        "API resume discovery found a test-only target; completing it without opening the chapter:",
        nextIdentity,
      );
      const completed = await completeEndOfLessonTestViaApi(
        nextIdentity,
        apiDiscovery.entry.lessonNumber,
        apiTestTarget,
      );

      if (completed) {
        setResumeDiscoveryStatus(
          t`Test completato — modulo ${apiDiscovery.entry.lessonNumber}\n${nextIdentity.chapterText}`,
          "success",
        );
        return await continueAfterVerifiedChapter();
      }

      if (playbackDiscoveryCancelled(options)) {
        removeResumeDiscoveryStatus();
        return false;
      }

      log(
        "Direct test completion failed; opening only the target chapter for visual fallback.",
      );
    }

    if (apiVisualVerification) {
      setResumeDiscoveryStatus(
        t`Controllo visuale del modulo ${apiDiscovery.entry.lessonNumber}…\n${nextIdentity.chapterText}`,
        "fallback",
      );
    } else if (apiDiscovery.status === "fallback") {
      setResumeDiscoveryStatus(
        t`Verifica visuale in corso…\nApertura: ${nextIdentity.chapterText}`,
        "fallback",
      );
    }

    log("Checking next chapter:", nextIdentity);

    if (recovering && IS_CHROMIUM) {
      log(
        "Chromium recovery: allowing UniPegaso's internal course state to settle before opening the target chapter:",
        nextIdentity,
      );
      await sleep(CHROMIUM_RECOVERY_PREOPEN_DELAY_MS);
    }

    /*
     * Open the next chapter.
     */
    const opened = await openChapter(nextIdentity);

    if (!opened) {
      log("Could not open chapter:", nextIdentity);

      return false;
    }

    log("Waiting before interacting with the next chapter:", nextIdentity);

    await sleep(CHAPTER_SETTLE_DELAY_MS);

    if (playbackDiscoveryCancelled(options)) {
      removeResumeDiscoveryStatus();
      return false;
    }

    /*
     * Wait until the chapter rows exist.
     */
    let chapterReady = await waitFor(() => {
      const fresh = findChapter(nextIdentity);

      if (!fresh) {
        return null;
      }

      const rows = chapterRows(fresh);

      return rows.length > 0 ? fresh : null;
    });

    if (!chapterReady) {
      log("Chapter opened but its contents were not rendered:", nextIdentity);

      if (recovering && IS_CHROMIUM) {
        chapterReady = await reopenEmptyChapterAfterRecovery(nextIdentity);

        if (chapterReady) {
          log(
            "Chromium recovery: chapter contents rendered after the controlled reopen:",
            nextIdentity,
          );
        }
      }

      if (!chapterReady) {
        const reloading = reloadForChapterRecovery(currentIdentity, options);

        return reloading ? "reloaded" : false;
      }
    }

    if (playbackDiscoveryCancelled(options)) {
      removeResumeDiscoveryStatus();
      return false;
    }

    if (options.bookmarkSearch) {
      // Missing sidebar percentages are unknown, not 0%. A verified API
      // target must not be replaced by a completed Obiettivi row in the DOM.
      const activity = apiVisualVerification || apiDiscovery.status === "fallback"
        ? visibleIncompleteActivity(nextIdentity, apiVerifiedActivities)
        : apiUnfinishedItem || (apiTestTarget ? {...apiTestTarget, contentType: "test"} : null);
      if (activity?.contentType === "unknown") {
        setResumeDiscoveryStatus(t`Impossibile verificare il completamento di “${activity.title}”. Nessuna attività selezionata; riprova dopo il caricamento.`, "fallback");
        return false;
      }
      if (activity?.contentType === "test") {
        const test = getEndOfLessonTest(chapterReady);
        if (!test) {
          setResumeDiscoveryStatus(t`Test incompleto individuato, ma la sua riga non è disponibile. Riprova dopo il caricamento.`, "fallback");
          return false;
        }
        test.scrollIntoView({block: "center", behavior: "smooth"});
        setResumeDiscoveryStatus(t`Test da completare\n${nextIdentity.chapterText}`, "success");
        return true;
      }
      if (activity) {
        const candidates = chapterRows(chapterReady);
        const row = activity.contentType === "intro"
          ? candidates.find((candidate) => lessonName(candidate).toLowerCase() === "obiettivi")
          : candidates.find((candidate) => normalizedText(lessonName(candidate)) === normalizedText(activity.title)) ||
            firstUnfinishedVideo(nextIdentity);
        if (!row || !clickRow(row)) {
          setResumeDiscoveryStatus(t`Attività incompleta individuata, ma non ancora selezionabile. Riprova dopo il caricamento.`, "fallback");
          return false;
        }
        if (activity.contentType === "video") {
          const player = await waitFor(() => video());
          if (player) attach(player);
        }
        setResumeDiscoveryStatus(t`Prima attività incompleta\n${lessonName(row)}`, "success");
        return true;
      }
      return await continueAfterVerifiedChapter();
    }

    if (apiTestTarget) {
      const renderedTest = getEndOfLessonTest(chapterReady);

      if (autoCompleteTests && Number(apiTestTarget.percentage) < 100) {
        const completed = await completeAutomaticEndOfLessonTest(
          nextIdentity,
          renderedTest,
        );
        if (!completed) {
          log("The API-confirmed pending test could not be completed safely.");
          return false;
        }

        return await continueAfterVerifiedChapter();
      }

      if (stopAtTests && options.ignoreStopAtTests !== true) {
        log("API-confirmed test boundary reached. Stopping here:", nextIdentity);
        setResumeDiscoveryStatus(
          t`Test di fine lezione raggiunto\n${nextIdentity.chapterText}`,
          "success",
        );
        renderedTest?.scrollIntoView({ block: "center", behavior: "smooth" });
        stoppedAtTestContext = { identity: nextIdentity, oldVideo };
        return false;
      }
    }

    /*
     * Find Obiettivi.
     */
    const rows = chapterRows(chapterReady);

    const objectiveRow = rows.find(
      (row) => lessonName(row).toLowerCase() === "obiettivi",
    );

    const chapterAlreadyStarted = rows.some((row) => {
      const name = lessonName(row).toLowerCase();

      return name !== "obiettivi" && getProgress(row) > 0;
    });

    const apiObjectivePending = apiDiscovery.objectivePending === true ||
      apiUnfinishedItem?.contentType === "intro";
    const apiObjectiveKnown =
      apiDiscovery.status === "target" && apiVisualVerification !== true;
    const shouldOpenObjective = apiObjectiveKnown
      ? apiObjectivePending
      : !chapterAlreadyStarted;

    if (objectiveRow && shouldOpenObjective) {
      log("Opening pending Obiettivi.");

      clickRow(objectiveRow);

      log(
        "Waiting for UniPegaso to release Obiettivi before opening its first video.",
      );

      await sleep(OBJECTIVES_SETTLE_DELAY_MS);

      if (playbackDiscoveryCancelled(options)) {
        removeResumeDiscoveryStatus();
        return false;
      }
    } else if (objectiveRow && apiObjectiveKnown) {
      log(
        "API reports Obiettivi already completed. Skipping them and opening the unfinished activity.",
      );
    } else if (chapterAlreadyStarted) {
      log(
        "Chapter already started. Skipping Obiettivi and resuming the unfinished video.",
      );
    } else {
      log("Obiettivi not found in chapter:", nextIdentity);
    }

    /*
     * Vue may have updated the DOM after clicking
     * Obiettivi, so reacquire the chapter.
     */
    const freshChapter = findChapter(nextIdentity);

    if (!freshChapter) {
      log("Could not reacquire chapter:", nextIdentity);

      return false;
    }

    /*
     * Normal autoplay starts with the first video, including completed ones.
     * Explicit incomplete discovery keeps its progress-based selection.
     */
    const unfinished = sequential
      ? firstVideoInChapter(nextIdentity, autoplaySkipCompletedVideos)
      : firstUnfinishedVideo(nextIdentity);

    if (!unfinished) {
      log(sequential ? "No video in chapter:" : "All videos completed in chapter:", nextIdentity);

      /*
       * Videos are complete, but the chapter may still contain
       * a pending end-of-lesson test.
       */
      const test = getEndOfLessonTest(freshChapter);

      if (test) {
        const testAlreadyCompleted = isEndOfLessonTestCompleted(test);

        if (
          stopAtTests &&
          options.ignoreStopAtTests !== true &&
          (!options.pendingTestsOnly || !testAlreadyCompleted)
        ) {
          log("Test boundary reached. Stopping here:", nextIdentity);
          setResumeDiscoveryStatus(
            t`Test di fine lezione raggiunto\n${nextIdentity.chapterText}`,
            "success",
          );
          test.scrollIntoView({ block: "center", behavior: "smooth" });
          stoppedAtTestContext = {
            identity: nextIdentity,
            oldVideo,
          };
          return false;
        } else if (testAlreadyCompleted) {
          log("End-of-lesson test is already green:", nextIdentity);
        } else if (autoCompleteTests) {
          log(
            "Videos are complete, but the test is pending. Completing it:",
            nextIdentity,
          );

          const testCompleted = await completeAutomaticEndOfLessonTest(
            nextIdentity,
            test,
            apiDiscovery.entry?.lessonNumber || null,
            apiLessonLpId,
            apiLessonParagraphId,
          );

          if (!testCompleted) {
            log(
              "Chapter cannot be skipped because its test was not safely completed.",
            );

            return false;
          }
        } else {
          log(
            options.ignoreStopAtTests === true
              ? "Pending test ignored during first-incomplete discovery."
              : "Pending test found, but automatic completion and Stop at tests are disabled. Leaving it untouched.",
          );
        }
      } else {
        log("No end-of-lesson test found in chapter:", nextIdentity);
      }

      log("Chapter requirements handled. Checking following chapter.");

      return await continueAfterVerifiedChapter();
    }

    /*
     * The requested playback activity is ready.
     */
    log(
      sequential ? "First video in course order:" : "First unfinished video:",
      lessonName(unfinished),
      getProgress(unfinished) + "%",
    );

    if (apiDiscovery.status === "fallback" || apiVisualVerification) {
      setResumeDiscoveryStatus(
        t`Attività trovata con la verifica visuale\n${lessonName(unfinished)}`,
        "success",
      );
    }

    clickRow(unfinished);

    /*
     * Wait for UniPegaso to load the video.
     */
    const newVideo = await waitFor(() => {
      const v = video();

      return v && v !== oldVideo ? v : null;
    });

    /*
     * UniPegaso may reuse the same <video>.
     */
    const v = newVideo || video();

    if (!v) {
      log("Could not find the video after selecting:", lessonName(unfinished));

      return false;
    }

    attach(v);
    removeResumeDiscoveryStatus();

    return true;
  }

  async function nextChapter(oldVideo, oldLesson) {
    const current = currentChapter(oldLesson);

    if (!current) {
      log("Could not determine current chapter.");
      return;
    }

    log("End of chapter:", chapterIdentity(current));

    return await openNextAvailableChapter(chapterIdentity(current), oldVideo, false, { sequential: true });
  }

  async function advance(v) {
    if (findWatchValidationModal()) {
      handleWatchValidationModal();
      log(
        "Advance cancelled because UniPegaso rejected the current viewing session.",
      );
      return;
    }

    if (collectingCourseMaterials) {
      log("Advance postponed while course material links are being collected.");
      return;
    }

    if (courseBatchRunning()) {
      log("Advance postponed while a PlumePilot batch operation is running.");
      return;
    }

    if (!enabled) {
      log("Advance cancelled: extension paused.");
      return;
    }

    if (busy || v !== lastVideo) {
      return;
    }

    busy = true;

    try {
      let cur = await recoverPlaybackLesson(v);

      if (!cur) {
        log("Could not determine current lesson.");
        return;
      }
      if (!enabled || v !== lastVideo) return;

      // Completion can update the sidebar or the user can close its accordion
      // while we wait. Keep the identity so a detached row is never used for
      // finding the next activity after the wait.
      const completedLesson = playbackContext;

      const completed = await waitForLessonCompletion(cur, v);

      if (!completed) {
        log(
          "Advance cancelled because the current lesson was not confirmed as completed.",
        );
        return;
      }

      const stableCur = await recoverPlaybackLesson(v);
      if (!enabled || v !== lastVideo || video() !== v ||
          !stableCur || playbackLessonRow(completedLesson) !== stableCur) {
        log("Advance cancelled because the completed lesson changed or disappeared.");
        return;
      }

      cur = stableCur;
      const next = nextLesson(cur);

      log(
        "Current:",
        lessonName(cur),
        "Next:",
        next ? lessonName(next) : "(end of chapter)",
      );

      // There is another video in the SAME chapter.
      if (next) {
        clickRow(next);

        const newVideo = await waitFor(() => {
          const x = video();
          return x && x !== v ? x : null;
        });

        const x = newVideo || video();

        if (x) {
          attach(x);
        } else {
          log("Could not find the next video after clicking it.");
        }

        return;
      }

      // No more videos in this chapter.
      const chapter = currentChapter(cur);

      if (!chapter) {
        log("Could not determine chapter at end of lesson.");
        return;
      }

      const test = getEndOfLessonTest(chapter);

      if (test && stopAtTests) {
        log(
          "End-of-lesson test boundary reached. Automatic progression stopped.",
        );
        setResumeDiscoveryStatus(
          t`Test di fine lezione raggiunto\n${chapterIdentity(chapter).chapterText}`,
          "success",
        );
        test.scrollIntoView({ block: "center", behavior: "smooth" });
        stoppedAtTestContext = {
          identity: chapterIdentity(chapter),
          oldVideo: v,
        };
        return;
      } else if (test && isEndOfLessonTestCompleted(test)) {
        log("End-of-lesson test is already green. Skipping it.");
      } else if (test && autoCompleteTests) {
        const testCompleted = await completeAutomaticEndOfLessonTest(
          chapterIdentity(chapter),
          test,
        );

        if (!testCompleted) {
          log(
            "Automatic progression stopped because the test was not safely completed.",
          );
          return;
        }
      } else if (test) {
        log(
          "End-of-lesson test detected, but Stop at tests is disabled. Continuing.",
        );
      }

      log("End of chapter reached. Moving to next chapter.");

      if (autoplayStopAt70Enabled) {
        recordKnownVideoProgress(cur, getProgress(cur));
      }

      const sessionLimitReached = chapterLimitReached(chapterIdentity(chapter));
      const thresholdReached = autoplayThresholdReached();
      if (thresholdReached || sessionLimitReached) {
        const courseCode = courseCodeFromUrl();
        const eventId = thresholdReached
          ? `course-threshold:${courseCode}`
          : `chapter-limit:${courseCode}:${chapterLimitSession?.soundSessionId || chapterLimitSession?.lastLessonNumber || 0}`;
        window.postMessage({ type: "STUDYWING_SOUND_EVENT", eventId }, "*");
      }
      if (thresholdReached) {
        log("Autoplay stopped after reaching 70% course progress.");
        setResumeDiscoveryStatus(
          sessionLimitReached
            ? t`Soglia del 70% e limite della sessione raggiunti.`
            : t`Soglia del 70% raggiunta: autoplay interrotto.`,
          "success",
        );
        publishCourseProgressStatus();
        return;
      }

      if (sessionLimitReached) {
        const activeLimit = Math.min(chapterLimit, chapterLimitMaximum);
        log(`Autoplay session limit reached after ${activeLimit} chapters.`);
        setResumeDiscoveryStatus(
          t`Limite della sessione raggiunto: ${activeLimit} capitoli completati.`,
          "success",
        );
        return;
      }

      await nextChapter(v, cur);
    } finally {
      busy = false;
    }
  }

  function resumeAfterTestBoundary(context) {
    clearTimeout(timer);

    timer = setTimeout(async () => {
      timer = null;

      if (!enabled || stopAtTests) {
        return;
      }

      if (collectingCourseMaterials || courseBatchRunning()) {
        log("Resume postponed because another PlumePilot operation is running.");
        return;
      }

      log("Continuing after the test boundary:", context.identity);

      await openNextAvailableChapter(context.identity, context.oldVideo, false, { sequential: true });
    }, RESUME_DELAY_MS);
  }

  async function startFirstIncompleteDiscovery(reason) {
    const courseCode = courseCodeFromUrl();
    if (!enabled || !courseCode) {
      setResumeDiscoveryStatus(
        !enabled
          ? t`Attiva l’avanzamento automatico per usare il segnalibro.`
          : t`Apri la pagina delle lezioni di un corso prima di avviare la ricerca.`,
        "fallback",
      );
      return;
    }

    if (
      readChapterRecovery()?.currentIdentity ||
      readSessionConflictRecovery() ||
      readWatchValidationRecovery()
    ) {
      log(
        "First-incomplete discovery skipped while a protected playback recovery is active.",
      );
      setResumeDiscoveryStatus(
        t`Ripristino della riproduzione in corso. Riprova tra qualche istante.`,
        "fallback",
      );
      return;
    }

    if (smartResumeRunning) {
      log("Duplicate first-incomplete bookmark request ignored:", reason);
      return;
    }

    if (collectingCourseMaterials || courseBatchRunning() || busy) {
      log(
        "First-incomplete bookmark unavailable because another PlumePilot operation is running.",
      );
      setResumeDiscoveryStatus(
        t`Un’altra operazione di PlumePilot è in corso. Riprova al termine.`,
        "fallback",
      );
      return;
    }

    smartResumeRunning = true;
    const generation = ++smartResumeGeneration;
    clearTimeout(timer);
    timer = null;
    objectivesSelectionEpoch++;

    try {
      log("Starting first-incomplete discovery:", reason);
      setResumeDiscoveryStatus(
        t`Preparazione del segnalibro: ricerca dall’inizio del corso…`,
      );

      const currentIdentity = chapterIdentity(currentChapter(currentLesson()));
      const currentActivityCheck = currentIdentity
        ? { identity: currentIdentity, activity: visibleIncompleteActivity(currentIdentity) }
        : null;
      const isCancelled = () =>
        generation !== smartResumeGeneration ||
        courseCode !== courseCodeFromUrl() || !enabled || busy;
      await getPlaybackCourseIndex(courseCode, {forceRefresh: true, isCancelled});
      if (isCancelled()) return;

      const courseReady = await waitFor(
        () => (sections().length > 0 ? true : null),
        SMART_RESUME_READY_TIMEOUT_MS,
      );

      if (!courseReady || isCancelled()) {
        if (!courseReady && !isCancelled()) {
          log(
            "First-incomplete bookmark could not read the course structure.",
          );
          setResumeDiscoveryStatus(
            t`Struttura del corso non disponibile. Ricerca non avviata.`,
            "fallback",
          );
        }
        return;
      }

      const outline = await getPlaybackCourseOutline(courseCode, {
        isCancelled,
      });
      const startingEntry = outline?.[0] || null;

      if (!startingEntry || isCancelled()) {
        if (!isCancelled()) {
          setResumeDiscoveryStatus(
            t`Impossibile individuare il primo capitolo del corso.`,
            "fallback",
          );
        }
        return;
      }

      log(
        "First-incomplete bookmark starting from the beginning of the course:",
        startingEntry.identity,
      );

      const openedTarget = await openNextAvailableChapter(
        startingEntry.identity,
        video(),
        false,
        {
          includeCurrent: true,
          ignoreStopAtTests: false,
          skipCurrentTestBoundary: true,
          pendingTestsOnly: true,
          bookmarkSearch: true,
          masterRefreshed: true,
          currentActivityCheck,
          isCancelled,
        },
      );
      if (openedTarget === true && !isCancelled()) {
        window.postMessage({ type: "STUDYWING_ACHIEVEMENT_CLAIM_REQUEST", achievementId: "find-first-incomplete" }, "*");
      }
    } catch (error) {
      log("First-incomplete discovery failed safely:", error);
      setResumeDiscoveryStatus(
        t`Ricerca della prima attività incompleta non riuscita: ${error?.message || t`errore sconosciuto`}`,
        "fallback",
      );
    } finally {
      smartResumeRunning = false;
    }
  }

  async function resumeIfVideoAlreadyEnded() {
    if (smartResumeRunning) return;
    const v = video();
    const activeRow = currentLesson();

    if (lessonName(activeRow).toLowerCase() === "obiettivi") {
      log("Resume requested while Obiettivi is active.");
      resumeFromObjectives(activeRow);
      return;
    }

    if (!v) {
      log("Resume requested, but no video was found.");
      return;
    }
    if (activeRow) rememberPlaybackLesson(activeRow, v);
    const resumedLesson = playbackContext?.videoElement === v
      ? playbackContext
      : null;

    const playerReachedEnd =
      v.ended ||
      (Number.isFinite(v.duration) &&
        v.duration > 0 &&
        v.currentTime >= v.duration - 0.5);
    if (!playerReachedEnd) {
      log("Extension resumed. Current video is still in progress.");
      return;
    }

    log("Extension resumed with a player that has reached its end.");

    lastVideo = v;

    clearTimeout(timer);

    timer = setTimeout(async () => {
      if (!enabled) {
        return;
      }

      const lesson = await recoverPlaybackLesson(v);
      const stillFinished = video() === v && lesson &&
        (v.ended ||
          (Number.isFinite(v.duration) && v.duration > 0 &&
            v.currentTime >= v.duration - 0.5));
      const stableLesson = stillFinished &&
        (!resumedLesson || playbackLessonRow(resumedLesson) === lesson)
        ? lesson
        : null;

      if (!stableLesson) {
        log("Resume cancelled: page state did not stabilize.");
        return;
      }

      log("Resume state stable. Advancing from:", lessonName(stableLesson));

      await advance(v);
    }, RESUME_DELAY_MS);
  }

  function attach(v) {
    if (!v || v.dataset.pegasoAutoNextAttached === "1") return;
    v.dataset.pegasoAutoNextAttached = "1";
    v.addEventListener("play", () => {
      const row = currentLesson();
      if (row) rememberPlaybackLesson(row, v);
      // The platform may reuse the player for another video or a replay.
      // An old ended event must not suppress the next genuine video end.
      if (lastVideo === v && !v.ended &&
          (!Number.isFinite(v.duration) || v.currentTime < v.duration - 0.5)) {
        lastVideo = null;
      }
    });
    v.addEventListener("ended", () => {
      void captureEndedVideoProgress(v);
      if (!enabled || smartResumeRunning) {
        log("Video ended while automatic progression is paused.");
        return;
      }

      if (lastVideo === v) return;
      lastVideo = v;
      clearTimeout(timer);
      log("Video ended; advancing.");
      timer = setTimeout(() => {
        if (enabled) {
          advance(v);
        }
      }, DELAY_MS);
    });
    log("Attached to video.");
  }

  function scan() {
    document.querySelectorAll("video").forEach(attach);
    const activeRow = currentLesson();
    if (activeRow) rememberPlaybackLesson(activeRow);
    scheduleSessionConflictScan();
    if (!courseProgressState || courseProgressState.baselinePercent === null) {
      scheduleCourseProgressInitialization(250);
    }
  }

  new MutationObserver(scan).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  document.addEventListener("click", (event) => {
    const row = event.target?.closest?.("div.border-t");
    if (row && row.querySelector(":scope > div.cursor-pointer")) {
      // The player may be reused; bind this selection after the page updates it.
      setTimeout(() => {
        const selected = currentLesson();
        if (selected) rememberPlaybackLesson(selected);
      }, 0);
    }
  }, true);
  scan();
  verifySessionConflictRecoveryAfterReload();
  verifyWatchValidationRecoveryAfterReload();
  recoverAfterReload();
})();
