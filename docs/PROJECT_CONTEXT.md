# PlumePilot — Maintenance context

## REG-03 closure (2026-12-30)

- Baseline: v2.37.1 (`bb7b4352b06c65288435294c5c4a7600dc55ff4c`).
- Fix branch: `fix/pp-reg-03-floating-stale-context-v2`.
- Accepted implementation: `f18aaec407ab59af5d763a028b870ea76b7db73d`.
- Owner manual acceptance reported PASS on Windows, real LMS, unpacked update, including transition between corrected fixtures. REG-03 is closed for that scope; not integrated or released.
- Root cause: optimistic UI state could outlive rejected or unanswered runtime messaging after a stale-document or extension-context transition. A resident old menu can become orphaned while its DOM remains; the exact Windows handler/transport subcase was not independently traced.
- Remediation: retain existing proof and authorization checks, avoid false busy states, reuse localized refresh guidance, locally guard invalidated contexts and provide native disclosure/dismissal controls when handlers no longer run. No automatic reload, retry, new permissions or page-world bridge.
- Older releases cannot acquire the recovery markup retroactively. A manual course-page refresh loads the corrected script; the main popup retains refresh guidance. In later upgrades the native fallback depends on corrected markup surviving and being accessible.
- Existing local qualifications: focused regression 75/75, full Node 218/218, Chrome/Edge/Firefox/AMO source package validation PASS. Local Chromium fixture blocked by missing executable target; Windows owner acceptance is distinct. Signed store update remains unverified.
- Acceptance ZIP SHA-256: `89c69ce16b87252572974277d6a0265ae8d5086b2a511b37af96b79093c64ae1`.

See the [regression report](regressions/PP-REG-03-FIX.2.md) for precise evidence and limitations and the [roadmap](ROADMAP.md) for remaining release gates. REG-01, REG-02 and REG-04 remain untouched. No PP-BG-01 or environment changes are part of this closure.
