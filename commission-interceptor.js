(() => {
  "use strict";

  if (window !== window.top || window.__studyWingCommissionInterceptorInstalled) return;
  window.__studyWingCommissionInterceptorInstalled = true;

  const TARGET_PATH = "/student/exam-online/exams-list-done";
  const RESPONSE_MESSAGE = "STUDYWING_COMMISSION_EXAMS_RESPONSE";
  const REQUEST_MESSAGE = "STUDYWING_COMMISSION_EXAMS_REQUEST";
  const CANCEL_MESSAGE = "STUDYWING_COMMISSION_EXAMS_CANCEL";
  const CLEAR_MESSAGE = "STUDYWING_COMMISSION_EXAMS_CLEAR_MEMORY";
  const TURBO_API_REQUEST = "STUDYWING_TURBO_API_REQUEST";
  const TURBO_API_RESPONSE = "STUDYWING_TURBO_API_RESPONSE";
  const TURBO_API_CANCEL = "STUDYWING_TURBO_API_CANCEL";
  const PAGE_LESSON_SNAPSHOT = "STUDYWING_PAGE_LESSON_SNAPSHOT";
  const AUTH_RETIRED = "STUDYWING_AUTH_CONTEXT_RETIRED";
  const VISIT_CHANGED = "STUDYWING_ACADEMIC_VISIT_CHANGED";
  const COMMISSION_AUTH_QUERY = "STUDYWING_COMMISSION_AUTH_QUERY";
  const COMMISSION_AUTH_STATUS = "STUDYWING_COMMISSION_AUTH_STATUS";
  const AUTH_AVAILABLE = "STUDYWING_COMMISSION_AUTH_AVAILABLE";
  const AUTH_IDLE = "STUDYWING_AUTH_CREDENTIAL_IDLE";
  const PLATFORM_API_ORIGINS = Object.freeze([
    ["pegaso", "pegaso.multiversity.click", "https://lms-api.prod.pegaso.multiversity.click"],
    ["mercatorum", "mercatorum.multiversity.click", "https://lms-api.prod.mercatorum.multiversity.click"],
    ["utsr", "utsr.multiversity.click", "https://lms-api.prod.utsr.multiversity.click"],
  ]);
  const pageHostname = window.location.hostname.toLowerCase();
  const platformEntry = PLATFORM_API_ORIGINS.find(
    ([, pageDomain]) => pageHostname === pageDomain || pageHostname.endsWith(`.${pageDomain}`),
  );
  if (!platformEntry) return;
  const [PLATFORM_ID, , API_ORIGIN] = platformEntry;
  const API_TIMEOUT_MS = 15000;
  const AUTH_RETENTION_MS = 15 * 60 * 1000;
  let generation = 0;
  let bearerExpires = 0;
  let bearerTimer;
  let bearerExpired = false;
  let currentVisit = visit();
  let observeProgress = false;
  let bearerToken = null;
  let credentialGeneration = 0;
  let academicCredentialVisit = -1;
  let commissionCredentialGeneration = -1;
  let commissionAuthReason = "unobserved";
  let commissionAuthStatus = null;
  let activeCommissionRequest = null;
  let commissionController = null;
  const turboControllers = new Map();
  const courseOutlines = new Map();
  function visit() {
    const path = window.location.pathname ?? new URL(window.location.href).pathname;
    return path.match(/\/videolezioni\/([A-Za-z0-9_-]{3,80})(?:\/|$)/i)?.[1] ?? path;
  }

  function clearAcademicWork() {
    for (const controller of turboControllers.values()) controller.abort();
    turboControllers.clear();
  }

  function clearAuthorization() {
    credentialGeneration++;
    commissionCredentialGeneration = -1;
    bearerToken = null;
    bearerExpires = 0;
    clearTimeout(bearerTimer);
    cancelCommissionRequest();
    clearAcademicWork();
  }

  function retireAuthentication(reason = "session-changed", status = null) {
    generation++;
    bearerExpired = false;
    courseOutlines.clear();
    clearAuthorization();
    commissionAuthReason = reason;
    commissionAuthStatus = status;
    window.postMessage({ type: AUTH_RETIRED }, window.location.origin || "*");
  }

  function checkVisit() {
    const current = visit();
    if (current !== currentVisit) {
      currentVisit = current;
      if (/(?:^|\/)(?:login|logout|signout)(?:\/|$)/i.test(window.location.pathname)) {
        retireAuthentication("authentication-route");
        return generation;
      }
      generation++;
      courseOutlines.clear();
      clearAcademicWork();
      cancelCommissionRequest();
      window.postMessage({ type: VISIT_CHANGED }, window.location.origin || "*");
    }
    if (bearerExpires && Date.now() >= bearerExpires) {
      // An idle bearer is discarded without invalidating local work that
      // already finished its authenticated collection.
      bearerExpired = true;
      clearAuthorization();
      commissionAuthReason = "idle-expired";
      commissionAuthStatus = null;
      window.postMessage({ type: AUTH_IDLE }, window.location.origin || "*");
    }
    return generation;
  }

  function renewAuthorization() {
    bearerExpires = Date.now() + AUTH_RETENTION_MS;
    clearTimeout(bearerTimer);
    bearerTimer = setTimeout(checkVisit, AUTH_RETENTION_MS);
  }

  // Retirement hints can only discard existing data. The provider still owns session validity.
  window.addEventListener("pagehide", () => retireAuthentication("document-retired"));
  window.addEventListener("popstate", checkVisit);
  window.navigation?.addEventListener("currententrychange", checkVisit);

  function isCurrentPlatformApiUrl(value) {
    try {
      return new URL(String(value), window.location.href).origin === API_ORIGIN;
    } catch {
      return false;
    }
  }

  function courseOutlineCode(value) {
    try {
      const url = new URL(String(value), window.location.href);
      if (url.origin !== API_ORIGIN) return null;
      const match = url.pathname.match(/^\/student\/course\/([^/]+)\/video-lessons\/0\/?$/i);
      if (!match) return null;
      const courseCode = decodeURIComponent(match[1]);
      return validCourseCode(courseCode) ? courseCode : null;
    } catch {
      return null;
    }
  }

  function rememberAuthorization(headers, requestUrl) {
    if (!headers || !isCurrentPlatformApiUrl(requestUrl)) return;
    try {
      const authorization = new Headers(headers).get("authorization")?.trim();
      checkVisit();
      if (/^Bearer\s+\S+$/i.test(authorization || "")) {
        // After idle cleanup there is no previous bearer left to compare.
        if (bearerExpired || (bearerToken && bearerToken !== authorization)) retireAuthentication();
        bearerToken = authorization;
        academicCredentialVisit = generation;
        renewAuthorization();
        return credentialGeneration;
      }
    } catch {
      // Ignore header shapes that the browser cannot normalize.
    }
  }

  function commissionCredentialAvailable() {
    return Boolean(bearerToken) && commissionCredentialGeneration === credentialGeneration &&
      typeof originalFetch === "function";
  }

  function rememberCommissionSubmission(observedCredential) {
    // The commission endpoint validates the existing provider credential. A
    // different endpoint's 2xx response is not a prerequisite for that check.
    if (observedCredential !== credentialGeneration || !bearerToken || commissionCredentialAvailable()) return;
    commissionCredentialGeneration = credentialGeneration;
    commissionAuthReason = "provider-request-observed";
    commissionAuthStatus = null;
    window.postMessage({ type: AUTH_AVAILABLE }, window.location.origin || "*");
  }

  function observeProviderRejection(observedCredential, status, responseUrl) {
    if (observedCredential !== credentialGeneration || !bearerToken || !isCurrentPlatformApiUrl(responseUrl)) return false;
    // A headerless request proves nothing about the retained credential. A
    // 403 on a different resource can be specific to that resource.
    if (status !== 401 && !(status === 403 && new URL(String(responseUrl), window.location.href).pathname === TARGET_PATH)) return false;
    retireAuthentication("provider-rejected", status);
    return true;
  }

  function validCourseCode(value) {
    return typeof value === "string" && /^[A-Za-z0-9_-]{3,80}$/.test(value);
  }

  function validPositiveInteger(value) {
    return Number.isInteger(Number(value)) && Number(value) > 0;
  }

  function validNonNegativeInteger(value) {
    return value !== null && value !== "" && typeof value !== "boolean" &&
      Number.isInteger(Number(value)) && Number(value) >= 0;
  }

  function normalizeCourseOutline(body) {
    if (!Array.isArray(body?.data)) return [];
    return body.data
      .slice(0, 1000)
      .map((entry, masterOrder) => {
        const displayOrder = Number(entry?.display_order);
        const percentage = Number(entry?.percentage);
        if (!Number.isInteger(displayOrder) || displayOrder < 1) return null;
        return {
          displayOrder,
          masterOrder,
          folderId: validNonNegativeInteger(entry?.folder_id) ? Number(entry.folder_id) : null,
          id: validPositiveInteger(entry?.id) ? Number(entry.id) : null,
          lpId: validPositiveInteger(entry?.lp_id) ? Number(entry.lp_id) : null,
          title: safeString(entry?.title || entry?.name, 300),
          percentage: Number.isFinite(percentage)
            ? Math.max(0, Math.min(100, percentage))
            : 0,
        };
      })
      .filter(Boolean)
      .sort((first, second) => first.displayOrder - second.displayOrder);
  }

  function detailedLessonRoute(value) {
    try {
      const url = new URL(value, window.location.href);
      if (url.origin !== API_ORIGIN) return null;
      const match = url.pathname.match(
        /^\/student\/course\/([^/]+)\/video-lesson\/(\d+)\/paragraphs\/(\d+)\/?$/i,
      );
      if (!match) return null;
      const courseCode = decodeURIComponent(match[1]);
      const lpId = Number(match[2]);
      const paragraphId = Number(match[3]);
      if (!validCourseCode(courseCode) || !validPositiveInteger(lpId) || !validPositiveInteger(paragraphId)) {
        return null;
      }
      return { courseCode, lpId, paragraphId };
    } catch {
      return null;
    }
  }

  function rememberCourseOutline(courseCode, body) {
    if (!validCourseCode(courseCode) || Number(body?.code) !== 200) return null;
    const entries = normalizeCourseOutline(body);
    if (!entries.length) return null;
    courseOutlines.set(courseCode, entries);
    return entries;
  }

  function terminalTest(body) {
    if (!Array.isArray(body?.data)) return null;
    const tests = body.data.filter((item) => item?.contentType === "test");
    const item = tests.find((test) => Number(test.next_item_id) === 0) || tests.at(-1);
    if (!item || !validPositiveInteger(item.lp_item_id) || !validPositiveInteger(item.lp_id)) return null;
    return {
      id: validPositiveInteger(item.id) ? Number(item.id) : null,
      lp_item_id: Number(item.lp_item_id),
      lp_id: Number(item.lp_id),
      testImported: Number(item.testImported) === 1 ? 1 : 0,
      testEmpty: Number(item.testEmpty) === 1 ? 1 : 0,
      percentage: Number.isFinite(Number(item.percentage)) ? Number(item.percentage) : 0,
      next_item_id: Number.isFinite(Number(item.next_item_id)) ? Number(item.next_item_id) : null,
      title: safeString(item.title, 120),
    };
  }

  function normalizedTestSource(body) {
    const source = Array.isArray(body?.data?.testSource)
      ? body.data.testSource.slice(0, 200)
      : [];
    const questions = source.map((item, questionIndex) => {
      const answers = Array.isArray(item?.answers)
        ? item.answers.slice(0, 20).map((answer, answerIndex) => {
          const content = normalizedRichContent(answer?.answer, 6000);
          return {
            id_answer: Number.isFinite(Number(answer?.id_answer))
              ? Number(answer.id_answer)
              : answerIndex,
            answer: content.text,
            images: content.images,
          };
        })
        : [];
      const questionContent = normalizedRichContent(item?.question, 6000);
      const correctPosition = Number(item?.correct_answer);
      if ((!questionContent.text && !questionContent.images.length) || answers.length < 2) return null;
      return {
        id_question: safeString(item.id_question, 120) || String(questionIndex + 1),
        question: questionContent.text,
        images: questionContent.images,
        paragraph: normalizedRichContent(item.paragraph, 600).text,
        lessonTitle: normalizedRichContent(item.titolo_videolezione, 600).text,
        difficulty: safeString(item.difficulty, 40),
        correctPosition:
          Number.isInteger(correctPosition) &&
          correctPosition >= 1 &&
          correctPosition <= answers.length
            ? correctPosition
            : null,
        answers,
      };
    }).filter(Boolean);
    return {
      testId: validPositiveInteger(body?.data?.id) ? Number(body.data.id) : null,
      testEmpty: Number(body?.data?.testEmpty) === 1 ? 1 : 0,
      questions,
    };
  }

  function decodeHtmlEntities(value, maxLength) {
    const source = safeString(value, maxLength) || "";
    const parsed = new DOMParser().parseFromString(source, "text/html");
    return (parsed.body.textContent || "").replace(/\s+/g, " ").trim();
  }

  function safeTestImageUrl(value) {
    const decoded = decodeHtmlEntities(value, 2000);
    if (!decoded) return null;
    try {
      const url = new URL(decoded);
      const allowedHost =
        url.hostname === "ita01.s3.eu-west-1.amazonaws.com" ||
        /(?:^|\.)cloudfront\.net$/i.test(url.hostname);
      const supportedPath = /\.(?:jpe?g|png)(?:$|\?)/i.test(`${url.pathname}${url.search}`);
      return url.protocol === "https:" && allowedHost && supportedPath ? url.href : null;
    } catch {
      return null;
    }
  }

  function normalizedRichContent(value, maxLength = 6000) {
    const source = safeString(value, maxLength) || "";
    const images = [];
    const imagePattern = /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>/gi;
    for (const match of source.matchAll(imagePattern)) {
      const tag = match[0];
      const url = safeTestImageUrl(match[1] || match[2] || match[3]);
      if (!url || images.some((image) => image.url === url) || images.length >= 4) continue;
      const titleMatch = tag.match(/\btitle\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const altMatch = tag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      images.push({
        url,
        title: decodeHtmlEntities(
          titleMatch?.[1] || titleMatch?.[2] || altMatch?.[1] || altMatch?.[2],
          300,
        ),
      });
    }
    const withoutTags = source
      .replace(imagePattern, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]*>/g, " ");
    return { text: decodeHtmlEntities(withoutTags, maxLength), images };
  }

  function activityPercentageKnown(item) {
    return (typeof item?.percentage === "number" || typeof item?.percentage === "string") &&
      String(item.percentage).trim() !== "" && Number.isFinite(Number(item.percentage));
  }

  function lessonObjective(body) {
    if (!Array.isArray(body?.data)) return null;
    const item = body.data.find((entry) => entry?.contentType === "intro");
    if (!item || !validPositiveInteger(item.lp_item_id) || !validPositiveInteger(item.lp_id)) return null;
    return {
      lp_item_id: Number(item.lp_item_id),
      lp_id: Number(item.lp_id),
      percentage: Number.isFinite(Number(item.percentage)) ? Number(item.percentage) : 0,
      percentageKnown: activityPercentageKnown(item),
      title: safeString(item.title, 120),
    };
  }

  function safePdfUrl(value) {
    if (typeof value !== "string" || !value) return null;
    try {
      const url = new URL(value);
      const cloudFrontHost = /(?:^|\.)cloudfront\.net$/i.test(url.hostname);
      return url.protocol === "https:" && cloudFrontHost && /\.pdf$/i.test(url.pathname)
        ? url.href
        : null;
    } catch {
      return null;
    }
  }

  function lessonMaterial(body) {
    if (!Array.isArray(body?.data)) return null;
    const lesson = body.data.find((item) => item?.contentType === "lesson");
    if (!lesson) return null;
    return {
      title: safeString(lesson.title, 300),
      lessonNumber: Number.isFinite(Number(lesson.lessonNumber))
        ? Number(lesson.lessonNumber)
        : null,
      url:
        safePdfUrl(lesson.peg_BookUrl) ||
        safePdfUrl(lesson.mercatorum_BookUrl) ||
        safePdfUrl(lesson.utsr_BookUrl) ||
        safePdfUrl(lesson.bookUrl),
    };
  }

  function lessonPlayback(body) {
    if (!Array.isArray(body?.data)) {
      return { items: [], complete: false };
    }

    const lesson = body.data.find((item) => item?.contentType === "lesson");
    const expectedVideoCount = Number(lesson?.paragTotNumber);
    const items = body.data
      .filter((item) => item?.contentType === "intro" || item?.contentType === "video")
      .map((item) => ({
        contentType: item.contentType,
        lp_item_id: validPositiveInteger(item.lp_item_id)
          ? Number(item.lp_item_id)
          : null,
        lp_id: validPositiveInteger(item.lp_id)
          ? Number(item.lp_id)
          : null,
        previous_item_id: Number.isFinite(Number(item.previous_item_id))
          ? Number(item.previous_item_id)
          : null,
        next_item_id: Number.isFinite(Number(item.next_item_id))
          ? Number(item.next_item_id)
          : null,
        percentage: Number.isFinite(Number(item.percentage))
          ? Number(item.percentage)
          : 0,
        percentageKnown: activityPercentageKnown(item),
        paragNumber: Number.isFinite(Number(item.paragNumber))
          ? Number(item.paragNumber)
          : null,
        title: safeString(item.title, 300),
      }));
    const videoCount = items.filter((item) => item.contentType === "video").length;
    const hasIntro = items.some((item) => item.contentType === "intro");
    const expectedCountKnown = Number.isInteger(expectedVideoCount) && expectedVideoCount >= 0;

    return {
      items,
      complete:
        hasIntro &&
        (expectedCountKnown ? videoCount >= expectedVideoCount : videoCount > 0),
    };
  }

  function lessonProgress(body) {
    if (!Array.isArray(body?.data)) return { items: [], complete: false };
    const lesson = body.data.find((item) => item?.contentType === "lesson");
    const expectedVideoCount = Number(lesson?.paragTotNumber);
    const items = body.data
      .filter((item) => ["intro", "video", "test"].includes(item?.contentType))
      .map((item) => ({
        contentType: item.contentType,
        lp_item_id: validPositiveInteger(item.lp_item_id) ? Number(item.lp_item_id) : null,
        lp_id: validPositiveInteger(item.lp_id) ? Number(item.lp_id) : null,
        percentage: Number.isFinite(Number(item.percentage))
          ? Math.max(0, Math.min(100, Number(item.percentage)))
          : 0,
        paragNumber: Number.isFinite(Number(item.paragNumber))
          ? Number(item.paragNumber)
          : null,
        title: safeString(item.title, 300),
      }));
    const videoCount = items.filter((item) => item.contentType === "video").length;
    const expectedCountKnown = Number.isInteger(expectedVideoCount) && expectedVideoCount >= 0;
    return {
      items,
      complete: Boolean(lesson) && (expectedCountKnown ? videoCount >= expectedVideoCount : videoCount > 0),
    };
  }

  function normalizedLessonData(body, includeMaterial) {
    const playback = lessonPlayback(body);
    const progress = lessonProgress(body);
    return {
      dataAvailable: Array.isArray(body?.data) && body.data.length > 0,
      objective: lessonObjective(body),
      test: terminalTest(body),
      material: includeMaterial ? lessonMaterial(body) : null,
      playbackItems: playback.items,
      playbackDataComplete: playback.complete,
      progressItems: progress.items,
      progressDataComplete: progress.complete,
    };
  }

  function publishPageLessonSnapshot(body, route) {
    if (!observeProgress || !route || route.courseCode !== visit()) return;
    if (!Array.isArray(body?.data) || body.data.length > 200) return;
    const outlineEntry = courseOutlines.get(route.courseCode)?.find(
      entry => entry.lpId === route.lpId && entry.id === route.paragraphId,
    );
    if (!outlineEntry) return;
    const progress = lessonProgress(body);
    if (!progress.complete) return;
    window.postMessage({
      type: PAGE_LESSON_SNAPSHOT,
      ...route,
      displayOrder: outlineEntry.displayOrder,
      items: progress.items.map(({ title, ...item }) => item),
    }, window.location.origin || "*");
  }

  async function parseApiResponse(response) {
    let body = null;
    try {
      body = await response.json();
    } catch {
      // The caller receives a sanitized invalid-response error below.
    }
    if (!response.ok || Number(body?.code) !== 200) {
      throw new Error(`API_${response.status || "INVALID_RESPONSE"}`);
    }
    return body;
  }

  async function executeTurboApiRequest(message) {
    const requestGeneration = checkVisit();
    const courseCode = message.courseCode;
    if (!validCourseCode(courseCode) || courseCode !== visit()) throw new Error("INVALID_COURSE_CODE");

    if (message.action === "outline") {
      const cached = courseOutlines.get(courseCode);
      if (cached?.length) {
        return { entries: cached, source: "page-cache" };
      }
    }

    if (message.action === "invalidate-outline") {
      courseOutlines.delete(courseCode);
      return { invalidated: true };
    }

    if (!bearerToken || academicCredentialVisit !== requestGeneration) throw new Error("AUTH_UNAVAILABLE");

    let url;
    let options;
    if (message.action === "outline") {
      url = `${API_ORIGIN}/student/course/${encodeURIComponent(courseCode)}/video-lessons/0`;
      options = { method: "GET" };
    } else if (message.action === "lesson") {
      if (!validPositiveInteger(message.lessonNumber)) throw new Error("INVALID_LESSON_NUMBER");
      const lessonNumber = Number(message.lessonNumber);
      const lpId = validPositiveInteger(message.lpId)
        ? Number(message.lpId)
        : lessonNumber;
      const paragraphId = validPositiveInteger(message.paragraphId)
        ? Number(message.paragraphId)
        : lpId;
      url = `${API_ORIGIN}/student/course/${encodeURIComponent(courseCode)}/video-lesson/${lpId}/paragraphs/${paragraphId}`;
      options = { method: "GET" };
    } else if (message.action === "complete") {
      if (!validPositiveInteger(message.lpItemId) || !validPositiveInteger(message.lpId)) {
        throw new Error("INVALID_TEST_IDENTIFIERS");
      }
      url = `${API_ORIGIN}/student/video-lessons/completeTestIntro`;
      options = {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          course_code: courseCode,
          lp_item_id: Number(message.lpItemId),
          lp_id: Number(message.lpId),
        }),
      };
    } else if (message.action === "test-source") {
      if (!validPositiveInteger(message.testId) || !validPositiveInteger(message.lpId)) {
        throw new Error("INVALID_TEST_SOURCE_IDENTIFIERS");
      }
      url = `${API_ORIGIN}/student/course/${encodeURIComponent(courseCode)}/video-lessons/test/source`;
      options = {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          course_code: courseCode,
          testId: Number(message.testId),
          lp_id: Number(message.lpId),
          testImported: Number(message.testImported) === 1 ? 1 : 0,
        }),
      };
    } else {
      throw new Error("INVALID_ACTION");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    turboControllers.set(message.requestId, controller);
    try {
      const response = await originalFetch.call(window, url, {
        ...options,
        credentials: "include",
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          Authorization: bearerToken,
          ...(options.headers || {}),
        },
      });
      if (requestGeneration === generation && [401, 403].includes(response?.status)) retireAuthentication();
      const body = await parseApiResponse(response);
      if (requestGeneration !== checkVisit() || controller.signal.aborted) throw new Error("REQUEST_ABORTED");
      if (message.action === "outline") {
        const entries = rememberCourseOutline(courseCode, body);
        if (!entries?.length) throw new Error("COURSE_OUTLINE_INCOMPLETE");
        renewAuthorization();
        return { entries, source: "explicit-request" };
      }
      if (message.action === "lesson") {
        const lesson = normalizedLessonData(body, message.includeMaterial === true);
        renewAuthorization();
        return lesson;
      }
      if (message.action === "test-source") {
        const source = normalizedTestSource(body);
        renewAuthorization();
        return source;
      }
      return { completed: true };
    } finally {
      clearTimeout(timeout);
      if (turboControllers.get(message.requestId) === controller) turboControllers.delete(message.requestId);
    }
  }

  function publishTurboApiResult(requestId, result) {
    window.postMessage({ type: TURBO_API_RESPONSE, requestId, ...result }, "*");
  }

  function safeString(value, maxLength = 300) {
    return typeof value === "string" ? value.slice(0, maxLength) : null;
  }

  function safeNumber(value) {
    if (value === null || value === undefined || value === "") return null;
    return Number.isFinite(Number(value)) ? Number(value) : null;
  }

  function safeRejectMotivation(value) {
    const motivation = value && typeof value === "object"
      ? value.motivation
      : value;
    return safeString(motivation, 800);
  }

  function normalizeExam(exam) {
    if (!exam || typeof exam !== "object") return null;
    const examId = safeNumber(exam.exam_id);
    if (examId === null) return null;
    return {
      exam_id: examId,
      course_code: safeString(exam.course_code, 80),
      title_exam: safeString(exam.title_exam),
      title_module: safeString(exam.title_module),
      date_exam: safeString(exam.date_exam, 80),
      vote: safeNumber(exam.vote),
      status: safeNumber(exam.status),
      commission: safeString(exam.commission),
      reject_motivation: safeRejectMotivation(exam.reject_motivation),
      result: safeString(exam.result, 120),
    };
  }

  function publishBody(body, request) {
    const requestGeneration = checkVisit();
    if (request !== activeCommissionRequest || request.generation !== requestGeneration || request.expiresAt <= Date.now() ||
        !Array.isArray(body?.data) || body.data.length > 200) return;
    const exams = body.data.map(normalizeExam).filter(Boolean);
    renewAuthorization();
    window.postMessage({
      type: RESPONSE_MESSAGE,
      payload: { platformId: PLATFORM_ID, requestId: request.id, exams },
    }, window.location.origin || "*");
  }

  function requestCommissionExams(requestId, expiresAt) {
    checkVisit();
    if (typeof requestId !== "string" || !/^[a-f0-9-]{36}$/.test(requestId) ||
        !Number.isFinite(expiresAt) || expiresAt <= Date.now() || expiresAt - Date.now() > 45000 ||
        activeCommissionRequest) return;
    if (!commissionCredentialAvailable()) {
      window.postMessage({ type: RESPONSE_MESSAGE, payload: {
        platformId: PLATFORM_ID, requestId, error: "AUTH_UNAVAILABLE",
      } }, window.location.origin || "*");
      return;
    }
    const request = { id: requestId, expiresAt, generation };
    activeCommissionRequest = request;
    const controller = new AbortController();
    commissionController = controller;
    const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

    originalFetch.call(window, `${API_ORIGIN}${TARGET_PATH}`, {
      method: "GET",
      headers: { Accept: "application/json", Authorization: bearerToken },
      credentials: "include",
      signal: controller.signal,
    })
      .then(response => {
        if (request === activeCommissionRequest && [401, 403].includes(response?.status)) {
          retireAuthentication("commission-rejected", response.status);
        }
        return parseApiResponse(response);
      })
      .then(body => { if (!controller.signal.aborted) publishBody(body, request); })
      .catch(() => {
        if (request !== activeCommissionRequest || request.generation !== checkVisit()) return;
        window.postMessage({ type: RESPONSE_MESSAGE, payload: {
          platformId: PLATFORM_ID, requestId: request.id, error: "REQUEST_FAILED",
        } }, window.location.origin || "*");
      })
      .finally(() => {
        clearTimeout(timeout);
        if (activeCommissionRequest !== request) return;
        activeCommissionRequest = null;
        commissionController = null;
      });
  }

  function cancelCommissionRequest() {
    activeCommissionRequest = null;
    commissionController?.abort();
    commissionController = null;
  }

  function observationRoute(url) {
    if (!observeProgress) return null;
    const outline = courseOutlineCode(url);
    const lesson = detailedLessonRoute(url);
    if (outline === visit() || lesson?.courseCode === visit()) return { outline, lesson };
    return null;
  }

  function acceptObservation(body, route, capturedGeneration) {
    if (!route || capturedGeneration !== checkVisit()) return;
    if (route.outline) rememberCourseOutline(route.outline, body);
    else publishPageLessonSnapshot(body, route.lesson);
  }

  function observesLogout(value) {
    try {
      const url = new URL(value, window.location.href);
      return (url.origin === API_ORIGIN || url.origin === window.location.origin) &&
        /(?:^|\/)(?:logout|signout)(?:\/|$)/i.test(url.pathname);
    } catch { return false; }
  }

  const originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    window.fetch = function studyWingFetch(input, init) {
      const requestUrl = typeof input === "string" || input instanceof URL ? input : input?.url;
      const logout = observesLogout(requestUrl);
      if (logout) retireAuthentication("logout");
      const observedCredential = logout ? undefined : rememberAuthorization(init?.headers || input?.headers, requestUrl);
      const capturedGeneration = checkVisit();
      const capturedCredential = credentialGeneration;
      const route = observationRoute(requestUrl);
      const promise = originalFetch.call(this, input, init);
      rememberCommissionSubmission(observedCredential);
      if (isCurrentPlatformApiUrl(requestUrl)) {
        promise.then(async response => {
          const currentVisit = checkVisit();
          if (capturedCredential !== credentialGeneration) return;
          if (observeProviderRejection(observedCredential, response?.status, response?.url || requestUrl)) return;
          if (capturedGeneration !== currentVisit) return;
          const effectiveRoute = route && response?.ok ? observationRoute(response.url || requestUrl) : null;
          if (effectiveRoute) acceptObservation(await response.clone().json(), effectiveRoute, capturedGeneration);
        }).catch(() => {});
      }
      return promise;
    };
  }

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;
  const originalSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader;
  const requestUrls = new WeakMap();
  const requestCredentials = new WeakMap();
  XMLHttpRequest.prototype.open = function studyWingOpen(method, url, ...rest) {
    requestCredentials.delete(this);
    requestUrls.set(this, url);
    return originalOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.setRequestHeader = function studyWingSetRequestHeader(name, value) {
    if (String(name).toLowerCase() === "authorization" && !observesLogout(requestUrls.get(this)))
      requestCredentials.set(this, rememberAuthorization({ authorization: value }, requestUrls.get(this)));
    return originalSetRequestHeader.call(this, name, value);
  };
  XMLHttpRequest.prototype.send = function studyWingSend(...args) {
    const url = requestUrls.get(this);
    if (observesLogout(url)) retireAuthentication("logout");
    const capturedGeneration = checkVisit();
    const capturedCredential = credentialGeneration;
    const observedCredential = requestCredentials.get(this);
    const route = observationRoute(url);
    if (isCurrentPlatformApiUrl(url)) {
      this.addEventListener("loadend", () => {
        const currentVisit = checkVisit();
        if (capturedCredential !== credentialGeneration) return;
        if (observeProviderRejection(observedCredential, this.status, this.responseURL || url)) return;
        if (capturedGeneration !== currentVisit) return;
        if (!route || this.status < 200 || this.status >= 300) return;
        const effectiveRoute = observationRoute(this.responseURL || url);
        if (!effectiveRoute) return;
        try {
          const body = this.responseType === "json" ? this.response : JSON.parse(this.responseText);
          acceptObservation(body, effectiveRoute, capturedGeneration);
        } catch { /* A malformed response is unavailable for presentation. */ }
      }, { once: true });
    }
    const result = originalSend.apply(this, args);
    rememberCommissionSubmission(observedCredential);
    return result;
  };

  function safeFailure(error) {
    if (error?.name === "AbortError") return "REQUEST_ABORTED";
    return typeof error?.message === "string" && error.message.length <= 80 && /^(?:API_\d{3}|API_INVALID_RESPONSE|INVALID_[A-Z_]+|AUTH_UNAVAILABLE|COURSE_OUTLINE_INCOMPLETE|REQUEST_ABORTED)$/.test(error?.message)
      ? error.message : "REQUEST_FAILED";
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data) return;
    if (event.data.type === "STUDYWING_PROGRESS_OBSERVATION_POLICY") {
      observeProgress = event.data.enabled === true;
      if (!observeProgress) courseOutlines.clear();
      return;
    }
    if (event.data.type === COMMISSION_AUTH_QUERY && Number.isSafeInteger(event.data.probe)) {
      checkVisit();
      // Report readiness only. A successful provider observation and the
      // existing commission lease still govern the real request.
      window.postMessage({
        type: COMMISSION_AUTH_STATUS, probe: event.data.probe,
        available: commissionCredentialAvailable(),
        reason: commissionAuthReason, status: commissionAuthStatus,
      }, window.location.origin || "*");
      return;
    }
    if (event.data.type === REQUEST_MESSAGE) {
      requestCommissionExams(event.data.requestId, event.data.expiresAt);
      return;
    }
    if (event.data.type === CANCEL_MESSAGE) {
      cancelCommissionRequest();
      return;
    }
    if (event.data.type === CLEAR_MESSAGE) {
      cancelCommissionRequest();
      return;
    }
    if (event.data.type === TURBO_API_CANCEL) {
      for (const controller of turboControllers.values()) controller.abort();
      turboControllers.clear();
      return;
    }
    if (event.data.type !== TURBO_API_REQUEST || typeof event.data.requestId !== "string" ||
        event.data.requestId.length > 100 || turboControllers.has(event.data.requestId) || turboControllers.size >= 16) return;
    executeTurboApiRequest(event.data)
      .then((data) => publishTurboApiResult(event.data.requestId, { ok: true, data }))
      .catch((error) => publishTurboApiResult(event.data.requestId, {
        ok: false,
        error: safeFailure(error),
      }));
  });
})();
