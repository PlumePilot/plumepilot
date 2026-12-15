if (!globalThis.PlumePilotThemes && typeof importScripts === "function") importScripts("theme-catalogue.js");
if (!globalThis.StudyWingAchievements && typeof importScripts === "function") importScripts("achievements.js");
if (!globalThis.StudyWingCommissionState && typeof importScripts === "function") importScripts("commission-state.js");
if (!globalThis.PlumePilotSounds && typeof importScripts === "function") importScripts("sound-settings.js");
if (!globalThis.PlumePilotWhatsNew && typeof importScripts === "function") importScripts("whats-new.js");
(() => {
  "use strict";
  const STUDYWING_DEBUG = false;
  const debugLog = (...values) => {
    if (STUDYWING_DEBUG) console.info(...values);
  };
  const OPERATION_KEY = "pegasoActiveOperation";
  const COMMISSION_HISTORY_DEFAULTS = {
    commissionExamTrackingInitialized: false,
    commissionExamTrackingInitializedByPlatform: {},
    commissionExamSnapshots: {},
    commissionUnseenExamIds: [],
    commissionExams: [],
    commissionExamsCapturedAt: null,
    commissionExamsCapturedAtByPlatform: {},
  };
  const COMMISSION_HISTORY_PREFIX = "commissionHistory:";
  const LEGACY_COMMISSION_KEYS = [...Object.keys(COMMISSION_HISTORY_DEFAULTS),
    "commissionCheckLease", "commissionCheckLeases"];
  const SUPPORTED_PLATFORM_IDS = new Set(["pegaso", "mercatorum", "utsr"]);
  const LESSON_COMPLETION_PENDING_KEY = "studywingPendingLessonCompletions";
  const SOUND_EVENT_MEMORY_KEY = "plumepilotPlayedSoundEvents";
  const SOUND_EVENT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  const soundApi = globalThis.PlumePilotSounds;
  const whatsNewApi = globalThis.PlumePilotWhatsNew;
  const COMMISSION_REENABLE_MIN_MS = 60 * 1000;
  const COMMISSION_LEASE_MS = 45 * 1000;
  const DOCUMENT_AGE_MS = 3 * 60 * 60 * 1000;
  const CONSTRUCTION_AGE_MS = 30 * 60 * 1000;
  const BUILD_LEASE_MS = 120_000;
  const BUILD_RENEWALS = 89;
  const MAX_OPERATION_AGE_MS = 2 * 60 * 60 * 1000;
  let operationQueue = Promise.resolve();
  let commissionQueue = Promise.resolve();
  let achievementQueue = Promise.resolve();
  let soundQueue = Promise.resolve();
  let offscreenCreation = null;

  chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason !== "update") return;
    retireLegacyExportStorage().catch(() => {});
    if (!whatsNewApi) return;
    const currentVersion = chrome.runtime.getManifest().version;
    if (currentVersion !== whatsNewApi.RELEASE.version) return;
    chrome.storage.local.set({ [whatsNewApi.PENDING_KEY]: currentVersion });
  });
  const storageGet = (key) => new Promise((resolve, reject) => chrome.storage.local.get(key, (result) => chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve(result[key] || null)));
  const storageGetMany = (defaults) => new Promise((resolve, reject) => chrome.storage.local.get(defaults, (result) => chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve(result)));
  const storageSet = (values) => new Promise((resolve, reject) => chrome.storage.local.set(values, () => chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve()));
  const storageRemove = (key) => new Promise((resolve) => chrome.storage.local.remove(key, resolve));
  function serialized(task) { const next = operationQueue.then(task, task); operationQueue = next.catch(() => {}); return next; }
  function serializedCommission(task) { const next = commissionQueue.then(task, task); commissionQueue = next.catch(() => {}); return next; }
  function serializedAchievement(task) { const next = achievementQueue.then(task, task); achievementQueue = next.catch(() => {}); return next; }
  function serializedSound(task) { const next = soundQueue.then(task, task); soundQueue = next.catch(() => {}); return next; }

  function safeCommissionText(value, maxLength = 800) {
    return typeof value === "string" ? value.slice(0, maxLength) : null;
  }

  function safeCommissionNumber(value) {
    if (value === null || value === undefined || value === "") return null;
    return Number.isFinite(Number(value)) ? Number(value) : null;
  }

  function normalizeCommissionExam(exam) {
    if (!exam || typeof exam !== "object") return null;
    const examId = safeCommissionNumber(exam.exam_id);
    if (examId === null) return null;
    const rejectMotivation = exam.reject_motivation && typeof exam.reject_motivation === "object"
      ? exam.reject_motivation.motivation
      : exam.reject_motivation;
    return {
      exam_id: examId,
      course_code: safeCommissionText(exam.course_code, 80),
      title_exam: safeCommissionText(exam.title_exam, 300),
      title_module: safeCommissionText(exam.title_module, 300),
      date_exam: safeCommissionText(exam.date_exam, 80),
      vote: safeCommissionNumber(exam.vote),
      status: safeCommissionNumber(exam.status),
      commission: safeCommissionText(exam.commission, 300),
      reject_motivation: safeCommissionText(rejectMotivation),
      result: safeCommissionText(exam.result, 120),
    };
  }

  function normalizedCourseCode(value) {
    return typeof value === "string" && /^[A-Za-z0-9_-]{3,80}$/.test(value)
      ? value
      : null;
  }


  function newlyUnlockedRewards(api, previousState, nextState) {
    const before = new Set(api.normalizeState(previousState).unlockedCosmeticIds);
    return api.normalizeState(nextState).unlockedCosmeticIds.filter((id) => !before.has(id));
  }

  async function isGamingActive() {
    const preferences = await storageGetMany({ visualStyle: "standard", extensionTheme: null });
    return globalThis.PlumePilotThemes.resolve(preferences).style === "gaming";
  }

  async function claimAchievementUnlocked(achievementId) {
      const api = globalThis.StudyWingAchievements;
      const definition = api.CATALOGUE.find((item) => item.id === achievementId);
      if (!definition) return { accepted: false, reason: "unknown-achievement" };
      if (!(await isGamingActive())) {
        return { accepted: false, reason: "gaming-inactive" };
      }
      const stored = await storageGet(api.STATE_KEY);
      const previous = api.view(stored);
      if (previous.state.claimedAchievementIds.includes(achievementId)) return { accepted: false, reason: "already-claimed", state: previous.state };
      const totalExp = Math.min(api.MAX_EXP, previous.state.totalExp + definition.exp);
      const state = api.normalizeState({ ...previous.state, totalExp, claimedAchievementIds: [...previous.state.claimedAchievementIds, achievementId] });
      await storageSet({ [api.STATE_KEY]: state });
      const next = api.view(state);
      return { accepted: true, achievement: definition, awardedExp: totalExp - previous.state.totalExp, state, newUnlockIds: newlyUnlockedRewards(api, previous.state, state), previousLevel: previous.level, level: next.level, crossedHalf: previous.expWithinLevel < 50 && next.expWithinLevel >= 50, levelUp: next.level > previous.level, capped: next.capped };
  }

  function claimAchievement(achievementId) {
    return serializedAchievement(() => claimAchievementUnlocked(achievementId));
  }

  function normalizedLessonCompletionSnapshot(message) {
    const platformId = normalizedPlatformId(message?.platformId);
    const lessonKey = typeof message?.lessonKey === "string" && /^[A-Za-z0-9_-]{3,80}:lesson:\d{1,4}$/.test(message.lessonKey)
      ? message.lessonKey
      : null;
    const courseCode = lessonKey?.match(/^([A-Za-z0-9_-]{3,80}):lesson:/)?.[1] || null;
    const chapters = Array.isArray(message?.chapters)
      ? message.chapters.map((chapter) => ({
        key: typeof chapter?.key === "string" ? chapter.key : "",
        percentage: Math.max(0, Math.min(100, Number(chapter?.percentage))),
      }))
      : [];
    if (
      !platformId ||
      !lessonKey ||
      !courseCode ||
      chapters.length < 1 ||
      chapters.length > 100 ||
      chapters.some((chapter) =>
        !new RegExp(`^${courseCode}:(?:route:\\d+:\\d+|lp:\\d+|order:\\d+)$`).test(chapter.key) ||
        !Number.isFinite(chapter.percentage)
      ) ||
      new Set(chapters.map((chapter) => chapter.key)).size !== chapters.length
    ) {
      return null;
    }
    chapters.sort((first, second) => first.key.localeCompare(second.key));
    return {
      platformId,
      lessonKey,
      storageKey: `${platformId}:${lessonKey}`,
      courseCode,
      chapters,
      signature: chapters.map((chapter) => chapter.key).join("\u001f"),
      allComplete: chapters.every((chapter) => chapter.percentage >= 100),
    };
  }

  function claimLessonCompletion(message) {
    return serializedAchievement(async () => {
      const snapshot = normalizedLessonCompletionSnapshot(message);
      if (!snapshot) return { accepted: false, reason: "invalid-lesson-snapshot" };
      const gamingActive = await isGamingActive();
      if (!gamingActive) return { accepted: false, reason: "gaming-inactive" };
      const achievementState = globalThis.StudyWingAchievements.normalizeState(
        await storageGet(globalThis.StudyWingAchievements.STATE_KEY),
      );
      if (achievementState.claimedAchievementIds.includes("complete-lesson")) {
        return { accepted: false, reason: "already-claimed", state: achievementState };
      }

      const pending = await storageGet(LESSON_COMPLETION_PENDING_KEY) || {};
      const legacyKey = snapshot.platformId === "pegaso" ? snapshot.lessonKey : null;
      const previous = pending[snapshot.storageKey] || (legacyKey ? pending[legacyKey] : null);
      const isCandidate = message?.candidate === true;
      if (!isCandidate && (!previous || previous.signature !== snapshot.signature)) {
        return { accepted: false, reason: "lesson-not-pending" };
      }

      if (!snapshot.allComplete) {
        if (!isCandidate) return { accepted: false, reason: "lesson-still-incomplete" };
        pending[snapshot.storageKey] = {
          platformId: snapshot.platformId,
          lessonKey: snapshot.lessonKey,
          courseCode: snapshot.courseCode,
          signature: snapshot.signature,
          chapterKeys: snapshot.chapters.map((chapter) => chapter.key),
          updatedAt: Date.now(),
        };
        if (legacyKey) delete pending[legacyKey];
        const keys = Object.keys(pending);
        if (keys.length > 200) {
          keys.sort((first, second) => Number(pending[second]?.updatedAt || 0) - Number(pending[first]?.updatedAt || 0));
          for (const key of keys.slice(150)) delete pending[key];
        }
        await storageSet({ [LESSON_COMPLETION_PENDING_KEY]: pending });
        return { accepted: false, reason: "lesson-pending-platform-confirmation" };
      }

      if (previous) {
        delete pending[snapshot.storageKey];
        if (legacyKey) delete pending[legacyKey];
        await storageSet({ [LESSON_COMPLETION_PENDING_KEY]: pending });
      }
      return claimAchievementUnlocked("complete-lesson");
    });
  }

  async function pendingLessonCompletions(platformId, courseCode) {
    const platform = normalizedPlatformId(platformId);
    const course = normalizedCourseCode(courseCode);
    if (!platform || !course) return { accepted: false, reason: "invalid-course", candidates: [] };
    const pending = await storageGet(LESSON_COMPLETION_PENDING_KEY) || {};
    const achievementState = globalThis.StudyWingAchievements.normalizeState(
      await storageGet(globalThis.StudyWingAchievements.STATE_KEY),
    );
    if (achievementState.claimedAchievementIds.includes("complete-lesson")) {
      if (Object.keys(pending).length) await storageRemove(LESSON_COMPLETION_PENDING_KEY);
      return { accepted: true, candidates: [] };
    }
    const candidates = Object.entries(pending)
      .filter(([, entry]) => {
        const entryPlatform = normalizedPlatformId(entry?.platformId) || "pegaso";
        return entryPlatform === platform && entry?.courseCode === course && Array.isArray(entry.chapterKeys);
      })
      .slice(0, 50)
      .map(([storedKey, entry]) => ({
        lessonKey: typeof entry.lessonKey === "string" ? entry.lessonKey : storedKey,
        chapterKeys: entry.chapterKeys.slice(0, 100),
      }));
    return { accepted: true, candidates };
  }

  function claimChapterVideoCompletion(message) {
    return serializedAchievement(async () => {
      const api = globalThis.StudyWingAchievements;
      const platformId = normalizedPlatformId(message?.platformId);
      const chapterKey = typeof message.chapterKey === "string" && /^[A-Za-z0-9_-]{3,80}:(?:route:\d+:\d+|lp:\d+|order:\d+)$/.test(message.chapterKey)
        ? message.chapterKey
        : null;
      const videos = Array.isArray(message.videos)
        ? message.videos.map((video) => ({
          id: Number(video?.id),
          percentage: Math.max(0, Math.min(100, Number(video?.percentage))),
        }))
        : [];
      const videoIds = videos.map((video) => video.id);
      if (
        !platformId ||
        !chapterKey ||
        videos.length < 1 ||
        videos.length > 100 ||
        videos.some((video) => !Number.isInteger(video.id) || video.id <= 0 || !Number.isFinite(video.percentage)) ||
        new Set(videoIds).size !== videoIds.length
      ) {
        return { accepted: false, reason: "invalid-chapter-video-snapshot" };
      }
      videos.sort((first, second) => first.id - second.id);
      const signature = videos.map((video) => video.id).join(",");
      const allComplete = videos.every((video) => video.percentage >= 100);
      const stored = await storageGet(api.STATE_KEY);
      const previousView = api.view(stored);
      const state = previousView.state;
      const progress = { ...(state.videoChapterProgress || {}) };
      const progressKey = `${platformId}:${chapterKey}`;
      const legacyKey = platformId === "pegaso" ? chapterKey : null;
      const previous = progress[progressKey] || (legacyKey ? progress[legacyKey] : null);
      const now = Date.now();
      const storeObservedState = async (entry, reason) => {
        progress[progressKey] = entry;
        if (legacyKey) delete progress[legacyKey];
        const keys = Object.keys(progress);
        if (keys.length > 1200) {
          keys.sort((first, second) => Number(progress[second]?.updatedAt || 0) - Number(progress[first]?.updatedAt || 0));
          for (const key of keys.slice(900)) delete progress[key];
        }
        const observedState = api.normalizeState({ ...state, videoChapterProgress: progress });
        await storageSet({ [api.STATE_KEY]: observedState });
        return { accepted: false, reason, state: observedState };
      };

      if (previous?.resolved === true) {
        return storeObservedState({ ...previous, updatedAt: now }, "chapter-already-resolved");
      }

      if (!previous || previous.signature !== signature) {
        return storeObservedState({
          signature,
          videoCount: videos.length,
          eligible: !allComplete,
          resolved: allComplete,
          updatedAt: now,
        }, previous ? "video-set-rebased" : "baseline-established");
      }

      if (!allComplete) {
        return storeObservedState({ ...previous, updatedAt: now }, "chapter-incomplete");
      }

      const completedEntry = { ...previous, resolved: true, updatedAt: now };
      progress[progressKey] = completedEntry;
      if (legacyKey) delete progress[legacyKey];
      const keys = Object.keys(progress);
      if (keys.length > 1200) {
        keys.sort((first, second) => Number(progress[second]?.updatedAt || 0) - Number(progress[first]?.updatedAt || 0));
        for (const key of keys.slice(900)) delete progress[key];
      }
      const gamingActive = await isGamingActive();
      if (previous.eligible !== true || !gamingActive || state.totalExp >= api.MAX_EXP) {
        const observedState = api.normalizeState({ ...state, videoChapterProgress: progress });
        await storageSet({ [api.STATE_KEY]: observedState });
        return { accepted: false, reason: previous.eligible !== true ? "chapter-ineligible" : !gamingActive ? "gaming-inactive" : "exp-capped", state: observedState };
      }
      const videoCount = Math.max(1, Math.floor(Number(previous.videoCount) || videos.length));
      const totalExp = Math.min(api.MAX_EXP, state.totalExp + videoCount);
      const nextState = api.normalizeState({ ...state, totalExp, videoChapterProgress: progress });
      await storageSet({ [api.STATE_KEY]: nextState });
      const nextView = api.view(nextState);
      return { accepted: true, achievement: { id: "chapter-video-completion", title: "Video del capitolo completati" }, videoCount, awardedExp: totalExp - state.totalExp, state: nextState, newUnlockIds: newlyUnlockedRewards(api, state, nextState), previousLevel: previousView.level, level: nextView.level, crossedHalf: previousView.level === nextView.level && previousView.expWithinLevel < 50 && nextView.expWithinLevel >= 50, levelUp: nextView.level > previousView.level, capped: nextView.capped };
    });
  }

  function normalizedPlatformId(value) {
    return SUPPORTED_PLATFORM_IDS.has(value) ? value : null;
  }

  const COMMISSION_COMMANDS = new Set([
    "PEGASO_COMMISSION_CHECK_CLAIM", "PEGASO_COMMISSION_CHECK_RELEASE", "PEGASO_COMMISSION_PAYLOAD_STORE",
    "PEGASO_COMMISSION_OBSERVATION_GET", "PEGASO_COMMISSION_OBSERVATION_REVOKE",
    "PEGASO_COMMISSION_MARK_SEEN", "PEGASO_CLEAR_COMMISSION_MEMORY_ALL_TABS",
  ]);
  // Only live leases are bound to a source document. The legacy history is a
  // presentation feature and carries no provider or account authority.
  const commissionDocuments = new Map();

  function sameCommissionDocument(record, source) {
    return sameDocument(record?.source, source) && record.source.commissionGeneration === source.commissionGeneration;
  }

  function commissionHistoryStorage(domain) {
    const [incognito, container] = JSON.parse(domain);
    if (!incognito && (container === null || container === "firefox-default")) {
      return {
        read: () => storageGetMany(COMMISSION_HISTORY_DEFAULTS),
        write: storageSet,
        clear: () => chrome.storage.local.remove(LEGACY_COMMISSION_KEYS),
      };
    }
    const storage = incognito ? chrome.storage.session : chrome.storage.local;
    const key = COMMISSION_HISTORY_PREFIX + domain;
    return {
      read: async () => ({ ...COMMISSION_HISTORY_DEFAULTS, ...(await storage.get(key))[key] }),
      write: history => storage.set({ [key]: history }),
      clear: () => storage.remove(key),
    };
  }

  async function signalCommissionChange() {
    try { await storageSet({ commissionObservationChanged: crypto.randomUUID() }); }
    catch { /* The next menu read can recover the committed state. */ }
  }

  function commissionExamKey(exam) {
    const platformId = normalizedPlatformId(exam?.platformId) || "pegaso";
    const examId = Number(exam?.exam_id);
    return Number.isFinite(examId) ? `${platformId}:${examId}` : null;
  }

  function compareCommissionHistory(stored, platformId, platformExams, capturedAt) {
    const commissionStates = globalThis.StudyWingCommissionState;
    const previousSnapshots = stored.commissionExamSnapshots && typeof stored.commissionExamSnapshots === "object"
      ? stored.commissionExamSnapshots
      : {};
    const initializedByPlatform = stored.commissionExamTrackingInitializedByPlatform &&
      typeof stored.commissionExamTrackingInitializedByPlatform === "object"
      ? { ...stored.commissionExamTrackingInitializedByPlatform }
      : {};
    if (stored.commissionExamTrackingInitialized === true && initializedByPlatform.pegaso !== true) {
      initializedByPlatform.pegaso = true;
    }
    const initialized = initializedByPlatform[platformId] === true;
    const existingExams = Array.isArray(stored.commissionExams)
      ? stored.commissionExams
          .map((exam) => exam && typeof exam === "object"
            ? { ...exam, platformId: normalizedPlatformId(exam.platformId) || "pegaso" }
            : null)
          .filter(Boolean)
      : [];
    const previousExams = new Map(existingExams.map((exam) => [commissionExamKey(exam), exam]));
    const nextSnapshots = { ...previousSnapshots };
    for (const key of Object.keys(nextSnapshots)) {
      if (key.startsWith(`${platformId}:`)) delete nextSnapshots[key];
    }
    const newlyChangedIds = [];
    let notifySound = false;
    for (const exam of platformExams) {
      const key = commissionExamKey(exam);
      if (!key) continue;
      const snapshot = commissionStates.createSnapshot(exam);
      nextSnapshots[key] = snapshot;
      if (!initialized) continue;
      const previousSnapshot = commissionStates.normalizeStoredSnapshot(
        previousSnapshots[key] ?? (platformId === "pegaso" ? previousSnapshots[String(exam.exam_id)] : null),
        previousExams.get(key),
      );
      if (commissionStates.shouldNotifyChange(previousSnapshot, snapshot)) newlyChangedIds.push(key);
      if (previousSnapshot?.state === commissionStates.STATES.PENDING && snapshot.state !== commissionStates.STATES.PENDING) {
        notifySound = true;
      }
    }
    const currentPlatformKeys = new Set(platformExams.map(commissionExamKey).filter(Boolean));
    const normalizedStoredUnseen = (Array.isArray(stored.commissionUnseenExamIds) ? stored.commissionUnseenExamIds : [])
      .map((value) => {
        if (typeof value === "string" && /^(?:pegaso|mercatorum|utsr):\d+$/.test(value)) return value;
        const legacyId = Number(value);
        return Number.isFinite(legacyId) ? `pegaso:${legacyId}` : null;
      })
      .filter(Boolean);
    const unseen = [...new Set([
      ...normalizedStoredUnseen.filter((key) => !key.startsWith(`${platformId}:`) || currentPlatformKeys.has(key)),
      ...newlyChangedIds,
    ])];
    const exams = [
      ...existingExams.filter((exam) => exam.platformId !== platformId),
      ...platformExams,
    ];
    initializedByPlatform[platformId] = true;
    const capturedAtByPlatform = stored.commissionExamsCapturedAtByPlatform &&
      typeof stored.commissionExamsCapturedAtByPlatform === "object"
      ? { ...stored.commissionExamsCapturedAtByPlatform, [platformId]: capturedAt }
      : { [platformId]: capturedAt };
    return {
      history: {
        commissionExams: exams,
        commissionExamsCapturedAt: capturedAt,
        commissionExamsCapturedAtByPlatform: capturedAtByPlatform,
        commissionExamSnapshots: nextSnapshots,
        commissionExamTrackingInitialized: true,
        commissionExamTrackingInitializedByPlatform: initializedByPlatform,
        commissionUnseenExamIds: unseen,
      },
      notifySound,
    };
  }

  async function dispatchCommission(message, sender) {
    const popup = await popupOperationTab(message, sender);
    const caller = popup ? null : await operationCaller(message, sender);
    const source = caller?.role === "source" ? caller.source : null;
    const domain = popup ? partition(popup) : source?.partition;
    if (!domain) return deniedOperation();
    const historyStorage = commissionHistoryStorage(domain);

    if (message.type === "PEGASO_CLEAR_COMMISSION_MEMORY_ALL_TABS") {
      for (const [tabId, record] of commissionDocuments) {
        if (record.source.partition === domain) commissionDocuments.delete(tabId);
      }
      const tabs = await queryTabs();
      await Promise.allSettled(tabs.filter(tab => partition(tab) === domain && Number.isInteger(tab.id))
        .map(tab => sendTabMessage(tab.id, { type: "PEGASO_CLEAR_COMMISSION_MEMORY" })));
      await historyStorage.clear();
      await signalCommissionChange();
      return { accepted: true };
    }

    const enabled = await storageGet("commissionCheckEnabled") === true;
    if (source && (!id(source.commissionGeneration) ||
        !sameCommissionDocument({ source }, await sourceBinding(await tabInfo(source.tabId), source.documentId)))) {
      return deniedOperation();
    }
    if (message.type === "PEGASO_COMMISSION_OBSERVATION_GET") {
      if (!enabled) return { accepted: true, commissionCheckEnabled: false };
      const stored = await historyStorage.read();
      return { accepted: true, commissionCheckEnabled: true,
        commissionExams: stored.commissionExams, commissionExamsCapturedAt: stored.commissionExamsCapturedAt,
        commissionUnseenExamIds: stored.commissionUnseenExamIds };
    }
    if (message.type === "PEGASO_COMMISSION_MARK_SEEN" && enabled) {
      const stored = await historyStorage.read();
      await historyStorage.write({ ...stored, commissionUnseenExamIds: [] });
      await signalCommissionChange();
      return { accepted: true };
    }
    if (!source) return deniedOperation();
    const { tabId } = source;
    const record = commissionDocuments.get(tabId);
    if (message.type === "PEGASO_COMMISSION_OBSERVATION_REVOKE") {
      commissionDocuments.delete(tabId);
      return { accepted: true };
    }
    const host = new URL(source.url).hostname;
    const platformId = [...SUPPORTED_PLATFORM_IDS].find(id => host === id + ".multiversity.click" ||
      host.endsWith("." + id + ".multiversity.click"));
    if (!platformId || message.platformId !== platformId) return deniedOperation();
    if (message.type === "PEGASO_COMMISSION_CHECK_RELEASE") {
      if (!sameCommissionDocument(record, source) || record.lease.id !== message.leaseId) return deniedOperation();
      commissionDocuments.delete(tabId);
      return { accepted: true };
    }
    if (!enabled) return deniedOperation();
    if (message.type === "PEGASO_COMMISSION_CHECK_CLAIM") {
      if (message.commissionGeneration !== source.commissionGeneration) return deniedOperation();
      const stored = await historyStorage.read();
      const now = Date.now();
      const capturedAt = stored.commissionExamsCapturedAtByPlatform?.[platformId];
      const { commissionEnabledAt: enabledAt, commissionCheckInterval } = await storageGetMany({
        commissionEnabledAt: null, commissionCheckInterval: null,
      });
      const reenabled = Number.isSafeInteger(enabledAt) && capturedAt < enabledAt && enabledAt <= now;
      const interval = reenabled ? COMMISSION_REENABLE_MIN_MS :
        globalThis.StudyWingCommissionState.checkIntervalMs(commissionCheckInterval);
      if (capturedAt > 0 && capturedAt <= now && now - capturedAt < interval) {
        return { accepted: false, nextCheckAt: capturedAt + interval };
      }
      for (const [key, entry] of commissionDocuments) {
        if (entry.lease.expiresAt <= now || (key === tabId && !sameCommissionDocument(entry, source))) {
          commissionDocuments.delete(key);
        }
      }
      const busy = [...commissionDocuments.values()].find(entry =>
        entry.source.partition === domain && entry.platformId === platformId);
      if (busy) return { accepted: false, nextCheckAt: busy.lease.expiresAt };
      if (!commissionDocuments.has(tabId) && commissionDocuments.size >= 32) return deniedOperation();
      const lease = { id: crypto.randomUUID(), expiresAt: now + COMMISSION_LEASE_MS };
      commissionDocuments.set(tabId, { source, platformId, lease });
      return { accepted: true, leaseId: lease.id, expiresAt: lease.expiresAt };
    }
    if (!sameCommissionDocument(record, source) || record.lease.id !== message.leaseId ||
        record.lease.expiresAt <= Date.now() ||
        !Array.isArray(message.exams) || message.exams.length > 200) return deniedOperation();
    const exams = message.exams.map(normalizeCommissionExam);
    if (exams.some(exam => !exam)) return deniedOperation();
    const seen = new Set();
    for (const { exam_id } of exams) {
      if (!Number.isSafeInteger(exam_id) || exam_id <= 0 || seen.has(exam_id)) return deniedOperation();
      seen.add(exam_id);
    }
    const stored = await historyStorage.read();
    if (await storageGet("commissionCheckEnabled") !== true) return deniedOperation();
    const current = await sourceBinding(await tabInfo(tabId), source.documentId);
    const capturedAt = Date.now();
    if (!sameCommissionDocument(record, current) || record.lease.expiresAt <= capturedAt) return deniedOperation();
    const { history, notifySound } = compareCommissionHistory(stored, platformId,
      exams.map(exam => ({ ...exam, platformId })), capturedAt);
    await historyStorage.write(history);
    commissionDocuments.delete(tabId);
    await signalCommissionChange();
    return { accepted: true, capturedAt, soundEventId: notifySound ? "commission:" + record.lease.id : null };
  }

  function retireCommissionTab(tabId, windowClosing = false, navigatedTo) {
    return serializedCommission(async () => {
      if (navigatedTo === undefined || commissionDocuments.get(tabId)?.source.url !== pageUrl(navigatedTo)) {
        commissionDocuments.delete(tabId);
      }
      if (!windowClosing || (await queryTabs()).some(tab => tab.incognito)) return;
      const records = await chrome.storage.session.get(null);
      const privateHistoryKeys = Object.keys(records).filter(key => key.startsWith(COMMISSION_HISTORY_PREFIX + "[true,"));
      if (privateHistoryKeys.length) await chrome.storage.session.remove(privateHistoryKeys);
    });
  }

  // Session storage is extension-only. Menus receive a status projection.
  const JOB_PREFIX = "pegasoExportJob:";
  const BUILDERS = { materials: "materials-builder.html", tests: "test-builder.html",
    pdf: "pdf-builder.html", epub: "epub-builder.html" };
  const BATCH_KINDS = new Set(["turbo", "objectives"]);
  const OPERATION_MESSAGES = new Set([
    "GET_OPERATION", "SOURCE_PAGE_READY", "ACQUIRE_OPERATION", "START_EXPORT", "START_TEST_EXPORT",
    "CANCEL_EXPORT", "INVALIDATE_MATERIAL_CACHE", "UPDATE_OPERATION", "RELEASE_OPERATION",
    "OPEN_EXPORT_BUILDER", "CLAIM_EXPORT_JOB", "VALIDATE_BUILD", "BEGIN_BUILD", "RENEW_BUILD", "COMMIT_BUILD",
  ].map(name => "PEGASO_" + name));
  const MAX_COLLECTION_ROWS = 1200;
  const MAX_COLLECTION_BYTES = 4 * 1024 * 1024;
  const id = value => typeof value === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(value);
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const text = (value, limit) => typeof value === "string" && value.length <= limit;
  const deniedOperation = () => ({ accepted: false });
  const sessionGet = async key => (await chrome.storage.session.get(key))[key] ?? null;
  const sessionSet = values => chrome.storage.session.set(values);
  const sessionRemove = keys => chrome.storage.session.remove(keys);
  const tabInfo = async tabId => {
    try { return await chrome.tabs.get(tabId); }
    catch { return null; }
  };
  const partition = tab => typeof tab?.incognito === "boolean" &&
    (tab.cookieStoreId === undefined || /^[\w-]{1,48}$/.test(tab.cookieStoreId))
    ? JSON.stringify([tab.incognito, tab.cookieStoreId ?? null]) : null;
  const sameDocument = (a, b) => Boolean(a && b && a.tabId === b.tabId && a.partition === b.partition &&
    a.url === b.url && a.token === b.token && (a.documentId == null || b.documentId == null || a.documentId === b.documentId));
  const sameAcademicDocument = (a, b) => sameDocument(a, b) && a.academicGeneration === b.academicGeneration;
  const sameTarget = (a, b) => Boolean(a && b && a.tabId === b.tabId && a.partition === b.partition && a.url === b.url);
  const sourceUrl = url => /^https:\/\/(?:[a-z\d-]+\.)*(?:pegaso|mercatorum|utsr)\.multiversity\.click(?::443)?(?:\/|$)/i.test(url);
  const pageUrl = url => {
    try { const page = new URL(url); page.hash = ""; return page.href; }
    catch { return ""; }
  };
  const expired = operation => Date.now() - operation.startedAt >= (BATCH_KINDS.has(operation.kind) ? MAX_OPERATION_AGE_MS : DOCUMENT_AGE_MS);
  const matchesTab = (tab, binding) => !tab?.discarded && tab?.id === binding.tabId &&
    (tab.url === undefined || pageUrl(tab.url) === binding.url) && partition(tab) === binding.partition;

  async function sourceBinding(tab, documentId) {
    if (!tab || (tab.url !== undefined && !sourceUrl(tab.url)) || tab.discarded || !partition(tab)) return null;
    const options = documentId ? { documentId } : { frameId: 0 };
    const proof = await sendTabMessage(tab.id, { type: "PEGASO_OPERATION_DOCUMENT" }, options).catch(() => null);
    const url = pageUrl(proof?.url);
    const binding = { tabId: tab.id, partition: partition(tab), url, token: proof?.token, documentId: documentId ?? null,
      ...(id(proof?.commissionGeneration) && { commissionGeneration: proof.commissionGeneration }),
      ...(id(proof?.academicGeneration) && { academicGeneration: proof.academicGeneration }) };
    return id(proof?.token) && sourceUrl(url) && matchesTab(tab, binding) && matchesTab(await tabInfo(tab.id), binding)
      ? binding : null;
  }

  async function popupOperationTab(message, sender) {
    if (sender?.id !== chrome.runtime.id || (sender.documentLifecycle && sender.documentLifecycle !== "active") ||
        sender.tab || (sender.frameId !== 0 && sender.frameId !== undefined) ||
        sender.url !== chrome.runtime.getURL("popup.html") ||
        !Number.isInteger(message.popupWindowId) || typeof message.popupIncognito !== "boolean") return null;
    const [tab] = await chrome.tabs.query({ active: true, windowId: message.popupWindowId });
    if (!tab || tab.windowId !== message.popupWindowId || tab.incognito !== message.popupIncognito ||
        (typeof sender.incognito === "boolean" && sender.incognito !== tab.incognito) ||
        (message.sourceTabId !== undefined && message.sourceTabId !== tab.id)) return null;
    return tab;
  }

  async function operationCaller(message, sender) {
    if (sender?.id !== chrome.runtime.id || (sender.documentLifecycle && sender.documentLifecycle !== "active")) return null;
    if (!sender.tab) {
      const source = await sourceBinding(await popupOperationTab(message, sender));
      return source && { role: "popup", source };
    }
    if (sender.frameId !== 0 || !Number.isInteger(sender.tab?.id) || !id(message.documentToken) ||
        (message.sourceTabId !== undefined && message.sourceTabId !== sender.tab.id)) return null;
    const tab = await tabInfo(sender.tab.id);
    if (!tab || tab.discarded || !partition(tab) || partition(tab) !== partition(sender.tab) ||
        (typeof sender.incognito === "boolean" && sender.incognito !== tab.incognito)) return null;
    const senderUrl = pageUrl(sender.url);
    const url = pageUrl(tab.url ?? sender.url);
    if (sourceUrl(senderUrl) && sourceUrl(url) && new URL(senderUrl).origin === new URL(url).origin) {
      const source = await sourceBinding(tab, sender.documentId);
      return source?.token === message.documentToken ? { role: "source", source } : null;
    }

    const binding = { tabId: tab.id, partition: partition(tab), url, token: message.documentToken,
      documentId: sender.documentId ?? null };
    if (senderUrl !== url || typeof sender.url !== "string") return null;
    for (const [collection, page] of Object.entries(BUILDERS)) {
      const prefix = chrome.runtime.getURL(page) + "?job=";
      if (!url.startsWith(prefix) || !id(url.slice(prefix.length))) continue;
      const jobKey = JOB_PREFIX + url.slice(prefix.length);
      const job = await sessionGet(jobKey);
      if (job?.collection === collection && sameTarget(job.builder, binding) &&
          (!job.builder.token || sameDocument(job.builder, binding))) {
        return { role: "builder", source: job.source, binding, jobKey, job };
      }
    }
    return null;
  }

  const operationStatus = operation => operation && ({
    id: operation.id, kind: operation.kind, phase: operation.phase, message: operation.message,
    sourceTabId: operation.source.tabId, builderTabId: operation.builder?.tabId,
    startedAt: operation.startedAt,
  });
  const visibleOperation = (operation, caller) => sameAcademicDocument(operation?.source, caller.source) ? operationStatus(operation) : null;

  async function signalOperationChange() {
    // Contains no ownership or status data. Read the projection through the dispatcher.
    try { await storageSet({ pegasoOperationChanged: crypto.randomUUID() }); }
    catch { /* A UI notification failure cannot roll back an operation. */ }
  }

  async function saveOperation(operation, extra = {}) {
    await sessionSet({ ...extra, [OPERATION_KEY]: operation });
    await signalOperationChange();
    return { accepted: true, operation: operationStatus(operation) };
  }

  async function clearOperation(operation, dropJob = false) {
    await sessionRemove(dropJob && operation.jobKey ? [operation.jobKey, OPERATION_KEY] : OPERATION_KEY);
    await signalOperationChange();
    return { accepted: true };
  }

  async function liveSource(source) {
    const current = await sourceBinding(await tabInfo(source.tabId), source.documentId);
    return sameAcademicDocument(current, source);
  }

  async function retireAbandoned(operation) {
    if (!operation) return null;
    const owner = operation.builder ?? operation.source;
    const tab = await tabInfo(owner.tabId);
    if (operation.phase === "opening" && operation.builder && tab) return operation;
    if (operation.phase !== "opening" && tab && partition(tab) === owner.partition &&
        (tab.url === undefined || pageUrl(tab.url) === owner.url)) {
      if (operation.builder) return operation;
      const current = await sourceBinding(tab);
      // A temporarily unavailable proof cannot establish abandonment.
      if (!current || sameAcademicDocument(current, owner)) return operation;
    }
    // Local bookkeeping only. Never replay, acknowledge a download, or infer a provider outcome.
    await clearOperation(operation, true);
    return null;
  }

  async function cleanupClosedTab(tabId) {
    const operation = await sessionGet(OPERATION_KEY);
    const ownerTabId = operation?.builder?.tabId ?? operation?.source?.tabId;
    if (ownerTabId === tabId) await clearOperation(operation, true);
    const state = await chrome.storage.session.get(null);
    const keys = Object.keys(state).filter(key => key.startsWith(JOB_PREFIX) && state[key]?.builder?.tabId === tabId);
    if (keys.length) await sessionRemove(keys);
  }

  function startingMessage(kind) {
    if (kind === "turbo") return "Avvio dei test automatici…";
    if (kind === "objectives") return "Avvio del completamento degli Obiettivi…";
    if (kind === "tests") return "Avvio della raccolta dei test di autovalutazione…";
    if (kind === "materials") return "Avvio della raccolta delle dispense del corso…";
    return `Avvio della raccolta delle dispense per il ${kind.toUpperCase()}…`;
  }

  async function acquireOperation(kind, caller, existing) {
    existing = await retireAbandoned(existing);
    if (existing) return { accepted: false, operation: visibleOperation(existing, caller) };
    if (!await liveSource(caller.source)) return deniedOperation();
    const operation = { id: crypto.randomUUID(), kind, startedAt: Date.now(),
      phase: BATCH_KINDS.has(kind) ? "running" : "collecting", message: startingMessage(kind), source: caller.source };
    if (caller.role === "builder") {
      Object.assign(operation, { phase: "building", message: `Creazione ${kind.toUpperCase()} in corso…`,
        builder: caller.binding, jobKey: caller.jobKey, reusableJob: true });
    }
    return saveOperation(operation);
  }

  function sendToSource(source, message) {
    return sendTabMessage(source.tabId, { ...message, documentToken: source.token, documentUrl: source.url, academicGeneration: source.academicGeneration },
      source.documentId ? { documentId: source.documentId } : { frameId: 0 });
  }

  async function retireLegacyExportStorage() {
    // Older versions used these exact local keys. The new dispatcher never reads them.
    const stored = await chrome.storage.local.get(null);
    const legacy = stored[OPERATION_KEY];
    const keys = Object.entries(stored).filter(([key, job]) =>
      key.startsWith(JOB_PREFIX) && id(key.slice(JOB_PREFIX.length)) && object(job) &&
      Object.hasOwn(BUILDERS, job.format) && id(job.operationId) && Number.isInteger(job.courseTabId) &&
      Array.isArray(job[job.format === "tests" ? "tests" : "materials"])).map(([key]) => key);
    if (object(legacy) && id(legacy.id) && Number.isInteger(legacy.sourceTabId) &&
        Number.isFinite(legacy.startedAt) && (Object.hasOwn(BUILDERS, legacy.kind) || BATCH_KINDS.has(legacy.kind)) &&
        ["collecting", "running", "stopping", "building"].includes(legacy.phase)) keys.push(OPERATION_KEY);
    if (keys.length) await chrome.storage.local.remove(keys);
  }

  function collectionPayload(payload, kind) {
    const field = kind === "tests" ? "tests" : "materials";
    const invalid = { reason: "invalid-collection" };
    const limit = { reason: "collection-limit" };
    if (!object(payload) || !Array.isArray(payload[field]) || !payload[field].length || !Array.isArray(payload.missing)) {
      return invalid;
    }
    if (payload[field].length > MAX_COLLECTION_ROWS || payload.missing.length > MAX_COLLECTION_ROWS) return limit;
    // Bound serialized storage use and nested work before inspecting individual rows.
    let bytes = 0;
    const pending = [[payload, 0]];
    while (pending.length) {
      const [value, depth] = pending.pop();
      // Answer image records are at depth 8, with URL/title strings one level below.
      if (value && typeof value === "object") {
        if (depth > 8) return limit;
        const entries = Object.entries(value);
        bytes += entries.length * 4 + 2;
        if (entries.length > MAX_COLLECTION_ROWS || bytes > MAX_COLLECTION_BYTES) return limit;
        for (const [key, child] of entries) {
          if (["__proto__", "constructor", "prototype"].includes(key)) return invalid;
          bytes += key.length * 6;
          pending.push([child, depth + 1]);
        }
      } else {
        bytes += typeof value === "string" ? value.length * 6 : 32;
      }
      if (bytes > MAX_COLLECTION_BYTES) return limit;
    }
    let exceeded = false;
    const boundedText = (value, length) => {
      if (typeof value === "string" && value.length > length) exceeded = true;
      return text(value, length);
    };
    const boundedList = (value, length) => {
      if (Array.isArray(value) && value.length > length) exceeded = true;
      return Array.isArray(value) && value.length <= length;
    };
    const label = row => object(row) && boundedText(row.chapter, 1500);
    const chapter = row => label(row) &&
      (row.section == null || boundedText(row.section, 1500)) &&
      (row.chapterTitle == null || boundedText(row.chapterTitle, 1500));
    const imageList = list => boundedList(list, 4) &&
      list.every(image => object(image) && boundedText(image.url, 8192) && boundedText(image.title, 1000));
    const validRow = kind === "tests"
      ? row => chapter(row) && boundedList(row.questions, 200) && row.questions.length > 0 &&
        row.questions.every(q => object(q) && boundedText(q.question, 6000) && imageList(q.images) &&
          boundedList(q.answers, 20) && q.answers.length >= 2 &&
          (q.correctPosition == null || (Number.isInteger(q.correctPosition) && q.correctPosition > 0 &&
            q.correctPosition <= q.answers.length)) &&
          q.answers.every(a => object(a) && boundedText(a.answer, 6000) && imageList(a.images)))
      : row => chapter(row) && boundedText(row.url, 8192) && (row.cacheKey == null || boundedText(row.cacheKey, 256));
    if (!boundedText(payload.courseTitle, 1000) || !payload[field].every(validRow) ||
        !payload.missing.every(row => label(row) && boundedText(row.reason, 1500))) return exceeded ? limit : invalid;
    return { payload: { courseTitle: payload.courseTitle, [field]: payload[field], missing: payload.missing } };
  }

  async function openBuilder(operation, payload) {
    const jobId = crypto.randomUUID();
    const jobKey = JOB_PREFIX + jobId;
    const url = chrome.runtime.getURL(BUILDERS[operation.kind]) + "?job=" + jobId;
    await saveOperation({ ...operation, phase: "opening", jobKey });
    let tab;
    let navigationAttempted = false;
    try {
      const source = await tabInfo(operation.source.tabId);
      if (!matchesTab(source, operation.source)) throw new Error("source");
      tab = await chrome.tabs.create({ url: "about:blank", windowId: source.windowId, openerTabId: source.id });
      if (!Number.isInteger(tab?.id) || partition(tab) !== operation.source.partition ||
          !await liveSource(operation.source)) throw new Error("builder-context");
      const builder = { tabId: tab.id, partition: partition(tab), url };
      const job = { collection: operation.kind, operationId: operation.id, startedAt: operation.startedAt,
        builder, source: operation.source, payload,
        cacheKeys: [...new Set((payload.materials || []).map(row => row.cacheKey).filter(Boolean))] };
      await saveOperation({ ...operation, phase: "opening", builder, jobKey });
      navigationAttempted = true;
      await chrome.tabs.update(tab.id, { url });
      // Claims use the same queue and cannot read the job before the assignment commits.
      return await saveOperation({ ...operation, phase: "building", builder, jobKey }, { [jobKey]: job });
    } catch {
      if (Number.isInteger(tab?.id)) {
        const current = await tabInfo(tab.id);
        if (current?.url === "about:blank" || current?.url === url) {
          try { await chrome.tabs.remove(tab.id); }
          catch { if (navigationAttempted) return deniedOperation(); }
        } else if (navigationAttempted) return deniedOperation();
      }
      await clearOperation({ ...operation, jobKey }, true);
      return { accepted: false, outcome: "builder-unavailable" };
    }
  }

  async function dispatchOperation(message, sender) {
    const type = message.type;
    const caller = await operationCaller(message, sender);
    if (!caller) return deniedOperation();
    const { role, source, binding, job } = caller;
    const operation = await sessionGet(OPERATION_KEY);
    if (type === "PEGASO_GET_OPERATION") {
      return { accepted: role !== "builder", operation: visibleOperation(operation, caller) };
    }
    if (type === "PEGASO_SOURCE_PAGE_READY") {
      if (role !== "source") return deniedOperation();
      if (operation && operation.source.tabId === source.tabId && operation.source.partition === source.partition &&
          !sameAcademicDocument(operation.source, source) && !operation.builder) {
        await retireAbandoned(operation);
      }
      return { accepted: true };
    }
    if (type === "PEGASO_ACQUIRE_OPERATION") {
      const allowed = role === "builder"
        ? sameDocument(job.builder, binding) && !expired(job) &&
          (job.collection === "materials" ? ["pdf", "epub"].includes(message.kind)
            : job.collection === "tests" && message.kind === "tests")
        : BATCH_KINDS.has(message.kind);
      return allowed ? acquireOperation(message.kind, caller, operation) : deniedOperation();
    }
    if (type === "PEGASO_START_EXPORT" || type === "PEGASO_START_TEST_EXPORT") {
      const isTests = type === "PEGASO_START_TEST_EXPORT";
      if (role === "builder" || (!isTests && !["materials", "pdf", "epub"].includes(message.format))) return deniedOperation();
      const kind = isTests ? "tests" : message.format;
      const result = await acquireOperation(kind, caller, operation);
      if (!result.accepted) return result;
      const response = await sendToSource(source, { type: isTests ? "PEGASO_COLLECT_COURSE_TESTS" : "PEGASO_COLLECT_COURSE_MATERIALS",
        format: kind, operationId: result.operation.id }).catch(() => null);
      if (response?.accepted) return result;
      // The collection may have started before its reply was lost.
      return deniedOperation();
    }
    if (type === "PEGASO_CLAIM_EXPORT_JOB") {
      if (role !== "builder" || !job.payload || expired(job) || !operation || expired(operation) ||
          operation.id !== job.operationId || operation.jobKey !== caller.jobKey || operation.phase !== "building" ||
          !await liveSource(source) || !matchesTab(await tabInfo(binding.tabId), binding)) return deniedOperation();
      const { payload, ...claimed } = job;
      await saveOperation({ ...operation, builder: binding }, {
        [caller.jobKey]: { ...claimed, builder: binding },
      });
      return { accepted: true, job: { ...payload, operationId: operation.id } };
    }

    if (!id(message.operationId) || operation?.id !== message.operationId) return deniedOperation();
    const owns = role === "builder"
      ? operation.jobKey === caller.jobKey && sameDocument(operation.builder, binding)
      : sameDocument(operation.source, source);
    if (!owns) return deniedOperation();
    if (type === "PEGASO_RELEASE_OPERATION") {
      if (role !== "builder" && (operation.builder || operation.phase === "opening" ||
          (role === "popup" && !BATCH_KINDS.has(operation.kind)))) return deniedOperation();
      const drop = role === "builder" && !operation.reusableJob && !["materials", "tests"].includes(job.collection);
      return clearOperation(operation, drop);
    }
    if (expired(operation)) return deniedOperation();

    switch (type) {
      case "PEGASO_UPDATE_OPERATION": {
        const patch = message.patch;
        if (role === "popup" || !object(patch) || !text(patch.message, 1500) ||
            !Object.keys(patch).every(key => key === "message" || key === "phase") ||
            (role === "source" && operation.builder)) return deniedOperation();
        const phase = Object.hasOwn(patch, "phase") ? patch.phase : operation.phase;
        if (phase !== operation.phase &&
            !(role === "source" && BATCH_KINDS.has(operation.kind) && operation.phase === "running" && phase === "stopping")) {
          return deniedOperation();
        }
        return saveOperation({ ...operation, phase, message: patch.message });
      }
      case "PEGASO_OPEN_EXPORT_BUILDER": {
        if (role !== "source" || !sameAcademicDocument(operation.source, source) || message.format !== operation.kind || !Object.hasOwn(BUILDERS, operation.kind)) return deniedOperation();
        if (operation.phase === "building") return { accepted: true, duplicate: true };
        if (operation.phase === "stopping") {
          await clearOperation(operation);
          return { accepted: false, outcome: "collection-cancelled" };
        }
        if (operation.phase !== "collecting") return deniedOperation();
        const result = collectionPayload(message.payload, operation.kind);
        if (result.payload) return openBuilder(operation, result.payload);
        // Ownership and phase have been verified. No builder was reserved.
        await clearOperation(operation);
        return { accepted: false, outcome: result.reason };
      }
      case "PEGASO_CANCEL_EXPORT": {
        if (role === "builder" || !Object.hasOwn(BUILDERS, operation.kind) ||
            !["collecting", "stopping"].includes(operation.phase)) return deniedOperation();
        if (operation.phase === "stopping") return { accepted: true, operation: operationStatus(operation) };
        const status = await saveOperation({ ...operation, phase: "stopping",
          message: operation.kind === "tests" ? "Interruzione della raccolta dei test…" : "Interruzione della raccolta delle dispense…" });
        const response = await sendToSource(source, { type: "PEGASO_CANCEL_EXPORT_COLLECTION", operationId: operation.id }).catch(() => null);
        return response?.accepted ? status : deniedOperation();
      }
      case "PEGASO_BEGIN_BUILD":
      case "PEGASO_RENEW_BUILD":
      case "PEGASO_VALIDATE_BUILD":
      case "PEGASO_COMMIT_BUILD": {
        if (role !== "builder" || operation.phase !== "building" || operation.published ||
            !await liveSource(source) || !matchesTab(await tabInfo(binding.tabId), binding) ||
            expired(operation) || expired(job)) return deniedOperation();
        const now = Date.now();
        const lease = operation.buildLease;
        if (type === "PEGASO_BEGIN_BUILD") {
          if (lease) return deniedOperation();
          const deadline = Math.min(now + CONSTRUCTION_AGE_MS, job.startedAt + DOCUMENT_AGE_MS);
          const buildLease = { deadline, until: Math.min(deadline, now + BUILD_LEASE_MS), renewals: 0 };
          await sessionSet({ [OPERATION_KEY]: { ...operation, buildLease } });
          return { accepted: true, ...buildLease, sourceTabId: source.tabId };
        }
        if (!lease || now >= lease.until || now >= lease.deadline) return deniedOperation();
        if (type === "PEGASO_RENEW_BUILD") {
          if (lease.renewals >= BUILD_RENEWALS || lease.until - now > BUILD_LEASE_MS / 2) return deniedOperation();
          const buildLease = { ...lease, until: Math.min(lease.deadline, now + BUILD_LEASE_MS), renewals: lease.renewals + 1 };
          await sessionSet({ [OPERATION_KEY]: { ...operation, buildLease } });
          return { accepted: true, ...buildLease };
        }
        if (type === "PEGASO_COMMIT_BUILD") {
          // A lost reply leaves publication uncertain and cannot authorize replay.
          await sessionSet({ [OPERATION_KEY]: { ...operation, published: true } });
          return { accepted: await liveSource(source) && matchesTab(await tabInfo(binding.tabId), binding) &&
            Date.now() < lease.until };
        }
        return { accepted: true };
      }
      case "PEGASO_INVALIDATE_MATERIAL_CACHE": {
        if (role !== "builder" || operation.phase !== "building" || !Array.isArray(message.cacheKeys) ||
            message.cacheKeys.length > MAX_COLLECTION_ROWS || !message.cacheKeys.every(key => text(key, 256) && job.cacheKeys.includes(key)) ||
            !await liveSource(source)) return deniedOperation();
        const cacheKeys = [...new Set(message.cacheKeys)];
        const response = await sendToSource(source, { type: "PEGASO_INVALIDATE_MATERIAL_CACHE", cacheKeys }).catch(() => null);
        return { accepted: response?.accepted === true, invalidated: response?.accepted ? cacheKeys.length : 0 };
      }
      default:
        return deniedOperation();
    }
  }

  function sendTabMessage(tabId, message, target = { frameId: 0 }) {
    return new Promise((resolve, reject) => chrome.tabs.sendMessage(tabId, message, target, (response) => chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve(response)));
  }
  function queryTabs() {
    return new Promise((resolve, reject) => chrome.tabs.query({}, (tabs) =>
      chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve(tabs || [])));
  }

  async function ensureOffscreenAudioDocument() {
    if (!chrome.offscreen?.createDocument) return false;
    if (await chrome.offscreen.hasDocument()) return true;
    if (!offscreenCreation) {
      offscreenCreation = chrome.offscreen.createDocument({
        url: "offscreen-audio.html",
        reasons: ["AUDIO_PLAYBACK"],
        justification: "Riproduce gli avvisi sonori locali richiesti dall’utente.",
      }).finally(() => { offscreenCreation = null; });
    }
    await offscreenCreation;
    return true;
  }
  async function sendRuntimeMessage(message) {
    return new Promise((resolve, reject) => chrome.runtime.sendMessage(message, (response) => chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve(response)));
  }
  async function playNotificationSound(sound, volume, sourceTabId) {
    try {
      if (await ensureOffscreenAudioDocument()) {
        const response = await sendRuntimeMessage({ type: "PLUMEPILOT_OFFSCREEN_PLAY", sound, volume });
        if (response?.played === true) return response;
        console.warn("[PlumePilot] Audio document did not start playback. Trying a course tab.");
      }
    } catch (error) {
      console.warn("[PlumePilot] Audio document unavailable. Trying a course tab:", error?.message || error);
    }
    const tabs = await new Promise((resolve) => chrome.tabs.query({
      url: [
        "*://*.pegaso.multiversity.click/*",
        "*://*.mercatorum.multiversity.click/*",
        "*://*.utsr.multiversity.click/*",
      ],
    }, resolve));
    const target = tabs.find((tab) => tab.id === sourceTabId) || tabs.find((tab) => tab.active) || tabs[0];
    if (!Number.isInteger(target?.id)) return { accepted: false, reason: "Apri una pagina supportata per ascoltare l’anteprima." };
    return sendTabMessage(target.id, { type: "STUDYWING_SOUND_PLAY", sound, volume });
  }
  async function playSoundEvent(message, sourceTabId) {
    const eventId = typeof message?.eventId === "string" && /^[A-Za-z0-9:._-]{3,180}$/.test(message.eventId) ? message.eventId : null;
    if (!eventId || !soundApi) return { accepted: false, reason: "invalid-event" };
    const preferences = await new Promise((resolve) => chrome.storage.local.get({ ...soundApi.DEFAULTS, [SOUND_EVENT_MEMORY_KEY]: {} }, resolve));
    const normalized = soundApi.normalizeSettings(preferences);
    if (!normalized.soundNotificationsEnabled) return { accepted: false, reason: "disabled" };
    const now = Date.now();
    const remembered = preferences[SOUND_EVENT_MEMORY_KEY] && typeof preferences[SOUND_EVENT_MEMORY_KEY] === "object" ? preferences[SOUND_EVENT_MEMORY_KEY] : {};
    if (Number(remembered[eventId]) > 0) return { accepted: false, reason: "duplicate" };
    const response = await playNotificationSound(normalized.notificationSound, normalized.notificationVolume, sourceTabId);
    if (response?.played !== true) return { accepted: false, reason: response?.reason || "playback-failed" };
    const next = Object.fromEntries(Object.entries(remembered).filter(([, timestamp]) => now - Number(timestamp) < SOUND_EVENT_TTL_MS).slice(-99));
    next[eventId] = now;
    await storageSet({ [SOUND_EVENT_MEMORY_KEY]: next });
    const achievement = await claimAchievement("receive-sound-notification");
    return { accepted: true, played: true, achievement };
  }
  async function previewSound(message, sourceTabId) {
    const sound = soundApi.normalizeSound(message?.sound);
    const volume = soundApi.normalizeVolume(message?.volume);
    return playNotificationSound(sound, volume, sourceTabId);
  }
  async function openPausa() {
    const url = chrome.runtime.getURL("pausa/index.html");
    return new Promise((resolve, reject) => {
      chrome.windows.create({ url, type: "popup", width: 1060, height: 730 }, () => {
        if (!chrome.runtime.lastError) { resolve({ accepted: true }); return; }
        chrome.tabs.create({ url }, () => {
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
          else resolve({ accepted: true });
        });
      });
    });
  }
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    let action = null;
    const sourceTabId = Number.isInteger(message?.sourceTabId) ? message.sourceTabId : sender.tab?.id;
    if (OPERATION_MESSAGES.has(message?.type)) {
      serialized(() => dispatchOperation(message, sender)).then(sendResponse, () => sendResponse(deniedOperation()));
      return true;
    }
    if (COMMISSION_COMMANDS.has(message?.type)) {
      serializedCommission(() => dispatchCommission(message, sender)).then(sendResponse, () => sendResponse(deniedOperation()));
      return true;
    }
    if (message?.type === "STUDYWING_ACHIEVEMENT_CLAIM") action = claimAchievement(message.achievementId);
    else if (message?.type === "STUDYWING_CHAPTER_VIDEOS_CLAIM") action = claimChapterVideoCompletion(message);
    else if (message?.type === "STUDYWING_LESSON_COMPLETION_CLAIM") action = claimLessonCompletion(message);
    else if (message?.type === "STUDYWING_PENDING_LESSONS_GET") action = pendingLessonCompletions(message.platformId, message.courseCode);
    else if (message?.type === "STUDYWING_SOUND_EVENT") action = serializedSound(() => playSoundEvent(message, sourceTabId));
    else if (message?.type === "STUDYWING_SOUND_PREVIEW") action = previewSound(message, sourceTabId);
    else if (message?.type === "STUDYWING_OPEN_PAUSA") action = openPausa();
    if (!action) return undefined;
    action.then(sendResponse).catch((error) => { console.error("[PlumePilot] Background operation failed:", error); sendResponse({ accepted: false, reason: error.message }); });
    return true;
  });
  chrome.tabs.onRemoved.addListener((tabId, removal) => {
    serialized(() => cleanupClosedTab(tabId)).catch(() => {});
    retireCommissionTab(tabId, removal?.isWindowClosing).catch(() => {});
  });
  chrome.tabs.onUpdated?.addListener((tabId, changes) => {
    if (changes.status === "loading" || changes.discarded === true) retireCommissionTab(tabId).catch(() => {});
    else if (changes.url) retireCommissionTab(tabId, false, changes.url).catch(() => {});
  });
  chrome.storage.onChanged?.addListener((changes, area) => {
    if (area !== "local" || !changes.commissionCheckEnabled) return;
    const { oldValue, newValue } = changes.commissionCheckEnabled;
    if (newValue !== true) {
      serializedCommission(async () => { commissionDocuments.clear(); await signalCommissionChange(); }).catch(() => {});
    } else if (oldValue !== true) {
      const enabledAt = Date.now();
      serializedCommission(async () => {
        if (await storageGet("commissionCheckEnabled") === true) await storageSet({ commissionEnabledAt: enabledAt });
      }).catch(() => {});
    }
  });
})();
