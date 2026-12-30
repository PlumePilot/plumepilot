# PP-REG-03-FIX — Floating-menu stale-context recovery

**Historical status: owner acceptance FAILED (2026-12-30); not integrated.** See [PP-REG-03-FIX.2](PP-REG-03-FIX.2.md) for the failure, investigation and subsequently accepted FIX.2 candidate. Base: tag `v2.37.1`, commit `bb7b4352b06c65288435294c5c4a7600dc55ff4c`; local branch `fix/pp-reg-03-floating-stale-context`. No version bump, tag, remote write, PR, Actions run or integration.

## Previous owner-reported acceptance (2026-12-30)

Windows, real LMS, **unpacked** update v2.36.0 → v2.37.1; not a signed/store-delivered update. The owner reported preserved preferences, Gaming rewards and commission history; an export rejection with the LMS document left open; correct refresh feedback in the main popup; a disabled floating export button without feedback or an actual export; and normal operation after refreshing the LMS document. The owner reported these observations; no raw browser trace was supplied. This confirms a floating-menu UX/state recovery problem, not an authorization bypass. FIX.1 later failed owner acceptance; FIX.2 subsequently passed according to the owner (see linked report).

## Root cause and changes

- In the v2.37.1 floating menu, `startMaterialsExport` optimistically sets the button disabled and awaits `runtimeMessage`. The latter invokes `chrome.runtime.sendMessage` inside a Promise executor with no exception handling. On a synchronously invalidated extension context, the promise rejects, the handler exits before rendering idle or displaying an error, and the optimistic disabled state remains. A synthetic VM reproduction against the exact tagged original proved that the promise rejects, the button stays disabled and the error status is not shown. It does not establish which browser transport failure happened on the owner's machine.
- A normal dispatcher rejection without an operation likewise used a generic fallback instead of the popup's existing localized reload guidance. Quiz start did not call `renderOperation` on this branch, and quiz cancellation ignored rejection entirely. Materials cancellation only handled ordinary responses.
- `floating-menu.js`: normalize synchronous runtime exceptions, callback `lastError` and invalidated callback access to a non-accepted transport result; retain the existing token attachment. Both collection start actions and both cancellation actions now use the same local response handler. Non-accepted requests without an operation redraw the controls and show the existing exact IT/EN reload message via `t`; an authoritative operation in the response is rendered as before. If a previously displayed operation may still exist after an ordinary rejection, the menu reads its status once. If transport is unavailable, the stale local view is discarded without relying on a second message, releasing only local UI state. No retry, page reload, background release, storage write, token fabrication or permission change. Accepted starts still animate and accepted cancellations continue to await the existing status signal.
- `tests/floating-export-recovery.mjs`: focused executable tests of the shipped functions and existing translator/rendering in a synthetic VM (no LMS data). Both languages, both collection entry points, normal denial, absent response, synchronous invalidation, callback errors, conflicts, accepted starts/cancellations, lost cancellation response and authoritative status reconciliation. Verify the outgoing proof, single action submission, error feedback, button and busy state, and animation behavior.
- `scripts/check-menu-ux-browser.mjs`: new optional `--floating-export-recovery-only` mode exercising the real floating-menu DOM against controlled mock runtime outcomes.
- This report is the only documentation change. No changes to the dispatcher, proof/authorization rules, main popup, language catalogues, playback, REG-01/02/04 or user storage schema.

The shared message is exactly:
- IT: “Impossibile avviare l’operazione. Ricarica la pagina del corso e riprova.”
- EN: “Could not start the operation. Reload the course page and try again.”

## Local validation

Linux, Node 24.24.0, JSZip 3.10.1. No GitHub Actions.
- Setup PASS.
- JavaScript/JSON syntax PASS (107 JavaScript files, 10 JSON files).
- Focused tests PASS 56/56.
- Complete Node regression command PASS 199/199 (includes the focused tests and runtime dispatcher tests).
- Chrome, Firefox, Edge and AMO source archive build/validation PASS, including SHA-256 checksums. Chrome candidate delivered for owner testing; manifests intentionally retain 2.37.1.
- Browser fixture BLOCKED before page launch: `/usr/bin/chromium` exists but its target `/usr/lib/chromium/chromium` does not. No claim of Chromium DOM fixture success or installed browser acceptance; Firefox and Edge runtime UI not tested. No browser downloads or alternative network provisioning performed.
- At this historical checkpoint the fixed candidate was awaiting acceptance; FIX.1 later failed. FIX.2 acceptance is recorded separately. No signed-store update tested.

## Owner acceptance (Chrome, Windows)

Use a dedicated unpacked installation (same extension ID throughout this test). Do not alter the store extension. Keep a separate LMS test profile if available.

**Important:** a code fix resides in the floating-menu script that is loaded into the document. An update from an unmodified v2.37.1 document cannot retrofit that already-running script. To exercise the fixed handler across context invalidation, first make sure the **fixed candidate is the one loaded in the LMS document**.

1. Extract the Chrome candidate into a dedicated directory and load it unpacked in `chrome://extensions`. Refresh the LMS course page once so the fixed floating menu is loaded. Choose Italian.
2. Before invalidation, start the quiz collection and materials collection separately. Confirm each follows the normal flow, including cancellation where applicable. Verify exports complete correctly; return to idle.
3. Keep the LMS tab/document open, with the floating menu visible. In a separate tab, use the extension's developer-mode **Reload** control (reload the same unpacked installation, not the LMS page). Return to the still-open LMS document and try the materials export button. Expect the existing refresh guidance, no new collection/builder, and no indefinitely disabled button or false busy banner.
4. Repeat with the quiz collection entry point. Repeat with English selected **before** the extension reload. If a real collection is already active when a context is invalidated, verify that an attempted cancellation does not leave a fake busy view or start another collection; the background remains authoritative and cannot be cancelled by an invalidated caller.
5. Manually refresh the LMS page. Both exports should work normally and the error should no longer remain. Check that preferences, Gaming rewards and commission history are unchanged and that playback behavior is unaffected.
6. Record whether the old floating menu remains interactable after extension reload; if the browser removes it or disconnects it entirely, report that limitation rather than counting a success. Record actual Chrome version, language, result and whether the test is unpacked reload or unpacked update; neither is a signed store update.

Do not merge or publish. Await explicit owner approval after the fixed-candidate test.
