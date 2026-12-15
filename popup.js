(async () => {
  "use strict";
  const t = globalThis.PlumePilotLanguage?.translate || ((parts, ...values) => String.raw({ raw: parts }, ...values));
  const localized = globalThis.PlumePilotLanguage?.text || ((text) => text);

  const language = globalThis.PlumePilotLanguage;
  if (language) {
    document.documentElement.lang = await language.load();
    document.title = language.text(document.title);
    language.localizeMarkup(document.body);
    const refreshLanguage = language.watch((value) => {
      if (value !== document.documentElement.lang) location.reload();
    });
    language.bindPicker(document.querySelector('[data-role="language-picker"]'), (message) => {
      document.querySelector('[data-role="language-status"]').textContent = message;
    }, refreshLanguage);
    void refreshLanguage();
  }

  const checkbox = document.getElementById("enabled");
  document.getElementById("openPausa")?.addEventListener("click", () => {
    chrome.windows.create({ url: chrome.runtime.getURL("pausa/index.html"), type: "popup", width: 1060, height: 730 }, () => {
      if (chrome.runtime.lastError) chrome.tabs.create({ url: chrome.runtime.getURL("pausa/index.html") });
    });
  });
  const continuousFullscreenSetting = document.getElementById("continuousFullscreenSetting");
  const continuousFullscreenCheckbox = document.getElementById("pegasoContinuousFullscreen");
  const autoplaySkipCompletedVideosCheckbox = document.getElementById(
    "autoplaySkipCompletedVideos",
  );
  const autoplayOptionsSummary = document.getElementById(
    "autoplayOptionsSummary",
  );
  const findFirstIncompleteButton = document.getElementById(
    "findFirstIncomplete",
  );
  const firstIncompleteStatus = document.getElementById(
    "firstIncompleteStatus",
  );
  const testBehaviorRadios = [
    ...document.querySelectorAll('input[name="testBehavior"]'),
  ];
  const chapterLimitEnabledCheckbox = document.getElementById(
    "chapterLimitEnabled",
  );
  const chapterLimitMinus = document.getElementById("chapterLimitMinus");
  const chapterLimitPlus = document.getElementById("chapterLimitPlus");
  const chapterLimitValue = document.getElementById("chapterLimitValue");
  const chapterLimitSlider = document.getElementById("chapterLimitSlider");
  const chapterLimitProgress = document.getElementById("chapterLimitProgress");
  const chapterLimitResume = document.getElementById("chapterLimitResume");
  const chapterLimitOptionsSummary = document.getElementById(
    "chapterLimitOptionsSummary",
  );
  const courseProgressValue = document.getElementById("courseProgressValue");
  const courseProgressBar = document.getElementById("courseProgressBar");
  const courseProgressFill = document.getElementById("courseProgressFill");
  const courseProgressMessage = document.getElementById(
    "courseProgressMessage",
  );
  const courseProgressThresholdMarker = document.getElementById(
    "courseProgressThresholdMarker",
  );
  const courseProgressOverlayEnabledCheckbox = document.getElementById(
    "courseProgressOverlayEnabled",
  );
  const courseProgressPositionFieldset = document.getElementById(
    "courseProgressPositionFieldset",
  );
  const courseProgressPositionRadios = [
    ...document.querySelectorAll('input[name="courseProgressOverlayPosition"]'),
  ];
  const courseProgressThresholdEnabledCheckbox = document.getElementById(
    "courseProgressThresholdEnabled",
  );
  const autoplayStopAt70EnabledCheckbox = document.getElementById(
    "autoplayStopAt70Enabled",
  );
  const autoplayStopAt70Resume = document.getElementById(
    "autoplayStopAt70Resume",
  );
  const courseProgressOptionsSummary = document.getElementById(
    "courseProgressOptionsSummary",
  );
  let chapterLimitStatus = null;
  let courseProgressStatus = null;
  let autoplayStopAt70Enabled = false;
  let autoplayStopAt70BypassedCourses = {};
  let activeCourseTabId = null;
  let chapterLimitMaps = { limits: {}, sessions: {} };
  let chapterLimitStatuses = {};

  function courseStorageKey(courseCode, platformId = "pegaso") {
    const course = typeof courseCode === "string" && /^[A-Za-z0-9_-]{3,80}$/.test(courseCode)
      ? courseCode
      : null;
    return course && ["pegaso", "mercatorum", "utsr"].includes(platformId)
      ? `${platformId}:${course}`
      : null;
  }

  function courseScopedValue(map, courseCode, platformId = "pegaso") {
    const key = courseStorageKey(courseCode, platformId);
    if (!key || !map || typeof map !== "object") return undefined;
    if (Object.prototype.hasOwnProperty.call(map, key)) return map[key];
    return platformId === "pegaso" ? map[courseCode] : undefined;
  }

  function setCourseScopedValue(map, courseCode, platformId, value) {
    const key = courseStorageKey(courseCode, platformId);
    const next = { ...(map || {}) };
    if (!key) return next;
    if (value === undefined) delete next[key];
    else next[key] = value;
    if (platformId === "pegaso") delete next[courseCode];
    return next;
  }
  const playbackErrorRecoveryRadios = [
    ...document.querySelectorAll('input[name="playbackErrorRecovery"]'),
  ];
  const themeSettings = { visualStyle: "standard", extensionTheme: null, studywingAchievements: null };
  const visualStyleRadios = [
    ...document.querySelectorAll('input[name="visualStyle"]'),
  ];
  const themePreferenceRadios = [
    ...document.querySelectorAll('input[name="themePreference"]'),
  ];
  const menuSizeRadios = [
    ...document.querySelectorAll('input[name="menuSize"]'),
  ];
  const floatingMenuEnabledCheckbox = document.getElementById(
    "floatingMenuEnabled",
  );
  const floatingMenuLayoutList = document.getElementById(
    "floatingMenuLayoutList",
  );
  const resetFloatingMenuLayoutButton = document.getElementById(
    "resetFloatingMenuLayout",
  );
  const floatingMenuLayoutStatus = document.getElementById(
    "floatingMenuLayoutStatus",
  );
  const commissionCheckEnabledCheckbox = document.getElementById(
    "commissionCheckEnabled",
  );
  const autoplayControlSprite = document.getElementById(
    "autoplayControlSprite",
  );
  const floatingMenuControlSprite = document.getElementById(
    "floatingMenuControlSprite",
  );
  const commissionInterval = document.querySelector('[data-setting="commission-check-interval"]');
  const commissionIntervalDescription = document.getElementById("commissionIntervalDescription");

  function renderCommissionInterval(value = Number(commissionInterval.value)) {
    menuUx.renderCommissionInterval(commissionInterval, commissionIntervalDescription, commissionCheckEnabledCheckbox.checked, value);
  }

  const commissionControlSprite = document.getElementById(
    "commissionControlSprite",
  );
  const playbackRecoveryControlSprite = document.getElementById(
    "playbackRecoveryControlSprite",
  );
  const soundNotificationsEnabledCheckbox = document.getElementById(
    "soundNotificationsEnabled",
  );
  const soundNotificationControlSprite = document.getElementById(
    "soundNotificationControlSprite",
  );
  const soundNotificationControls = document.getElementById(
    "soundNotificationControls",
  );
  const notificationSoundSelect = document.getElementById("notificationSound");
  const notificationVolumeInput = document.getElementById("notificationVolume");
  const notificationVolumeValue = document.getElementById(
    "notificationVolumeValue",
  );
  const previewNotificationSoundButton = document.getElementById(
    "previewNotificationSound",
  );
  const soundPreviewStatus = document.getElementById("soundPreviewStatus");
  const commissionTabBadge = document.getElementById("commissionTabBadge");
  const commissionUpdates = document.getElementById("commissionUpdates");
  const commissionUpdatesTitle = document.getElementById(
    "commissionUpdatesTitle",
  );
  const commissionLastCheck = document.getElementById("commissionLastCheck");
  const commissionExamList = document.getElementById("commissionExamList");
  const commissionExamEmpty = document.getElementById("commissionExamEmpty");
  const confirmedExamsToggle = document.getElementById("confirmedExamsToggle");
  const confirmedExamsLabel = document.getElementById("confirmedExamsLabel");
  const confirmedExamsPanel = document.getElementById("confirmedExamsPanel");
  const loadedPassedGroup = document.getElementById("loadedPassedGroup");
  const loadedPassedCount = document.getElementById("loadedPassedCount");
  const loadedPassedExamList = document.getElementById("loadedPassedExamList");
  const loadedFailedGroup = document.getElementById("loadedFailedGroup");
  const loadedFailedCount = document.getElementById("loadedFailedCount");
  const loadedFailedExamList = document.getElementById("loadedFailedExamList");
  const loadedOtherGroup = document.getElementById("loadedOtherGroup");
  const loadedOtherCount = document.getElementById("loadedOtherCount");
  const loadedOtherExamList = document.getElementById("loadedOtherExamList");
  const markCommissionSeenButton =
    document.getElementById("markCommissionSeen");
  const clearCommissionDataButton = document.getElementById(
    "clearCommissionData",
  );
  const clearCommissionDataStatus = document.getElementById(
    "clearCommissionDataStatus",
  );
  const extensionVersion = document.getElementById("extensionVersion");
  const storeReviewLink = document.getElementById("storeReviewLink");
  const whatsNewBanner = document.getElementById("whatsNewBanner");
  const whatsNewBannerTitle = document.getElementById("whatsNewBannerTitle");
  const whatsNewBannerSummary = document.getElementById("whatsNewBannerSummary");
  const dismissWhatsNewButton = document.getElementById("dismissWhatsNew");
  const openWhatsNewButton = document.getElementById("openWhatsNew");
  const openWhatsNewFromAboutButton = document.getElementById(
    "openWhatsNewFromAbout",
  );
  const whatsNewDialogBackdrop = document.getElementById("whatsNewDialog");
  const closeWhatsNewDialogButton = document.getElementById(
    "closeWhatsNewDialog",
  );
  const confirmWhatsNewButton = document.getElementById("confirmWhatsNew");
  const whatsNewDialogVersion = document.getElementById(
    "whatsNewDialogVersion",
  );
  const whatsNewDialogTitle = document.getElementById("whatsNewDialogTitle");
  const whatsNewDialogSummary = document.getElementById(
    "whatsNewDialogSummary",
  );
  const whatsNewItems = document.getElementById("whatsNewItems");
  const whatsNewApi = globalThis.PlumePilotWhatsNew;
  const storeLinksApi = globalThis.PlumePilotStoreLinks;
  let whatsNewReturnFocus = null;
  const status = document.getElementById("status");
  const turboTestsButton = document.getElementById("turboTests");
  const turboTestsButtonLabel = document.getElementById(
    "turboTestsButtonLabel",
  );
  const turboTestsSprite = document.getElementById("turboTestsSprite");
  const turboTestsStatus = document.getElementById("turboTestsStatus");
  const objectivesButton = document.getElementById("completeObjectives");
  const objectivesButtonLabel = document.getElementById(
    "objectivesButtonLabel",
  );
  const objectivesSprite = document.getElementById("objectivesSprite");
  const objectivesStatus = document.getElementById("objectivesStatus");
  const createTestCollectionButton = document.getElementById(
    "createTestCollection",
  );
  const testCollectionButtonLabel = document.getElementById(
    "testCollectionButtonLabel",
  );
  const testCollectionSprite = document.getElementById("testCollectionSprite");
  const testCollectionStatus = document.getElementById("testCollectionStatus");
  const exportCourseMaterialsButton = document.getElementById(
    "exportCourseMaterials",
  );
  const materialsButtonLabel = document.getElementById("materialsButtonLabel");
  const materialsSprite = document.getElementById("materialsSprite");
  const materialsStatus = document.getElementById("materialsStatus");
  const tabButtons = [...document.querySelectorAll('[role="tab"]')];
  const tabPanels = [...document.querySelectorAll('[role="tabpanel"]')];
  const activeOperationBanner = document.getElementById(
    "activeOperationBanner",
  );
  const achievementLevel = document.getElementById("achievementLevel");
  const achievementTotal = document.getElementById("achievementTotal");
  const achievementProgressText = document.getElementById(
    "achievementProgressText",
  );
  const achievementProgress = document.getElementById("achievementProgress");
  const achievementProgressFill = document.getElementById(
    "achievementProgressFill",
  );
  const achievementMidMarker = achievementProgress.querySelector(
    ".achievement-mid-marker",
  );
  const achievementEndMarker = achievementProgress.querySelector(
    ".achievement-end-marker",
  );
  const achievementFeedback = document.getElementById("achievementFeedback");
  const achievementToast = document.getElementById("achievementToast");
  const primaryAchievements = document.getElementById("primaryAchievements");
  const secondaryAchievements = document.getElementById(
    "secondaryAchievements",
  );
  const rewardsSummary = document.getElementById("rewardsSummary");
  const barRewards = document.getElementById("barRewards");
  const launcherRewards = document.getElementById("launcherRewards");
  const resetAchievementsButton = document.getElementById("resetAchievements");
  let activeOperation = null;
  const commissionStates = globalThis.StudyWingCommissionState;
  const achievements = globalThis.StudyWingAchievements;
  let achievementToastTimer = null;
  let achievementState = achievements.normalizeState(null);
  let gamingCosmetics = achievements.normalizeCosmetics(null, achievementState);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const soundApi = globalThis.PlumePilotSounds;
  const floatingLayoutApi = globalThis.PlumePilotFloatingMenuLayout;
  const menuUx = globalThis.PlumePilotMenuUx;
  const actionAnimations = menuUx.createActionAnimations(() =>
    document.documentElement.dataset.visualStyle === "gaming" && !reducedMotion.matches);
  const coursePanel = document.getElementById("coursePanel");
  let menuLayout = floatingLayoutApi.DEFAULT_LAYOUT;
  menuUx.bindExpansionScroll(document, document.scrollingElement);
  const courseNavigation = menuUx.bindCourseNavigation(coursePanel, document.scrollingElement);
  const layoutEditor = menuUx.bindLayoutEditor(floatingMenuLayoutList, resetFloatingMenuLayoutButton,
    (layout, claim) => {
      chrome.storage.local.set({ [floatingLayoutApi.STORAGE_KEY]: layout }, () => {
        floatingMenuLayoutStatus.textContent = chrome.runtime.lastError
          ? t`Impossibile salvare la disposizione.` : t`Disposizione salvata in entrambi i menu.`;
        if (claim && !floatingLayoutApi.isDefaultLayout(layout)) claimAchievement("customize-floating-menu");
      });
    });

  function renderFloatingMenuLayout(value) {
    menuLayout = floatingLayoutApi.normalizeLayout(value);
    layoutEditor.render(menuLayout);
    menuUx.applyActionLayout(coursePanel, menuLayout, activeOperation);
  }

  function renderSoundPreferences(value) {
    const normalized = soundApi.normalizeSettings(value);
    soundNotificationsEnabledCheckbox.checked =
      normalized.soundNotificationsEnabled;
    notificationSoundSelect.value = normalized.notificationSound;
    notificationVolumeInput.value = String(normalized.notificationVolume);
    notificationVolumeValue.value = `${normalized.notificationVolume}%`;
    notificationVolumeValue.textContent = `${normalized.notificationVolume}%`;
    soundNotificationControls
      .querySelectorAll("select,input,button")
      .forEach((control) => {
        control.disabled = !normalized.soundNotificationsEnabled;
      });
    soundNotificationControls.closest("fieldset").dataset.disabled = String(
      !normalized.soundNotificationsEnabled,
    );
  }

  async function previewNotificationSound() {
    const sound = soundApi.normalizeSound(notificationSoundSelect.value);
    const volume = soundApi.normalizeVolume(notificationVolumeInput.value);
    const response = await runtimeMessage({
      type: "STUDYWING_SOUND_PREVIEW",
      sound,
      volume,
    });
    soundPreviewStatus.textContent =
      response?.played === true
        ? volume === 0
          ? t`Anteprima avviata con volume a 0%.`
          : t`Anteprima riprodotta.`
        : response?.reason || t`Impossibile riprodurre l’anteprima.`;
  }

  extensionVersion.textContent = `v${chrome.runtime.getManifest().version}`;
  if (storeReviewLink && storeLinksApi) {
    storeReviewLink.href = storeLinksApi.reviewUrl(
      chrome.runtime.getManifest(),
    );
  }

  function renderWhatsNewContent() {
    const release = whatsNewApi.RELEASE;
    const summary = localized(release.summary);
    whatsNewBannerTitle.textContent = t`Novità in PlumePilot ${release.version}`;
    whatsNewBannerSummary.textContent = summary;
    whatsNewDialogVersion.textContent = `v${release.version}`;
    whatsNewDialogTitle.textContent = localized(release.title);
    whatsNewDialogSummary.textContent = summary;
    whatsNewItems.replaceChildren(
      ...release.items.map((item) => {
        const card = document.createElement("article");
        const title = document.createElement("h3");
        const text = document.createElement("p");
        title.textContent = localized(item.title);
        text.textContent = localized(item.text);
        card.append(title, text);
        return card;
      }),
    );
  }

  function markWhatsNewSeen() {
    const version = whatsNewApi.RELEASE.version;
    whatsNewBanner.hidden = true;
    chrome.storage.local.set({ [whatsNewApi.LAST_SEEN_KEY]: version }, () => {
      chrome.storage.local.remove(whatsNewApi.PENDING_KEY);
    });
  }

  function openWhatsNewDialog({ markSeen = false, returnFocus = null } = {}) {
    whatsNewReturnFocus =
      returnFocus instanceof HTMLElement ? returnFocus : document.activeElement;
    if (markSeen) markWhatsNewSeen();
    whatsNewDialogBackdrop.hidden = false;
    closeWhatsNewDialogButton.focus();
  }

  function closeWhatsNewDialog() {
    whatsNewDialogBackdrop.hidden = true;
    if (
      whatsNewReturnFocus instanceof HTMLElement &&
      whatsNewReturnFocus.isConnected
    )
      whatsNewReturnFocus.focus();
    whatsNewReturnFocus = null;
  }

  function initializeWhatsNew() {
    if (!whatsNewApi) return;
    renderWhatsNewContent();
    const releaseVersion = whatsNewApi.RELEASE.version;
    const currentVersion = chrome.runtime.getManifest().version;
    chrome.storage.local.get(
      {
        [whatsNewApi.PENDING_KEY]: null,
        [whatsNewApi.LAST_SEEN_KEY]: null,
      },
      (result) => {
        whatsNewBanner.hidden = !(
          currentVersion === releaseVersion &&
          result[whatsNewApi.PENDING_KEY] === releaseVersion &&
          result[whatsNewApi.LAST_SEEN_KEY] !== releaseVersion
        );
      },
    );
  }

  dismissWhatsNewButton.addEventListener("click", markWhatsNewSeen);
  openWhatsNewButton.addEventListener("click", () =>
    openWhatsNewDialog({ markSeen: true, returnFocus: openWhatsNewButton }),
  );
  openWhatsNewFromAboutButton.addEventListener("click", () =>
    openWhatsNewDialog({ returnFocus: openWhatsNewFromAboutButton }),
  );
  closeWhatsNewDialogButton.addEventListener("click", closeWhatsNewDialog);
  confirmWhatsNewButton.addEventListener("click", closeWhatsNewDialog);
  whatsNewDialogBackdrop.addEventListener("click", (event) => {
    if (event.target === whatsNewDialogBackdrop) closeWhatsNewDialog();
  });
  document.addEventListener("keydown", (event) => {
    if (whatsNewDialogBackdrop.hidden) return;
    if (event.key === "Escape") {
      closeWhatsNewDialog();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [closeWhatsNewDialogButton, confirmWhatsNewButton];
    const currentIndex = focusable.indexOf(document.activeElement);
    const nextIndex = event.shiftKey
      ? currentIndex <= 0
        ? focusable.length - 1
        : currentIndex - 1
      : (currentIndex + 1) % focusable.length;
    event.preventDefault();
    focusable[nextIndex].focus();
  });
  initializeWhatsNew();

  function selectPopupTab(tabId, focus = false) {
    const selectedButton = tabButtons.find((button) => button.id === tabId);
    if (!selectedButton) return;
    courseNavigation.reset();

    for (const button of tabButtons) {
      const selected = button === selectedButton;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }

    for (const panel of tabPanels) {
      panel.hidden = panel.id !== selectedButton.getAttribute("aria-controls");
    }

    if (focus) selectedButton.focus();
  }

  function renderAchievements(stateValue) {
    const model = achievements.view(stateValue);
    achievementState = model.state;
    const claimed = new Set(model.state.claimedAchievementIds);
    achievementLevel.textContent = t`Livello ${model.level}`;
    achievementTotal.textContent = t`${model.state.totalExp} EXP totali`;
    achievementProgressText.textContent = model.capped
      ? t`500 / 500 EXP · Completato`
      : `${model.expWithinLevel} / 100 EXP`;
    achievementProgress.setAttribute(
      "aria-valuenow",
      String(model.expWithinLevel),
    );
    achievementProgress.setAttribute(
      "aria-valuetext",
      achievementProgressText.textContent,
    );
    achievementProgressFill.style.width = `calc((100% - 40px) * ${model.expWithinLevel / 100})`;
    const rewardSet =
      achievements.REWARD_SETS[
        Math.min(model.level, achievements.REWARD_SETS.length - 1)
      ];
    const midRewardUnlocked = model.capped || model.expWithinLevel >= 50;
    achievementProgress.dataset.rewardStyle = rewardSet.id;
    achievementProgress.dataset.midUnlocked = String(midRewardUnlocked);
    achievementMidMarker.title = midRewardUnlocked
      ? t`Premio barra già sbloccato`
      : t`${rewardSet.name}: stile barra a 50 EXP`;
    achievementEndMarker.title = model.capped
      ? t`Tutti i premi sbloccati`
      : t`${rewardSet.name}: stile launcher a 100 EXP`;
    for (const [group, target] of [
      ["primary", primaryAchievements],
      ["secondary", secondaryAchievements],
    ]) {
      const rows = achievements.CATALOGUE.filter(
        (item) => item.group === group,
      ).map((item) => {
        const complete = claimed.has(item.id);
        const row = document.createElement("article");
        row.className = "achievement-row";
        row.dataset.complete = String(complete);
        const title = document.createElement("strong");
        title.textContent = localized(item.title);
        const description = document.createElement("small");
        description.textContent = complete ? t`Completato` : localized(item.description);
        const exp = document.createElement("span");
        exp.className = "achievement-exp";
        exp.textContent = `+${item.exp} EXP`;
        row.append(title, description, exp);
        return row;
      });
      target.replaceChildren(...rows);
    }
    renderRewards();
  }

  function applyCosmetics() {
    gamingCosmetics = achievements.normalizeCosmetics(
      gamingCosmetics,
      achievementState,
    );
    document.documentElement.dataset.barStyle = gamingCosmetics.barStyle;
    document.documentElement.dataset.launcherStyle =
      gamingCosmetics.launcherStyle;
  }

  function renderRewards() {
    gamingCosmetics = achievements.normalizeCosmetics(
      gamingCosmetics,
      achievementState,
    );
    const unlocked = new Set(achievementState.unlockedCosmeticIds);
    rewardsSummary.textContent = t`${unlocked.size} di ${achievements.REWARD_SETS.length * 2} sbloccate`;
    const renderKind = (kind, target) => {
      target.replaceChildren(
        ...achievements.REWARD_SETS.map((set) => {
          const threshold =
            kind === "bar" ? set.barThreshold : set.launcherThreshold;
          const available = globalThis.PlumePilotThemes.rewardAvailable(set, kind, achievementState);
          const active = gamingCosmetics[`${kind}Style`] === set.id;
          const card = document.createElement("article");
          card.className = "reward-card";
          card.dataset.locked = String(!available);
          card.dataset.style = set.id;
          const preview = document.createElement("span");
          preview.className = `reward-preview reward-preview-${kind}`;
          preview.dataset.style = set.id;
          preview.setAttribute("aria-hidden", "true");
          const copy = document.createElement("span");
          copy.className = "reward-copy";
          const name = document.createElement("strong");
          name.textContent = localized(set.name);
          const state = document.createElement("small");
          state.textContent = available
            ? active
              ? t`In uso`
              : t`Sbloccato`
            : t`${threshold} EXP richieste`;
          copy.append(name, state);
          card.append(preview, copy);
          if (available) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "reward-apply";
            button.dataset.rewardKind = kind;
            button.dataset.rewardStyle = set.id;
            button.textContent = active ? t`In uso` : t`Applica`;
            button.disabled = active;
            card.append(button);
          }
          return card;
        }),
      );
    };
    renderKind("bar", barRewards);
    renderKind("launcher", launcherRewards);
    applyCosmetics();
  }

  function applyReward(kind, style) {
    if (!achievementState.unlockedCosmeticIds.includes(`${kind}:${style}`))
      return;
    gamingCosmetics = { ...gamingCosmetics, [`${kind}Style`]: style };
    chrome.storage.local.set({ gamingCosmetics });
    renderRewards();
  }

  async function claimAchievement(id) {
    if (document.documentElement.dataset.visualStyle !== "gaming")
      return { accepted: false };
    const result = await runtimeMessage({
      type: "STUDYWING_ACHIEVEMENT_CLAIM",
      achievementId: id,
    });
    if (
      result?.accepted &&
      document.documentElement.dataset.visualStyle === "gaming"
    ) {
      const rewards = Array.isArray(result.newUnlockIds)
        ? result.newUnlockIds.length
        : 0;
      const suffix = `${rewards ? ` · ${rewards === 1 ? t`Nuova ricompensa disponibile` : t`${rewards} nuove ricompense disponibili`}` : ""}${result.levelUp ? t` · Livello ${result.level} raggiunto!` : ""}`;
      achievementFeedback.textContent = `${localized(result.achievement.title)}: +${result.awardedExp} EXP${suffix}`;
      clearTimeout(achievementToastTimer);
      achievementToast.textContent = t`Traguardo completato: ${localized(result.achievement.title)} · +${result.awardedExp} EXP${suffix}`;
      achievementToast.hidden = false;
      achievementToastTimer = setTimeout(() => {
        achievementToast.hidden = true;
      }, 4200);
      renderAchievements(result.state);
    }
    return result;
  }

  function claimEnabledGamingAchievements() {
    if (document.documentElement.dataset.visualStyle !== "gaming") return;
    if (checkbox.checked) claimAchievement("discover-autoplay");
    if (floatingMenuEnabledCheckbox.checked)
      claimAchievement("open-floating-menu");
  }

  function operationTabId(operation) {
    return "courseTab";
  }

  for (const button of tabButtons) {
    button.addEventListener("click", () => selectPopupTab(button.id));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
        return;
      event.preventDefault();

      const visibleTabs = tabButtons.filter(
        (candidate) =>
          !candidate.classList.contains("achievements-only") ||
          document.documentElement.dataset.visualStyle === "gaming",
      );
      const currentIndex = visibleTabs.indexOf(button);
      let nextIndex = currentIndex;
      if (event.key === "ArrowLeft")
        nextIndex =
          (currentIndex - 1 + visibleTabs.length) % visibleTabs.length;
      if (event.key === "ArrowRight")
        nextIndex = (currentIndex + 1) % visibleTabs.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = visibleTabs.length - 1;
      selectPopupTab(visibleTabs[nextIndex].id, true);
    });
  }

  activeOperationBanner.addEventListener("click", () => {
    if (activeOperation) {
      selectPopupTab(operationTabId(activeOperation), true);
      const button = activeOperation.kind === "turbo" ? turboTestsButton
        : activeOperation.kind === "objectives" ? objectivesButton
          : activeOperation.kind === "tests" ? createTestCollectionButton : exportCourseMaterialsButton;
      button.scrollIntoView({ block: "nearest" });
      button.focus();
    }
  });

  function updateStatus(enabled) {
    status.textContent = enabled ? t`Autoplay attivo` : t`Autoplay in pausa`;
    document.body.dataset.state = enabled ? "running" : "paused";
  }
  function selectedTestBehavior() {
    return testBehaviorRadios.find((radio) => radio.checked)?.value || "ignore";
  }
  function renderTestBehavior(stopAtTests, autoCompleteTests) {
    const value = autoCompleteTests
      ? "complete"
      : stopAtTests
        ? "stop"
        : "ignore";
    for (const radio of testBehaviorRadios)
      radio.checked = radio.value === value;
    renderAutoplayOptionsSummary();
  }
  function renderAutoplayOptionsSummary() {
    const limitReady = Boolean(chapterLimitStatus?.courseCode);
    const limitEnabled = chapterLimitStatus?.enabled === true;
    const limit = Math.max(1, Number(chapterLimitStatus?.limit) || 1);
    const completed = Math.max(0, Number(chapterLimitStatus?.completed) || 0);
    const presentation = menuUx.autoplayPresentation({
      skipCompleted: autoplaySkipCompletedVideosCheckbox.checked,
      testBehavior: selectedTestBehavior(), limitEnabled, limit, stopAt70: autoplayStopAt70Enabled,
      thresholdBypassed: courseScopedValue(autoplayStopAt70BypassedCourses,
        courseProgressStatus?.courseCode, courseProgressStatus?.platformId) === true,
    });
    autoplayOptionsSummary.textContent = presentation.summary;
    document.getElementById("testBehaviorOverride").textContent = presentation.testOverride;
    document.getElementById("testBehaviorOverride").hidden = !presentation.testOverride;
    document.getElementById("autoplayStopHint").textContent = presentation.stopHint;
    chapterLimitOptionsSummary.textContent = !limitReady
      ? t`Non disponibile`
      : !limitEnabled
        ? t`Disattivato`
        : chapterLimitStatus.reached
          ? t`Raggiunto · ${completed}/${limit}`
          : t`${completed}/${limit} capitoli`;
  }
  function renderChapterLimit() {
    const statusValue = chapterLimitStatus;
    const ready = Boolean(statusValue?.courseCode);
    const limit = Math.max(1, Number(statusValue?.limit) || 1);
    const maximum = Math.max(1, Number(statusValue?.maximum) || 1);
    chapterLimitValue.value = String(limit);
    chapterLimitValue.max = String(maximum);
    chapterLimitSlider.value = String(limit);
    chapterLimitSlider.max = String(maximum);
    chapterLimitSlider.dataset.flameLevel = String(
      flameLevelForLimit(limit, maximum),
    );
    chapterLimitEnabledCheckbox.checked = statusValue?.enabled === true;
    chapterLimitEnabledCheckbox.disabled = !ready;
    chapterLimitMinus.disabled = !ready || limit <= 1;
    chapterLimitPlus.disabled = !ready || limit >= maximum;
    chapterLimitValue.disabled = !ready;
    chapterLimitSlider.disabled = !ready;
    chapterLimitProgress.textContent = !ready
      ? t`Apri un corso per calcolare il limite.`
      : statusValue.reached
        ? t`Limite raggiunto: ${statusValue.completed} di ${limit} capitoli.`
        : t`Sessione: ${statusValue.completed || 0} di ${limit} capitoli · massimo ${maximum}.`;
    document.getElementById("chapterLimitControls").hidden = statusValue?.enabled !== true;
    chapterLimitSlider.hidden = statusValue?.enabled !== true;
    chapterLimitProgress.hidden = ready && statusValue?.enabled !== true;
    chapterLimitResume.hidden = statusValue?.enabled !== true || !statusValue?.reached;
    chapterLimitResume.textContent = t`Riprendi per altri ${limit} capitoli`;
    for (const radio of testBehaviorRadios) {
      if (radio.value === "stop")
        radio.disabled = statusValue?.enabled === true;
    }
    renderAutoplayOptionsSummary();
  }
  function renderCourseProgress(nextStatus = courseProgressStatus) {
    courseProgressStatus = nextStatus || null;
    const ready =
      courseProgressStatus?.available === true &&
      Number.isFinite(Number(courseProgressStatus.percent));
    const percent = ready
      ? Math.max(
          0,
          Math.min(100, Math.floor(Number(courseProgressStatus.percent))),
        )
      : 0;
    courseProgressValue.textContent = ready ? `${percent}%` : "—";
    courseProgressFill.style.width = `${percent}%`;
    courseProgressBar.setAttribute(
      "aria-valuenow",
      ready ? String(percent) : "0",
    );
    courseProgressBar.setAttribute(
      "aria-valuetext",
      ready ? `${percent}%` : t`Progresso non disponibile`,
    );
    courseProgressMessage.textContent = ready
      ? localized(courseProgressStatus.message) || t`Sincronizzato con la piattaforma.`
      : t`Apri un corso per visualizzare il progresso.`;
    renderAutoplayStopAt70();
  }
  function normalizedCourseProgressPosition(value) {
    return ["top", "bottom", "left", "right"].includes(value)
      ? value
      : "bottom";
  }
  function renderCourseProgressPreferences(
    overlayEnabled,
    position,
    thresholdEnabled,
    stopAt70Enabled = autoplayStopAt70Enabled,
  ) {
    autoplayStopAt70Enabled = stopAt70Enabled === true;
    courseProgressOverlayEnabledCheckbox.checked = overlayEnabled === true;
    courseProgressPositionFieldset.disabled = overlayEnabled !== true;
    const normalizedPosition = normalizedCourseProgressPosition(position);
    for (const radio of courseProgressPositionRadios) {
      radio.checked = radio.value === normalizedPosition;
    }
    courseProgressThresholdEnabledCheckbox.checked = thresholdEnabled === true;
    autoplayStopAt70EnabledCheckbox.checked = autoplayStopAt70Enabled;
    courseProgressThresholdMarker.hidden = thresholdEnabled !== true;
    const summary = [];
    if (overlayEnabled === true)
      summary.push(menuUx.courseProgressPositionLabel(normalizedPosition));
    if (thresholdEnabled === true) summary.push(t`avviso 70%`);

    courseProgressOptionsSummary.textContent = summary.length
      ? summary.join(" · ")
      : t`Disattivate`;
    renderAutoplayStopAt70();
  }
  function renderAutoplayStopAt70() {
    const courseCode = courseProgressStatus?.courseCode || "";
    const percent = Number(courseProgressStatus?.percent);
    const reached =
      courseProgressStatus?.available === true &&
      Number.isFinite(percent) &&
      percent >= 70;
    autoplayStopAt70Resume.hidden =
      !autoplayStopAt70Enabled ||
      !courseCode ||
      !reached ||
      courseScopedValue(
        autoplayStopAt70BypassedCourses,
        courseCode,
        courseProgressStatus?.platformId,
      ) === true;
    renderAutoplayOptionsSummary();
  }
  function updateAutoplayStopAt70Bypass(bypassed) {
    const courseCode = courseProgressStatus?.courseCode;
    if (!courseCode) return;
    const next = setCourseScopedValue(
      autoplayStopAt70BypassedCourses,
      courseCode,
      courseProgressStatus?.platformId,
      bypassed ? true : undefined,
    );
    autoplayStopAt70BypassedCourses = next;
    chrome.storage.local.set({ autoplayStopAt70BypassedCourses: next });
    renderAutoplayStopAt70();
  }
  function updateChapterLimitValue(nextValue) {
    if (!chapterLimitStatus?.courseCode) return;
    const numericValue = Number(nextValue);
    if (!Number.isFinite(numericValue)) return;
    const value = Math.max(
      1,
      Math.min(chapterLimitStatus.maximum, Math.round(numericValue)),
    );
    chapterLimitMaps.limits = setCourseScopedValue(
      chapterLimitMaps.limits,
      chapterLimitStatus.courseCode,
      chapterLimitStatus.platformId,
      value,
    );
    chrome.storage.local.set({
      autoplayChapterLimits: chapterLimitMaps.limits,
    });
  }
  function flameLevelForLimit(value, maximum) {
    if (maximum <= 1) return 5;
    return Math.max(
      1,
      Math.min(5, Math.ceil(((value - 1) / (maximum - 1)) * 5)),
    );
  }
  function commitChapterLimitInput() {
    if (chapterLimitValue.value === "") {
      renderChapterLimit();
      return;
    }
    updateChapterLimitValue(chapterLimitValue.value);
  }
  function selectedPlaybackErrorRecovery() {
    return (
      playbackErrorRecoveryRadios.find((radio) => radio.checked)?.value ||
      "automatic"
    );
  }
  function renderPlaybackErrorRecovery(value) {
    const normalized = value === "manual" ? "manual" : "automatic";
    for (const radio of playbackErrorRecoveryRadios)
      radio.checked = radio.value === normalized;
  }
  function selectedThemePreference() {
    return (
      themePreferenceRadios.find((radio) => radio.checked)?.value || "system"
    );
  }

  function renderThemeSelection() {
    const active = globalThis.PlumePilotThemes.resolve(themeSettings);
    if (active.style !== "gaming" && document.getElementById("achievementsTab")?.getAttribute("aria-selected") === "true") {
      selectPopupTab("courseTab");
    }
    for (const radio of visualStyleRadios) radio.checked = radio.value === active.id;
  }

  function normalizeMenuSize(value) {
    return ["small", "medium", "large"].includes(value) ? value : "medium";
  }

  function selectedMenuSize() {
    return normalizeMenuSize(
      menuSizeRadios.find((radio) => radio.checked)?.value,
    );
  }

  function renderMenuSize(value) {
    const normalized = normalizeMenuSize(value);
    document.documentElement.dataset.menuSize = normalized;
    for (const radio of menuSizeRadios)
      radio.checked = radio.value === normalized;
  }
  function renderThemePreference(value) {
    const normalized = globalThis.PlumePilotThemes.normalizeAppearance(value);
    for (const radio of themePreferenceRadios)
      radio.checked = radio.value === normalized;
  }
  function updateAutoplayControls() {
    findFirstIncompleteButton.disabled = !checkbox.checked || Boolean(activeOperation) || !activeCourseTabId;
    const hint = document.getElementById("firstIncompleteHint");
    hint.textContent = !activeCourseTabId ? t`Apri un corso per usare la ricerca.`
      : !checkbox.checked ? t`Attiva autoplay per usare la ricerca.`
        : activeOperation ? t`Disponibile al termine dell’operazione in corso.`
          : t`Cerca Obiettivi, video e test da completare, senza risolvere i test.`;
    autoplaySkipCompletedVideosCheckbox.disabled = false;
    for (const radio of testBehaviorRadios) radio.disabled = false;
    renderChapterLimit();
  }
  function operationLabel(operation) {
    if (!operation) return "";
    if (operation.kind === "turbo")
      return t`I test automatici sono in esecuzione.`;
    if (operation.kind === "objectives")
      return t`Il completamento degli Obiettivi è in esecuzione.`;
    if (operation.kind === "tests")
      return t`È in corso la raccolta dei test del corso.`;
    if (operation.kind === "materials")
      return t`È in corso la raccolta delle dispense del corso.`;
    return t`È in corso la creazione del ${operation.kind.toUpperCase()} del corso.`;
  }
  function renderOperation(operation) {
    activeOperation = operation || null;
    const busy = Boolean(operation);
    const turbo = operation?.kind === "turbo";
    const objectives = operation?.kind === "objectives";
    const collectingTests =
      operation?.kind === "tests" &&
      ["collecting", "stopping"].includes(operation.phase);
    const stopping = operation?.phase === "stopping";
    const collectingMaterials =
      operation?.kind === "materials" &&
      ["collecting", "stopping"].includes(operation.phase);
    materialsButtonLabel.textContent = collectingMaterials
      ? stopping
        ? t`Interruzione dispense…`
        : t`Interrompi raccolta dispense`
      : t`Esporta dispense`;
    exportCourseMaterialsButton.disabled =
      (busy && !collectingMaterials) || (collectingMaterials && stopping);
    menuUx.updateExportBlockHint(exportCourseMaterialsButton, collectingMaterials ? null : operation);
    turboTestsButton.dataset.running = String(turbo);
    turboTestsButtonLabel.textContent = turbo
      ? stopping
        ? t`Interruzione dei test…`
        : t`Interrompi i test automatici`
      : t`Completa tutti i test`;
    turboTestsButton.disabled = (busy && !turbo) || stopping;
    turboTestsStatus.textContent = turbo
      ? localized(operation.message) || t`Test automatici in esecuzione…`
      : "";
    objectivesButton.dataset.running = String(objectives);
    objectivesButtonLabel.textContent = objectives
      ? stopping
        ? t`Interruzione Obiettivi…`
        : t`Interrompi Obiettivi`
      : t`Completa tutti gli Obiettivi`;
    objectivesButton.disabled = (busy && !objectives) || stopping;
    objectivesStatus.textContent = objectives
      ? localized(operation.message) || t`Completamento degli Obiettivi in esecuzione…`
      : "";
    testCollectionButtonLabel.textContent = collectingTests
      ? stopping
        ? t`Interruzione raccolta test…`
        : t`Interrompi raccolta test`
      : t`Crea raccolta test`;
    createTestCollectionButton.disabled =
      (busy && !collectingTests) || (collectingTests && stopping);
    menuUx.updateExportBlockHint(createTestCollectionButton, collectingTests ? null : operation);
    testCollectionStatus.textContent =
      collectingTests
        ? localized(operation.message) || t`Raccolta dei test in corso…`
        : "";
    materialsStatus.textContent =
      collectingMaterials
        ? localized(operation.message) || t`Raccolta delle dispense in corso…`
        : "";
    activeOperationBanner.hidden = !busy;
    activeOperationBanner.textContent = busy
      ? localized(menuUx.operationProgressText(operation)) || operationLabel(operation)
      : "";
    menuUx.applyActionLayout(coursePanel, menuLayout, activeOperation);
    updateAutoplayControls();
  }

  function formatCommissionDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(language?.current === "en" ? "en-GB" : "it-IT", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(date);
  }

  function formatCommissionCapture(value) {
    const date = new Date(Number(value));
    if (!Number.isFinite(Number(value)) || Number.isNaN(date.getTime())) {
      return t`Apri una pagina di una piattaforma supportata per creare la situazione iniziale.`;
    }
    return t`Ultimo aggiornamento: ${new Intl.DateTimeFormat(language?.current === "en" ? "en-GB" : "it-IT", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date)}`;
  }

  function commissionResultLabel(result) {
    const normalized = String(result || "").toLowerCase();
    const pendingVerbalization = /^daverbalizzare(?:-|$)/.test(normalized);
    if (pendingVerbalization && normalized.includes("promosso"))
      return t`Da verbalizzare · Superato`;
    if (pendingVerbalization && normalized.includes("bocciato"))
      return t`Da verbalizzare · Non superato`;
    if (normalized.includes("promosso")) return t`Superato`;
    if (normalized.includes("bocciato")) return t`Non superato`;
    return result
      ? String(result).replaceAll("-", " · ")
      : t`Esito non disponibile`;
  }

  function commissionExamKey(exam) {
    const platformId = ["pegaso", "mercatorum", "utsr"].includes(exam?.platformId)
      ? exam.platformId
      : "pegaso";
    const examId = Number(exam?.exam_id);
    return Number.isFinite(examId) ? `${platformId}:${examId}` : null;
  }

  function normalizeCommissionUnseenId(value) {
    if (typeof value === "string" && /^(?:pegaso|mercatorum|utsr):\d+$/.test(value)) return value;
    const legacyId = Number(value);
    return Number.isFinite(legacyId) ? `pegaso:${legacyId}` : null;
  }

  function sortCommissionExams(exams, unseenSet) {
    exams.sort((first, second) => {
      const unseenDifference =
        Number(unseenSet.has(commissionExamKey(second))) -
        Number(unseenSet.has(commissionExamKey(first)));
      if (unseenDifference) return unseenDifference;
      const firstDate = new Date(first?.date_exam || 0).getTime() || 0;
      const secondDate = new Date(second?.date_exam || 0).getTime() || 0;
      return secondDate - firstDate;
    });
  }

  function createCommissionExamCard(exam, unseenSet) {
    if (!exam || !Number.isFinite(Number(exam.exam_id))) return null;
    const item = document.createElement("article");
    item.className = "commission-exam-card";
    if (unseenSet.has(commissionExamKey(exam))) item.dataset.new = "true";

    const heading = document.createElement("div");
    heading.className = "commission-exam-title";
    heading.textContent = exam.title_exam || exam.course_code || t`Esame online`;

    const meta = document.createElement("div");
    meta.className = "commission-exam-meta";
    const parts = [];
    const date = formatCommissionDate(exam.date_exam);
    if (date) parts.push(date);
    if (Number.isFinite(Number(exam.vote)))
      parts.push(t`Voto ${Number(exam.vote)}/30`);
    parts.push(commissionResultLabel(exam.result));
    meta.textContent = parts.join(" · ");

    const presentation = commissionStates.statePresentation(exam);
    const verdict = document.createElement("div");
    verdict.className = "commission-exam-verdict";
    verdict.dataset.tone = presentation.tone;
    verdict.textContent = t`Commissione: ${localized(presentation.label)}`;

    item.append(heading, meta, verdict);
    const rejectionMotivation = commissionStates.rejectMotivationText(exam);
    if (rejectionMotivation) {
      const motivation = document.createElement("div");
      motivation.className = "commission-exam-motivation";
      motivation.textContent = rejectionMotivation;
      motivation.dataset.expanded = "false";
      motivation.tabIndex = 0;
      motivation.setAttribute("role", "button");
      motivation.setAttribute(
        "aria-label",
        t`Mostra o nascondi la motivazione completa`,
      );
      const toggleMotivation = () => {
        motivation.dataset.expanded = String(
          motivation.dataset.expanded !== "true",
        );
      };
      motivation.addEventListener("click", toggleMotivation);
      motivation.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        toggleMotivation();
      });
      item.append(motivation);
    }
    return item;
  }

  let commissionResults = {};
  const commissionYear = confirmedExamsPanel.querySelector('[data-role="commission-year"]');
  commissionYear.addEventListener("change", () => renderCommissionUpdates(commissionResults));

  function renderCommissionUpdates(stored = {}) {
    commissionResults = stored;
    const enabled = stored.commissionCheckEnabled === true;
    const exams = Array.isArray(stored.commissionExams)
      ? stored.commissionExams
      : [];
    const unseenIds =
      enabled && Array.isArray(stored.commissionUnseenExamIds)
        ? stored.commissionUnseenExamIds.map(normalizeCommissionUnseenId).filter(Boolean)
        : [];
    const unseenSet = new Set(unseenIds);
    const openExams = exams.filter(
      (exam) => !commissionStates.isLoadedExam(exam),
    );
    const loadedExams = exams.filter(commissionStates.isLoadedExam);
    const filteredExams = menuUx.filterCommissionYears(commissionYear, loadedExams, t`Tutti gli anni`, t`Data non disponibile`);
    const passedExams = filteredExams.filter(
      (exam) => commissionStates.loadedOutcome(exam) === "passed",
    );
    const failedExams = filteredExams.filter(
      (exam) => commissionStates.loadedOutcome(exam) === "failed",
    );
    const otherExams = filteredExams.filter(
      (exam) => commissionStates.loadedOutcome(exam) === "other",
    );
    sortCommissionExams(openExams, unseenSet);
    for (const group of [passedExams, failedExams, otherExams])
      sortCommissionExams(group, unseenSet);

    commissionTabBadge.hidden = unseenIds.length === 0;
    commissionTabBadge.textContent =
      unseenIds.length > 9 ? "9+" : String(unseenIds.length || "!");
    commissionUpdates.hidden = !enabled;
    document.getElementById("commissionDisabled").hidden = enabled;
    if (!enabled) return;

    commissionUpdatesTitle.textContent = unseenIds.length
      ? t`${unseenIds.length} ${unseenIds.length === 1 ? t`aggiornamento` : t`aggiornamenti`} da leggere`
      : t`Stato della commissione`;
    commissionLastCheck.textContent = formatCommissionCapture(
      stored.commissionExamsCapturedAt,
    );
    markCommissionSeenButton.hidden = unseenIds.length === 0;
    commissionExamList.replaceChildren();
    loadedPassedExamList.replaceChildren();
    loadedFailedExamList.replaceChildren();
    loadedOtherExamList.replaceChildren();

    for (const exam of openExams) {
      const card = createCommissionExamCard(exam, unseenSet);
      if (card) commissionExamList.append(card);
    }
    for (const [group, list] of [
      [passedExams, loadedPassedExamList],
      [failedExams, loadedFailedExamList],
      [otherExams, loadedOtherExamList],
    ]) {
      for (const exam of group) {
        const card = createCommissionExamCard(exam, unseenSet);
        if (card) list.append(card);
      }
    }

    commissionExamEmpty.hidden = openExams.length > 0;
    commissionExamEmpty.textContent = stored.commissionExamsCapturedAt
      ? t`Nessun esame in attesa o ancora da confermare.`
      : t`Non è stata ancora creata una situazione iniziale.`;
    const loadedUnseen = loadedExams.filter((exam) =>
      unseenSet.has(commissionExamKey(exam)),
    ).length;
    confirmedExamsToggle.hidden = loadedExams.length === 0;
    confirmedExamsLabel.textContent = t`Esiti caricati (${loadedExams.length})${loadedUnseen ? t` · ${loadedUnseen} da leggere` : ""}`;
    for (const [group, section, count] of [
      [passedExams, loadedPassedGroup, loadedPassedCount],
      [failedExams, loadedFailedGroup, loadedFailedCount],
      [otherExams, loadedOtherGroup, loadedOtherCount],
    ]) {
      const outcome = section.dataset.outcome;
      const unread = loadedExams.filter(exam =>
        commissionStates.loadedOutcome(exam) === outcome && unseenSet.has(commissionExamKey(exam))
      ).length;
      count.textContent = `(${group.length})${unread ? t` · ${unread} da leggere` : ""}`;
    }
    if (!loadedExams.length) {
      confirmedExamsToggle.setAttribute("aria-expanded", "false");
      confirmedExamsPanel.hidden = true;
    }
  }

  let commissionRead = 0;
  async function readCommissionUpdates() {
    const read = ++commissionRead;
    const result = await runtimeMessage({ type: "PEGASO_COMMISSION_OBSERVATION_GET" });
    if (read !== commissionRead) return;
    const enabled = commissionCheckEnabledCheckbox.checked;
    renderCommissionUpdates({ ...result, commissionCheckEnabled: enabled });
  }
  function withActiveCourseTab(callback) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) =>
      callback(tabs[0]?.id ?? null),
    );
  }
  async function runtimeMessage(message) {
    if (["PEGASO_GET_OPERATION", "PEGASO_ACQUIRE_OPERATION", "PEGASO_RELEASE_OPERATION",
      "PEGASO_START_EXPORT", "PEGASO_START_TEST_EXPORT", "PEGASO_CANCEL_EXPORT",
      "PEGASO_COMMISSION_OBSERVATION_GET", "PEGASO_COMMISSION_MARK_SEEN",
      "PEGASO_CLEAR_COMMISSION_MEMORY_ALL_TABS"].includes(message.type)) {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !Number.isInteger(tab.windowId) || typeof tab.incognito !== "boolean") return { accepted: false };
      message = { ...message, sourceTabId: message.sourceTabId ?? tab.id,
        popupWindowId: tab.windowId, popupIncognito: tab.incognito };
    }
    return new Promise(resolve => {
      chrome.runtime.sendMessage(message, response => resolve(
        chrome.runtime.lastError ? { accepted: false, reason: chrome.runtime.lastError.message } : response,
      ));
    });
  }

  chrome.storage.local.get(
    {
      enabled: true,
      stopAtTests: false,
      autoCompleteTests: false,
      autoplaySkipCompletedVideos: false,
      pegasoContinuousFullscreen: false,
      autoplayChapterLimitEnabled: false,
      autoplayChapterLimits: {},
      autoplayChapterLimitSessions: {},
      autoplayChapterLimitStatuses: {},
      courseProgressOverlayEnabled: false,
      courseProgressOverlayPosition: "bottom",
      courseProgressThresholdEnabled: false,
      autoplayStopAt70Enabled: false,
      autoplayStopAt70BypassedCourses: {},
      playbackErrorRecovery: "automatic",
      ...themeSettings,
      themePreference: "system",
      menuSize: "medium",
      floatingMenuEnabled: true,
      floatingMenuLayout: floatingLayoutApi.DEFAULT_LAYOUT,
      commissionCheckEnabled: false,
      commissionCheckInterval: commissionStates.DEFAULT_CHECK_INTERVAL,
      gamingCosmetics: { barStyle: "arcane", launcherStyle: "arcane" },
      ...soundApi.DEFAULTS,
    },
    (result) => {
      checkbox.checked = result.enabled;
      continuousFullscreenCheckbox.checked = result.pegasoContinuousFullscreen === true;
      continuousFullscreenCheckbox.disabled = false;
      autoplaySkipCompletedVideosCheckbox.checked = result.autoplaySkipCompletedVideos === true;
      renderTestBehavior(result.stopAtTests, result.autoCompleteTests);
      chapterLimitMaps = {
        limits: result.autoplayChapterLimits || {},
        sessions: result.autoplayChapterLimitSessions || {},
      };
      chapterLimitStatuses = result.autoplayChapterLimitStatuses || {};
      autoplayStopAt70BypassedCourses =
        result.autoplayStopAt70BypassedCourses || {};
      renderCourseProgressPreferences(
        result.courseProgressOverlayEnabled,
        result.courseProgressOverlayPosition,
        result.courseProgressThresholdEnabled,
        result.autoplayStopAt70Enabled,
      );
      renderPlaybackErrorRecovery(result.playbackErrorRecovery);
      for (const key of Object.keys(themeSettings)) themeSettings[key] = result[key];
      renderThemeSelection();
      renderThemePreference(result.themePreference);
      renderMenuSize(result.menuSize);
      floatingMenuEnabledCheckbox.checked = result.floatingMenuEnabled;
      renderFloatingMenuLayout(result.floatingMenuLayout);
      commissionCheckEnabledCheckbox.checked = result.commissionCheckEnabled;
      renderCommissionInterval(result.commissionCheckInterval);
      renderSoundPreferences(result);
      gamingCosmetics = achievements.normalizeCosmetics(
        result.gamingCosmetics,
        result.studywingAchievements,
      );
      updateAutoplayControls();
      updateStatus(result.enabled);
      readCommissionUpdates();
      renderCourseProgress();
      renderAchievements(result.studywingAchievements);
      claimEnabledGamingAchievements();
    },
  );
  let operationRefresh = 0;
  async function refreshOperation() {
    const refresh = ++operationRefresh;
    const response = await runtimeMessage({ type: "PEGASO_GET_OPERATION" });
    if (refresh !== operationRefresh) return;
    const previous = activeOperation;
    renderOperation(response?.operation ?? null);
    actionAnimations.operationChanged({ oldValue: previous, newValue: activeOperation });
  }
  refreshOperation();
  withActiveCourseTab((tabId) => {
    if (!tabId) return;
    chrome.tabs.sendMessage(
      tabId,
      { type: "PEGASO_CONTINUOUS_FULLSCREEN_AVAILABILITY" },
      { frameId: 0 },
      (response) => {
        if (chrome.runtime.lastError) return;
        continuousFullscreenSetting.hidden = response?.available !== true;
      },
    );
    activeCourseTabId = tabId;
    updateAutoplayControls();
    chrome.tabs.sendMessage(
      tabId,
      { type: "PEGASO_CHAPTER_LIMIT_STATUS_REQUEST" },
      { frameId: 0 },
      (response) => {
        if (chrome.runtime.lastError || !response?.status) return;
        chapterLimitStatus = response.status;
        renderChapterLimit();
      },
    );
    chrome.tabs.sendMessage(
      tabId,
      { type: "PEGASO_COURSE_PROGRESS_STATUS_REQUEST" },
      { frameId: 0 },
      (response) => {
        if (chrome.runtime.lastError || !response?.status) return;
        renderCourseProgress(response.status);
      },
    );
  });
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (
      message?.type === "PEGASO_COURSE_PROGRESS_STATUS" &&
      sender?.tab?.id === activeCourseTabId
    ) {
      renderCourseProgress(message.status || null);
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.visualStyle || changes.themePreference || changes.extensionTheme) actionAnimations.clear();
    if (changes.pegasoOperationChanged) refreshOperation();
    if (changes.enabled) {
      checkbox.checked = changes.enabled.newValue !== false;
      updateStatus(checkbox.checked);
      updateAutoplayControls();
    }
    if (changes.pegasoContinuousFullscreen) {
      continuousFullscreenCheckbox.checked = changes.pegasoContinuousFullscreen.newValue === true;
    }
    if (changes.autoplaySkipCompletedVideos) {
      autoplaySkipCompletedVideosCheckbox.checked = changes.autoplaySkipCompletedVideos.newValue === true;
      renderAutoplayOptionsSummary();
    }
    if (changes.stopAtTests || changes.autoCompleteTests) {
      chrome.storage.local.get(
        { stopAtTests: false, autoCompleteTests: false },
        (result) =>
          renderTestBehavior(result.stopAtTests, result.autoCompleteTests),
      );
    }
    if (
      changes.autoplayChapterLimitStatuses ||
      changes.autoplayChapterLimitEnabled ||
      changes.autoplayChapterLimits ||
      changes.autoplayChapterLimitSessions
    ) {
      chrome.storage.local.get(
        {
          autoplayChapterLimitEnabled: false,
          autoplayChapterLimits: {},
          autoplayChapterLimitSessions: {},
          autoplayChapterLimitStatuses: {},
        },
        (result) => {
          chapterLimitMaps = {
            limits: result.autoplayChapterLimits || {},
            sessions: result.autoplayChapterLimitSessions || {},
          };
          chapterLimitStatuses = result.autoplayChapterLimitStatuses || {};
          if (chapterLimitStatus?.courseCode) {
            chapterLimitStatus = courseScopedValue(
              chapterLimitStatuses,
              chapterLimitStatus.courseCode,
              chapterLimitStatus.platformId,
            ) || chapterLimitStatus;
          }
          if (chapterLimitStatus)
            chapterLimitStatus.enabled =
              result.autoplayChapterLimitEnabled === true;
          renderChapterLimit();
        },
      );
    }
    if (
      changes.courseProgressOverlayEnabled ||
      changes.courseProgressOverlayPosition ||
      changes.courseProgressThresholdEnabled ||
      changes.autoplayStopAt70Enabled ||
      changes.autoplayStopAt70BypassedCourses
    ) {
      chrome.storage.local.get(
        {
          courseProgressOverlayEnabled: false,
          courseProgressOverlayPosition: "bottom",
          courseProgressThresholdEnabled: false,
          autoplayStopAt70Enabled: false,
          autoplayStopAt70BypassedCourses: {},
        },
        (result) => {
          autoplayStopAt70BypassedCourses =
            result.autoplayStopAt70BypassedCourses || {};
          renderCourseProgressPreferences(
            result.courseProgressOverlayEnabled,
            result.courseProgressOverlayPosition,
            result.courseProgressThresholdEnabled,
            result.autoplayStopAt70Enabled,
          );
        },
      );
    }
    if (changes.playbackErrorRecovery)
      renderPlaybackErrorRecovery(changes.playbackErrorRecovery.newValue);
    if (
      changes.soundNotificationsEnabled ||
      changes.notificationSound ||
      changes.notificationVolume
    ) {
      chrome.storage.local.get(soundApi.DEFAULTS, renderSoundPreferences);
    }
    let themeSelectionChanged = false;
    for (const key of Object.keys(themeSettings)) {
      if (!changes[key]) continue;
      themeSettings[key] = changes[key].newValue;
      themeSelectionChanged = true;
    }
    if (themeSelectionChanged) renderThemeSelection();
    if (changes.studywingAchievements)
      renderAchievements(changes.studywingAchievements.newValue);
    if (changes.gamingCosmetics) {
      gamingCosmetics = achievements.normalizeCosmetics(
        changes.gamingCosmetics.newValue,
        achievementState,
      );
      renderRewards();
    }
    if (changes.themePreference)
      renderThemePreference(changes.themePreference.newValue);
    if (changes.menuSize) renderMenuSize(changes.menuSize.newValue);
    if (changes.floatingMenuEnabled)
      floatingMenuEnabledCheckbox.checked =
        changes.floatingMenuEnabled.newValue === true;
    if (changes.floatingMenuLayout)
      renderFloatingMenuLayout(changes.floatingMenuLayout.newValue);
    if (changes.commissionCheckEnabled)
      commissionCheckEnabledCheckbox.checked =
        changes.commissionCheckEnabled.newValue === true;
    if (changes.commissionCheckInterval)
      renderCommissionInterval(commissionStates.normalizeCheckInterval(changes.commissionCheckInterval.newValue));
    else if (changes.commissionCheckEnabled) renderCommissionInterval();
    if (
      changes.commissionCheckEnabled ||
      changes.commissionObservationChanged
    ) {
      readCommissionUpdates();
    }
  });
  checkbox.addEventListener("change", () => {
    updateStatus(checkbox.checked);
    updateAutoplayControls();
    chrome.storage.local.set({ enabled: checkbox.checked });
    if (checkbox.checked) actionAnimations.play(autoplayControlSprite);
    if (checkbox.checked) claimAchievement("discover-autoplay");
  });

  continuousFullscreenCheckbox.addEventListener("change", () => {
    chrome.storage.local.set({ pegasoContinuousFullscreen: continuousFullscreenCheckbox.checked });
  });

  autoplaySkipCompletedVideosCheckbox.addEventListener("change", () => {
    chrome.storage.local.set({
      autoplaySkipCompletedVideos: autoplaySkipCompletedVideosCheckbox.checked,
    });
    renderAutoplayOptionsSummary();
  });
  findFirstIncompleteButton.addEventListener("click", () => {
    findFirstIncompleteButton.disabled = true;
    firstIncompleteStatus.textContent =
      t`Avvio della ricerca dall’inizio del corso…`;
    withActiveCourseTab((tabId) => {
      if (!tabId) {
        firstIncompleteStatus.textContent =
          t`Apri prima la pagina delle lezioni di un corso.`;
        updateAutoplayControls();
        return;
      }
      chrome.tabs.sendMessage(
        tabId,
        { type: "PEGASO_FIND_FIRST_INCOMPLETE_COMMAND" },
        { frameId: 0 },
        (response) => {
          if (chrome.runtime.lastError || !response?.accepted) {
            firstIncompleteStatus.textContent =
              response?.reason ||
              t`Impossibile avviare la ricerca. Ricarica la pagina del corso e riprova.`;
            updateAutoplayControls();
            return;
          }
          firstIncompleteStatus.textContent = response.alreadyRunning
            ? t`La ricerca è già in corso nella pagina del corso.`
            : t`Ricerca avviata nella pagina del corso.`;
          setTimeout(updateAutoplayControls, 1500);
        },
      );
    });
  });
  for (const radio of testBehaviorRadios)
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      const behavior = selectedTestBehavior();
      chrome.storage.local.set({
        stopAtTests: behavior === "stop",
        autoCompleteTests: behavior === "complete",
      });
    });
  chapterLimitEnabledCheckbox.addEventListener("change", () => {
    chrome.storage.local.set({
      autoplayChapterLimitEnabled: chapterLimitEnabledCheckbox.checked,
    });
    if (chapterLimitEnabledCheckbox.checked && chapterLimitStatus?.courseCode)
      claimAchievement("configure-autoplay-limit");
  });
  chapterLimitMinus.addEventListener("click", () =>
    updateChapterLimitValue((Number(chapterLimitStatus?.limit) || 1) - 1),
  );
  chapterLimitPlus.addEventListener("click", () =>
    updateChapterLimitValue((Number(chapterLimitStatus?.limit) || 1) + 1),
  );
  chapterLimitValue.addEventListener("change", commitChapterLimitInput);
  chapterLimitValue.addEventListener("blur", commitChapterLimitInput);
  chapterLimitValue.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      commitChapterLimitInput();
      chapterLimitValue.blur();
    }
  });
  chapterLimitSlider.addEventListener("input", () => {
    chapterLimitValue.value = chapterLimitSlider.value;
    chapterLimitSlider.dataset.flameLevel = String(
      flameLevelForLimit(
        Number(chapterLimitSlider.value),
        Number(chapterLimitSlider.max),
      ),
    );
  });
  chapterLimitSlider.addEventListener("change", () =>
    updateChapterLimitValue(chapterLimitSlider.value),
  );
  chapterLimitResume.addEventListener("click", () => {
    if (!chapterLimitStatus?.courseCode) return;
    chapterLimitMaps.sessions = setCourseScopedValue(
      chapterLimitMaps.sessions,
      chapterLimitStatus.courseCode,
      chapterLimitStatus.platformId,
      {
      courseCode: chapterLimitStatus.courseCode,
      completed: 0,
      reached: false,
      lastChapterKey: "",
      soundSessionId: Date.now(),
      },
    );
    chrome.storage.local.set({
      autoplayChapterLimitSessions: chapterLimitMaps.sessions,
    });
  });
  courseProgressOverlayEnabledCheckbox.addEventListener("change", () => {
    chrome.storage.local.set({
      courseProgressOverlayEnabled:
        courseProgressOverlayEnabledCheckbox.checked,
    });
    if (courseProgressOverlayEnabledCheckbox.checked)
      claimAchievement("enable-progress-overlay");
  });
  for (const radio of courseProgressPositionRadios)
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      chrome.storage.local.set({
        courseProgressOverlayPosition: normalizedCourseProgressPosition(
          radio.value,
        ),
      });
    });
  courseProgressThresholdEnabledCheckbox.addEventListener("change", () => {
    chrome.storage.local.set({
      courseProgressThresholdEnabled:
        courseProgressThresholdEnabledCheckbox.checked,
    });
    if (courseProgressThresholdEnabledCheckbox.checked)
      claimAchievement("enable-70-advice");
  });
  autoplayStopAt70EnabledCheckbox.addEventListener("change", () => {
    autoplayStopAt70BypassedCourses = {};
    chrome.storage.local.set({
      autoplayStopAt70Enabled: autoplayStopAt70EnabledCheckbox.checked,
      autoplayStopAt70BypassedCourses: {},
    });
  });
  autoplayStopAt70Resume.addEventListener("click", () =>
    updateAutoplayStopAt70Bypass(true),
  );
  for (const radio of playbackErrorRecoveryRadios)
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      chrome.storage.local.set({
        playbackErrorRecovery: selectedPlaybackErrorRecovery(),
      });
      actionAnimations.play(playbackRecoveryControlSprite);
    });
  soundNotificationsEnabledCheckbox.addEventListener("change", () => {
    chrome.storage.local.set({
      soundNotificationsEnabled: soundNotificationsEnabledCheckbox.checked,
    });
    renderSoundPreferences({
      soundNotificationsEnabled: soundNotificationsEnabledCheckbox.checked,
      notificationSound: notificationSoundSelect.value,
      notificationVolume: notificationVolumeInput.value,
    });
    if (soundNotificationsEnabledCheckbox.checked)
      actionAnimations.play(soundNotificationControlSprite);
  });
  notificationSoundSelect.addEventListener("change", () =>
    chrome.storage.local.set({
      notificationSound: soundApi.normalizeSound(notificationSoundSelect.value),
    }),
  );
  notificationVolumeInput.addEventListener("input", () => {
    const volume = soundApi.normalizeVolume(notificationVolumeInput.value);
    notificationVolumeValue.value = `${volume}%`;
    notificationVolumeValue.textContent = `${volume}%`;
  });
  notificationVolumeInput.addEventListener("change", () =>
    chrome.storage.local.set({
      notificationVolume: soundApi.normalizeVolume(
        notificationVolumeInput.value,
      ),
    }),
  );
  previewNotificationSoundButton.addEventListener(
    "click",
    previewNotificationSound,
  );
  for (const radio of visualStyleRadios)
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      const preferences = globalThis.PlumePilotThemes.selectionPreferences(radio.value);
      if (!preferences) return;
      chrome.storage.local.set(preferences, () => {
        if (chrome.runtime.lastError) renderThemeSelection();
        else if (radio.value === "gaming") claimEnabledGamingAchievements();
      });
    });
  for (const radio of themePreferenceRadios)
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      chrome.storage.local.set({ themePreference: selectedThemePreference() });
    });
  for (const radio of menuSizeRadios)
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      const menuSize = selectedMenuSize();
      renderMenuSize(menuSize);
      chrome.storage.local.set({ menuSize });
    });
  floatingMenuEnabledCheckbox.addEventListener("change", () => {
    chrome.storage.local.set({
      floatingMenuEnabled: floatingMenuEnabledCheckbox.checked,
    });
    if (floatingMenuEnabledCheckbox.checked)
      actionAnimations.play(floatingMenuControlSprite);
    if (floatingMenuEnabledCheckbox.checked)
      claimAchievement("open-floating-menu");
  });

  commissionInterval.addEventListener("change", () => {
    const value = commissionStates.normalizeCheckInterval(Number(commissionInterval.value));
    renderCommissionInterval(value);
    chrome.storage.local.set({ commissionCheckInterval: value });
  });

  commissionCheckEnabledCheckbox.addEventListener("change", () => {
    renderCommissionInterval();
    chrome.storage.local.set({
      commissionCheckEnabled: commissionCheckEnabledCheckbox.checked,
    });
    if (commissionCheckEnabledCheckbox.checked)
      actionAnimations.play(commissionControlSprite);
    if (commissionCheckEnabledCheckbox.checked)
      claimAchievement("enable-commission-check");
  });

  resetAchievementsButton.addEventListener("click", () => {
    if (
      !window.confirm(
        t`Vuoi cancellare definitivamente Traguardi, EXP e ricompense cosmetiche? Le altre preferenze di PlumePilot non verranno modificate.`,
      )
    )
      return;
    chrome.storage.local.remove(
      [
        achievements.STATE_KEY,
        "studywingPendingLessonCompletions",
        "gamingCosmetics",
      ],
      () => {
        if (chrome.runtime.lastError)
          achievementFeedback.textContent =
            t`Non è stato possibile reimpostare i Traguardi. Riprova.`;
        else {
          renderAchievements(null);
          achievementFeedback.textContent = t`Traguardi ed EXP reimpostati.`;
        }
      },
    );
  });

  for (const list of [barRewards, launcherRewards])
    list.addEventListener("click", (event) => {
      const button = event.target.closest(
        "[data-reward-kind][data-reward-style]",
      );
      if (button)
        applyReward(button.dataset.rewardKind, button.dataset.rewardStyle);
    });
  markCommissionSeenButton.addEventListener("click", async () => {
    await runtimeMessage({ type: "PEGASO_COMMISSION_MARK_SEEN" });
    readCommissionUpdates();
  });
  confirmedExamsToggle.addEventListener("click", () => {
    const expanded =
      confirmedExamsToggle.getAttribute("aria-expanded") !== "true";
    confirmedExamsToggle.setAttribute("aria-expanded", String(expanded));
    confirmedExamsPanel.hidden = !expanded;
  });

  clearCommissionDataButton.addEventListener("click", () => {
    const confirmed = window.confirm(
      t`Vuoi cancellare dal browser i dati degli esami e lo storico delle notifiche della commissione? I dati presenti sulle piattaforme universitarie non verranno modificati.`,
    );
    if (!confirmed) return;

    clearCommissionDataButton.disabled = true;
    clearCommissionDataStatus.textContent = t`Cancellazione in corso…`;
    runtimeMessage({ type: "PEGASO_CLEAR_COMMISSION_MEMORY_ALL_TABS" }).then(result => {
      clearCommissionDataStatus.textContent = result?.accepted === true
        ? t`Dati e cache temporanea degli esami cancellati.`
        : t`Non è stato possibile cancellare i dati. Riprova.`;
      clearCommissionDataButton.disabled = false;
      readCommissionUpdates();
    });
  });

  const panelAnimations = new WeakMap();
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function stopPanelAnimation(panel) {
    const animation = panelAnimations.get(panel);
    if (animation) animation.cancel();
    panelAnimations.delete(panel);
    panel.classList.remove("is-expanding", "is-collapsing");
  }

  function closeInfoPanel(panel) {
    if (!panel || panel.hidden) return Promise.resolve();

    stopPanelAnimation(panel);
    const startHeight = panel.getBoundingClientRect().height;
    panel.classList.add("is-collapsing");
    const animation = panel.animate(
      [
        { height: `${startHeight}px`, opacity: 1 },
        { height: "0px", opacity: 0 },
      ],
      {
        duration: reduceMotion.matches ? 0 : 200,
        easing: "ease",
        fill: "forwards",
      },
    );
    panelAnimations.set(panel, animation);

    return animation.finished
      .catch(() => {})
      .then(() => {
        if (panelAnimations.get(panel) !== animation) return;
        panel.hidden = true;
        panel.style.height = "";
        panel.style.opacity = "";
        stopPanelAnimation(panel);
      });
  }

  function openInfoPanel(panel) {
    if (!panel) return;

    stopPanelAnimation(panel);
    panel.hidden = false;
    panel.classList.add("is-expanding");
    const targetHeight = panel.scrollHeight;
    const animation = panel.animate(
      [
        { height: "0px", opacity: 0 },
        { height: `${targetHeight}px`, opacity: 1 },
      ],
      {
        duration: reduceMotion.matches ? 0 : 220,
        easing: "ease",
        fill: "forwards",
      },
    );
    panelAnimations.set(panel, animation);

    animation.finished
      .catch(() => {})
      .then(() => {
        if (panelAnimations.get(panel) !== animation) return;
        panel.style.height = "";
        panel.style.opacity = "";
        stopPanelAnimation(panel);
        // The shared expansion binding reveals this panel after its animation.
      });
  }

  const infoToggleButtons = document.querySelectorAll(
    ".expand-button, .about-link",
  );
  infoToggleButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const panel = document.getElementById(
        button.getAttribute("aria-controls"),
      );
      const willOpen = button.getAttribute("aria-expanded") !== "true";

      infoToggleButtons.forEach((otherButton) => {
        const otherPanel = document.getElementById(
          otherButton.getAttribute("aria-controls"),
        );
        otherButton.setAttribute("aria-expanded", "false");
        if (otherPanel && otherPanel !== panel) closeInfoPanel(otherPanel);
      });

      button.setAttribute("aria-expanded", String(willOpen));
      if (willOpen) openInfoPanel(panel);
      else closeInfoPanel(panel);
    });
  });

  turboTestsButton.addEventListener("click", () => {
    const stopping = activeOperation?.kind === "turbo";
    turboTestsButton.disabled = true;
    turboTestsStatus.textContent = stopping
      ? t`Interruzione dopo l’operazione corrente…`
      : t`Avvio dei test automatici…`;
    withActiveCourseTab(async (tabId) => {
      if (!tabId) {
        turboTestsStatus.textContent =
          t`Apri prima la pagina di un corso supportato.`;
        turboTestsButton.disabled = false;
        return;
      }
      let operationId = activeOperation?.id;
      if (!stopping) {
        const acquired = await runtimeMessage({
          type: "PEGASO_ACQUIRE_OPERATION",
          kind: "turbo",
          sourceTabId: tabId,
        });
        if (!acquired?.accepted) {
          renderOperation(acquired?.operation);
          return;
        }
        operationId = acquired.operation.id;
      }
      if (!stopping) actionAnimations.expectStart(operationId, turboTestsSprite);
      chrome.tabs.sendMessage(
        tabId,
        {
          type: "PEGASO_TURBO_TESTS_COMMAND",
          action: stopping ? "stop" : "start",
          operationId,
        },
        { frameId: 0 },
        async (response) => {
          if (chrome.runtime.lastError || !response?.accepted) {
            if (!stopping) {
              actionAnimations.cancelStart(operationId);
              await runtimeMessage({
                type: "PEGASO_RELEASE_OPERATION",
                operationId,
              });
            }
            turboTestsStatus.textContent =
              t`Impossibile avviare l’operazione. Ricarica la pagina del corso e riprova.`;
            turboTestsButton.disabled = false;
          }
        },
      );
    });
  });

  objectivesButton.addEventListener("click", () => {
    const stopping = activeOperation?.kind === "objectives";
    objectivesButton.disabled = true;
    objectivesStatus.textContent = stopping
      ? t`Interruzione dopo l’operazione corrente…`
      : t`Avvio del completamento degli Obiettivi…`;
    withActiveCourseTab(async (tabId) => {
      if (!tabId) {
        objectivesStatus.textContent =
          t`Apri prima la pagina di un corso supportato.`;
        objectivesButton.disabled = false;
        return;
      }
      let operationId = activeOperation?.id;
      if (!stopping) {
        const acquired = await runtimeMessage({
          type: "PEGASO_ACQUIRE_OPERATION",
          kind: "objectives",
          sourceTabId: tabId,
        });
        if (!acquired?.accepted) {
          renderOperation(acquired?.operation);
          return;
        }
        operationId = acquired.operation.id;
      }
      if (!stopping) actionAnimations.expectStart(operationId, objectivesSprite, "objectives-arrow");
      chrome.tabs.sendMessage(
        tabId,
        {
          type: "PEGASO_OBJECTIVES_COMMAND",
          action: stopping ? "stop" : "start",
          operationId,
        },
        { frameId: 0 },
        async (response) => {
          if (chrome.runtime.lastError || !response?.accepted) {
            if (!stopping) {
              actionAnimations.cancelStart(operationId);
              await runtimeMessage({
                type: "PEGASO_RELEASE_OPERATION",
                operationId,
              });
            }
            objectivesStatus.textContent =
              t`Impossibile avviare l’operazione. Ricarica la pagina del corso e riprova.`;
            objectivesButton.disabled = false;
          }
        },
      );
    });
  });

  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) actionAnimations.clear();
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (selectedThemePreference() === "system") actionAnimations.clear();
  });

  function showExportStartFailure(status, response, fallback) {
    if (response?.operation?.phase === "building") {
      void refreshOperation();
      return;
    }
    if (activeOperation?.phase === "building" && response?.operation) return;
    status.textContent = response?.operation ? operationLabel(response.operation) : fallback;
  }

  function startMaterialsExport() {
    materialsStatus.textContent = t`Avvio della raccolta delle dispense…`;
    withActiveCourseTab(async (tabId) => {
      if (!tabId) {
        materialsStatus.textContent =
          t`Apri prima la pagina di un corso supportato.`;
        return;
      }
      const response = await runtimeMessage({
        type: "PEGASO_START_EXPORT",
        format: "materials",
        sourceTabId: tabId,
        requestSource: "toolbar-popup",
      });
      if (!response?.accepted) {
        showExportStartFailure(materialsStatus, response,
          t`Impossibile avviare l’operazione. Ricarica la pagina del corso e riprova.`);
      } else {
        actionAnimations.play(materialsSprite);
      }
    });
  }
  async function toggleMaterialsExport() {
    const collecting =
      activeOperation?.kind === "materials" &&
      activeOperation?.phase === "collecting";
    if (!collecting) {
      startMaterialsExport();
      return;
    }
    materialsStatus.textContent = t`Interruzione della raccolta delle dispense…`;
    const response = await runtimeMessage({
      type: "PEGASO_CANCEL_EXPORT",
      operationId: activeOperation.id,
    });
    if (!response?.accepted) {
      if (response?.operation) renderOperation(response.operation);
      else
        materialsStatus.textContent =
          response?.reason || t`Impossibile interrompere la raccolta.`;
    }
  }
  exportCourseMaterialsButton.addEventListener("click", toggleMaterialsExport);

  createTestCollectionButton.addEventListener("click", () => {
    const collecting =
      activeOperation?.kind === "tests" &&
      activeOperation?.phase === "collecting";
    if (collecting) {
      testCollectionStatus.textContent =
        t`Interruzione della raccolta dei test…`;
      runtimeMessage({
        type: "PEGASO_CANCEL_EXPORT",
        operationId: activeOperation.id,
      });
      return;
    }
    testCollectionStatus.textContent = t`Avvio della raccolta dei test…`;
    withActiveCourseTab(async (tabId) => {
      if (!tabId) {
        testCollectionStatus.textContent =
          t`Apri prima la pagina di un corso supportato.`;
        return;
      }
      const response = await runtimeMessage({
        type: "PEGASO_START_TEST_EXPORT",
        sourceTabId: tabId,
        requestSource: "toolbar-popup",
      });
      if (!response?.accepted) {
        showExportStartFailure(testCollectionStatus, response,
          response?.reason || t`Impossibile avviare la raccolta.`);
      } else {
        actionAnimations.play(testCollectionSprite);
      }
    });
  });
})();
