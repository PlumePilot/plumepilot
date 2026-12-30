# PP-REG-03-FIX.2 — Stale floating UI investigation and accepted remediation

**Status: REG-03 CLOSED — owner-reported manual acceptance PASS (2026-12-30); integration and release pending.** Previous FIX.1 owner acceptance **FAILED**. Base tag `v2.37.1` (`bb7b4352b06c65288435294c5c4a7600dc55ff4c`), previous local checkpoint `0bcaa475e15ef80e9bfc02c3c2e450e4ef70e63e`, local branch `fix/pp-reg-03-floating-stale-context-v2`. No integration, version bump, PR or tag in this closure. FIX.2 was prepared and validated locally without Actions; closure authorizes only a CI-free publication of this fix branch.

## Historical failed owner acceptance (2026-12-30)

Windows, real LMS, unpacked extension update leaving the course document open. The owner reported that the main popup displayed the refresh-page message; the floating menu did not; handout export became disabled without a collection; the current floating notification could not be dismissed; a manual LMS refresh restored functionality. This is not a signed store update. No raw runtime error trace, selected DevTools execution context or evidence identifying the resident floating script was supplied.

The FIX.1 qualification was superseded by this failure, not silently counted as a pass.

## PP-REG-03-CLOSE — Owner acceptance (2026-12-30)

**PASS (owner-reported):** the owner completed manual acceptance on Windows and reported that all tests passed, including the transition between the corrected fixtures. The acceptance concerns the corrected candidate at `f18aaec407ab59af5d763a028b870ea76b7db73d` and the real LMS/unpacked update scenario, not a signed store delivery. The earlier failed FIX.1 acceptance remains historical evidence.

The owner is the source of the final verdict. No new raw browser traces, Chrome version, individual case results, marker values or separate automatic-versus-native-fallback observations were supplied with the closure report. No claim is made that the previously blocked synthetic Chromium fixture ran in Cloud or that unpatched resident DOM was retroactively repaired. The existing coverage boundaries below remain in force. No acceptance rerun is requested or performed.

**Remaining release gates:** explicit integration authorization, authorized integration/release validation and target-browser packaging checks, version/release decisions and store publication approval. Signed store-update behavior remains unverified; any such qualification must be recorded separately from unpacked acceptance. See [roadmap](../ROADMAP.md).

## Package verification and root cause

- The retained previous Chrome ZIP SHA-256 is `7311f8cf785550228b58bd2cd2906dcb6aa5fd5f8635de44edaf675c371e5d40`, matching the original delivery. Its extracted `floating-menu.js` SHA-256 is `4af12fc192819504dbda871e84a2926404d77d8163adf46e9ad69648ea23d835`, byte-for-byte identical to the file at `0bcaa47`. Thus the delivered ZIP **does** contain FIX.1. This cannot identify the script already resident in the owner's tab when the extension was updated.
- Reproduced a remaining FIX.1 defect using the exact prior `runtimeMessage`, `requestExport` and `startMaterialsExport` functions in a VM. A transport that accepts the invocation but never calls the callback leaves the Promise pending, the optimistic handout button disabled, and only the initial non-error feedback. Catching synchronous throws or reading callback `lastError` cannot help if the callback never executes.
- The previous notification dismissal handler only set `lastNotification = null`, cleared the expanded flag, and called `renderLastNotification`. It made **no** runtime, storage or dispatcher call. Executing the actual old handler and renderer in a VM hides the notification. Its observed failure therefore cannot be explained by an ordinary stale-document dispatcher denial, or solely by a failed export transport. It is consistent with the older UI being orphaned, its JavaScript handler not executing/completing, or the click not reaching it. The exact browser-side subcase and the resident script revision on Windows remain unverified; the report does not assert that every DOM handler is necessarily removed on Chrome unload.
- The original FIX.1's 56 VM tests injected dispatcher responses, synchronous errors and callback errors into a fake runtime; the optional Chromium fixture also mocked the runtime and did not launch in the Cloud environment. Neither exercised an installed-extension reload or a fully inert DOM. No prior genuine invalidation pass was established.

### Lifecycle and security boundary

A live content script with stale document proof can call the dispatcher and receive `accepted: false`; its local UI can redraw. On extension unload or update, a different failure occurs: the previously injected context can lose extension bindings (and pending requests/callbacks need not survive), whilst its DOM can remain in the document. Chromium's renderer source documents invalidation and rejected API access; its API request implementation removes pending requests of invalidated contexts. Public references (mechanism, not a trace from the owner's specific Chrome build):

- [Chrome content scripts: isolated worlds and declarative document injection](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)
- [Chromium API context validation](https://chromium.googlesource.com/chromium/src/+/c092e144b56732092d6963711959f21069eab6a9/extensions/renderer/bindings/api_binding_util.cc)
- [Chromium renderer extension unload](https://chromium.googlesource.com/chromium/src/+/HEAD/extensions/renderer/dispatcher.cc)
- [Chromium invalidation of pending API requests](https://chromium.googlesource.com/experimental/chromium/src/+/lkgr/extensions/renderer/bindings/api_request_handler.cc)
- [Chrome scripting API requirements](https://developer.chrome.com/docs/extensions/reference/api/scripting)

PlumePilot's manifest statically injects the floating menu in the isolated world at document idle. Its existing `removeStaleHosts` only runs when a fresh floating script actually starts. The old shadow root is closed. The manifest does not grant scripting/activeTab; the new background is not a mechanism to inject new code into an arbitrary existing LMS document under the current permissions. No such permission, injection, new background message, page-world bridge, polling, automatic refresh or retry is added. Do **not** relax document proofs.

## Remediation

1. **Live dispatcher denial:** preserve FIX.1 feedback and authenticated status reconciliation. Neither a rejected request nor an unanswered request projects a new busy state: starts/cancellation wait for the real operation signal; a private in-flight flag prevents duplicate submissions in the same live script. No optimistic grey handout button or "starting" status; no automatic retry. An ordinary communication error is not automatically classified as a permanently invalidated context.
2. **Old script still executable, API context invalid:** check the local runtime ID safely at UI interaction or export request, and distinguish explicit context invalidation exceptions/callback errors. Scope capture guard to the existing closed shadow tree. On confirmed loss, discard only the locally displayed operation, block the stale controls and show the existing exact IT/EN reload message in the native disclosure. No background release or storage write. The recovery state is terminal for that menu instance, with no attempt to reestablish its connection. The context check is event-driven, not a heartbeat.
3. **Old JS handlers not running:** the already-rendered recovery disclosure `Menu non risponde?` / `Menu not responding?` is native HTML `details/summary` with prelocalized content; it is available near the top of an open panel. When the user opens it, CSS hides the entire tab/control body and operation banner. No JS or extension API is needed to show the message or hide misleading stale controls. The notification X is now a native summary of its own details; closing it hides the notification via CSS even without the old click handler. When JS lives, the subsequent toggle updates the same local notification state, and new notifications render normally. This is a manual fallback, not automatic detection if JS is dead.
4. A non-authoritative host DOM marker `data-plumepilot-recovery="2"` identifies FIX.2 markup already mounted before invalidation; `data-plumepilot-recovery-state="invalidated"` records that the local recovery handler ran. Neither is used as authorization or trusted page evidence.

### Coverage boundary

| Scenario | Expected handling |
| --- | --- |
| Upgrade from v2.37.1 / FIX.1 or another unpatched release with already-open old document | The new code cannot retrofit the old closed shadow UI or its lost handlers. Old menu may remain inert/disabled. Popup existing refresh guidance; manual document refresh required to load FIX.2. Not fixed retroactively. |
| Future upgrade/reload from a document already running FIX.2, old JS still executable | Local invalidation check opens the guidance, stops stale action dispatch, hides controls; if communication merely fails with live context, existing footer feedback applies. Pending unanswered start remains visually idle, not falsely busy. |
| Future upgrade/reload from a document already containing FIX.2, old handlers no longer executable and panel open | Native X and the native recovery disclosure remain available if the DOM is left intact; manual recovery hides stale functionality and reveals guidance. No automatic detection in this case. |
| Same, but menu was closed or DOM removed by the browser | If no event handler or visible panel remains, use the popup refresh guidance; no promise of automatic recovery. |
| Runtime still appears live but never returns a callback | No false busy display or repeat request; manual recovery disclosure and manual refresh are available. No timeout-based claim about whether an operation actually started. |

The browser may still remove DOM or prevent interactions entirely. Source and VM tests alone cannot establish browser-level outcomes. The subsequent owner-reported Windows unpacked acceptance supplies the manual verdict, but does not expand these coverage boundaries or establish signed store behavior.

## Modified files

- `floating-menu.js`: local guarded recovery, no optimistic export busy display, native disclosure and native notice dismissal, diagnostic DOM markers.
- `language-ui.js` and generated `page-language.js`: only the new IT/EN disclosure label; exact existing refresh text reused.
- `tests/floating-export-recovery.mjs`: focused VM tests including dropped callback, duplicate prevention, preflight loss, terminal recovery, live denial and cancellation; static checks of native markup and CSS, local dismissal state. VM does not emulate actual Chrome unload.
- `scripts/check-menu-ux-browser.mjs`: synthetic fixture checks mocked ordinary denial/lastError, mocked invalidation, normal export and native dismissal; a separate clean document receives only the rendered shadow HTML/CSS and no extension handlers to test native details. Not an installed extension reload test.
- `docs/regressions/PP-REG-03-FIX.md`: historical acceptance status note.
- This report.

Manifest, dispatcher, bridge, playback/content scripts, popup, permissions, source/document-proof checks, export format builders, preferences and storage schema are unchanged (generated page-language adds only a text mapping). No REG-01/02/04 work.

## Local validation

Node.js 24.24.0, JSZip 3.10.1.
- Setup PASS.
- Development syntax checks PASS (107 JavaScript files, 10 JSON files).
- Focused tests PASS 75/75 (includes 56 prior cases adapted to distinct recovery modes).
- Full Node regression suite PASS 218/218, including runtime dispatcher tests.
- Chrome, Edge, Firefox and AMO source build/validation and SHA-256 verification: PASS.
- Browser fixture BLOCKED before launching Chromium: `/usr/bin/chromium` exists but `/usr/lib/chromium/chromium` is absent. New native DOM test has been written and syntax-checked, **not executed**. No local actual Chrome/Edge/Firefox installed-runtime or real LMS result for FIX.2; the separate Windows owner acceptance above is not a local test execution.
- Chrome acceptance ZIP (version stays 2.37.1): SHA-256 `89c69ce16b87252572974277d6a0265ae8d5086b2a511b37af96b79093c64ae1`.

## Historical owner acceptance protocol (actual Chrome, Windows, unpacked)

Use a dedicated unpacked install and the **same extension ID/directory** during reload. Keep the store extension disabled in that test profile. Do not clear storage. Repeat in Italian and English after selecting the desired language while the candidate is live.

1. For an explicit old-to-new upgrade control, leave an unmodified old menu open, replace the unpacked installation with FIX.2 and reload the extension (not the LMS). Record the old menu behavior and popup guidance. This is a documented limitation, not a test expected to fix old DOM. Then manually reload the LMS page.
2. Verify candidate **before** invalidation: open the floating menu and find the visible `Menu non risponde?` disclosure. It must open and show the refresh message/hide controls, then close and restore them. On the LMS document, in DevTools top-frame Console, the following read-only check distinguishes resident markup from the candidate ZIP on disk:

   ```js
   (() => {
     const host = document.getElementById("studywing-floating-menu-host");
     return {
       recovery: host?.dataset.plumepilotRecovery ?? null,
       recoveryState: host?.dataset.plumepilotRecoveryState ?? null,
       documentStart: performance.timeOrigin
     };
   })()
   ```

   Expect recovery `"2"`, state null. Record only those synthetic UI fields; do not capture LMS content, headers, tokens or account identifiers. The time origin should remain identical across the extension reload below. Do not count a test of older markup as a FIX.2 test.
3. Before reload, verify materials and quiz collection normally start, can cancel where applicable, and allow exports to complete; produce a legitimate latest notification. Leave the course document and panel open with an idle export action and a notification. In another tab reload the **extension only** via developer-mode reload. Return to the original document. Record Chrome version and whether panel/marker still exists; if Chrome itself removed it, mark that scenario not applicable, not passed.
4. Before touching export, click the old notification X. If the DOM survives it should collapse natively. Then test materials export and, in a separate repetition starting from a fresh FIX.2 document, quiz collection. For a live invalidated script, expect the existing localized guidance automatically and hidden controls/banner, without an export. If the old handler cannot run, manually open `Menu non risponde?`: native guidance should show and hide controls even though normal JS is unavailable. The idle export button must not have entered a false busy state. A dead native disclosure or false busy display on FIX.2 markup is a failure.
5. Rerun the read-only marker check. State `"invalidated"` indicates the local recovery handler ran; null with a working native disclosure indicates only the manual fallback was observed (does not prove every handler was removed). If desired, DevTools' execution-context selector may expose the old PlumePilot isolated context. Without sending any message, check `Boolean(globalThis.chrome?.runtime?.id)` there, catching exceptions. Record only present/absent/exception/not selectable; a present ID alone does not prove messaging works. Never share credentials or full console/network logs.
6. Manually refresh the LMS page and expect normal operation, no stale message, preserved preferences, Gaming rewards, commission history and unchanged playback. Repeat a cancellation case if an active collection remains after invalidation; no automatic cancellation or retry by the stale UI is permitted. If the menu had been closed and is no longer openable, the popup still supplies refresh guidance; record that documented limitation.

Keep separate verdicts for ordinary export, old-to-new limitation, FIX.2 → unpacked reload with automatic guard, FIX.2 → unpacked reload with manual native fallback, and post-refresh recovery. This is not a signed store delivery test. This protocol is retained for traceability; owner acceptance is now reported PASS and is not being reopened. Stop before integration and await explicit owner authorization.
