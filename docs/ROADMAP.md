# PlumePilot — Maintenance roadmap

## REG-03 track (2026-12-30)

| Milestone | Status |
| --- | --- |
| REG-03 / FIX.1 | Historical failure; superseded by FIX.2 |
| FIX.2 local regression and package validation | PASS (75/75 focused, 218/218 full Node; four package validations); Cloud Chromium fixture blocked |
| FIX.2 owner acceptance | PASS, Windows real LMS, unpacked update, including corrected-fixture transition (owner-reported) |
| REG-03 closure | CLOSED for accepted scope; publish only the isolated fix branch, provided no Actions trigger |
| Integration into main / release branch | Pending separate explicit authorization |
| Release validation and final browser/store packaging | Pending authorized release workflow; no version bump or tag in closure |
| Signed store-update qualification | Not established by unpacked acceptance; record separately |
| Store submission/publication | Pending owner approval |

Older resident unpatched UI is a documented limitation, not a failed FIX.2 acceptance: manual document refresh is required to load the new recovery markup. Future recovery depends on the corrected menu already being mounted and available.

No completed acceptance tests are reopened. REG-01/02/04 are unchanged; PP-BG-01 and Codex environment work are outside this closure.

See [project context](PROJECT_CONTEXT.md) and [full regression evidence](regressions/PP-REG-03-FIX.2.md).
