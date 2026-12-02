# Verification record

Date: **2026-12-02**. **Implemented — local verification and source release PASS.** The published application commit has a matching successful CI run. All fixtures are fictional, and tests use isolated local databases.

| Check | Actual result |
| --- | --- |
| Backend Ruff lint/format | Passed; 14 Python files checked |
| pytest | 83 tests passed in 3.49 seconds |
| Backend statement coverage | 418/437 statements, 95.65% |
| Backend branch coverage | 96/102 branches, 94.12% |
| Combined backend coverage | 95.36% |
| Python consistency and pinned dependency audit | `pip check` passed; all 52 pins audited with zero known vulnerabilities |
| Source/wheel builds | Passed with `python -m build --no-isolation` |
| Clean installed-wheel verification | Passed: actual HTTP CRUD, statistics, reversal and restart persistence |
| Frontend install/lint/typecheck | Passed; `npm ci` installed 207 packages and audited 208 |
| Vitest | 22 tests passed in three files |
| Frontend statement coverage | 200/208 statements, 96.15% |
| Frontend branch coverage | 148/162 branches, 91.35% |
| Frontend function and line coverage | 83/86 functions, 96.51%; 124/124 lines, 100% |
| Production build and npm audit | Passed; zero known vulnerabilities |
| Actual full-stack browser tests | Eight passed in 10.8 seconds |
| Three-width keyboard/axe/overflow checks | Passed at 375, 768 and 1440px; zero axe violations, document overflow or page errors |
| Actual screenshots and visual review | All three captured and visually reviewed; passed |

The [README](../README.md#verify) provides reproducible commands. Backend checks used Python 3.12.14. Coverage measures the `tennis` package, including the CLI's 19 statements and six branches not executed by unit tests. The app/database/models/service modules reached 100% within the measured scope. Separate installed-wheel subprocess checks are additional evidence and do not change unit coverage. Frontend V8 scope is defined in `frontend/vite.config.ts`; only the entry point, test setup and environment declarations are excluded. Component/API tests use controlled responses; the separate browser suite exercises the real backend.

Backend tests cover participant/winner validation, date/surface boundaries, empty histories, exact fixture counts, reverse comparison invariance, chronological accumulation, consistent filtering, persistence, constraints and transaction rollback. Path/ownership and HTTP boundary negatives are also tested. Raw results are in `backend/coverage.json` and `backend/audit.json`.

Fresh installed-wheel verification imported `tennis` from a separate environment's `site-packages` outside the source tree, ran `pip check`, and exercised actual HTTP player/match operations, filtered statistics and reversed head-to-head results. It restarted the process with the same SQLite file, verified persisted records/statistics, updated and deleted a match, and cleaned its owned server/temporary resources. Source and wheel artifacts are `backend/dist/project100_tennis-1.0.0.tar.gz` and `backend/dist/project100_tennis-1.0.0-py3-none-any.whl`.

A separate source review examined models, schema, routes and service behavior: shared date/surface selection, grouped participant predicates, chronological form, symmetric head-to-head histories and null empty denominators. A connection-setup cleanup path was addressed before final backend checks. This review is not a security certification.

## Browser execution

Playwright starts `scripts/serve_e2e.py`, which owns a disposable SQLite database and serves the production frontend through the actual FastAPI backend at loopback port 8033. Core successful workflows use real HTTP/database operations. The suite checks match creation, reload, update and confirmed deletion; reversed head-to-head selections; shared half-open date/surface filters; chart/table/API agreement; searchable empty-history selection; and retry after an intentionally aborted request. Three viewport checks target 375, 768 and 1440px, keyboard behavior, axe and actual screenshots.

The final eight-test run passed after correcting two low-contrast labels. It verified invalid same-player form rejection; match creation, reload, edit, cancelled and confirmed deletion; reversed comparison counts with identical history; `[2026-10-20, 2026-11-19)` boundaries; exact surface/form table and API agreement; an interactive form point; Alex River's empty history; and recovery from an intentionally aborted statistics request. Keyboard checks verified the skip link, initial dialog focus and Escape dismissal.

Test-created matches were removed, and each screenshot check asserted the exact eight seeded match IDs. The captures therefore show the pristine five-player/eight-match dataset; Maya's selected history table contains five matches. All three images were visually inspected: labels/counts are clear and the mobile table scrolls within its own region. Server shutdown left no owned browser temporary directories.

| Actual capture | Dimensions |
| --- | --- |
| [Mobile](screenshots/tennis-375.png) | 375 × 3830 |
| [Tablet](screenshots/tennis-768.png) | 768 × 3249 |
| [Desktop](screenshots/tennis-1440.png) | 1440 × 2506 |

## Evidence boundaries

Coverage reports executed code, not correctness. Dependency audits concern known advisories available when run. Automated accessibility checks cover configured cases and do not establish complete conformance. There is no public backend deployment or security certification.

| Release evidence | State |
| --- | --- |
| Public repository and ownership | [davidkairu1999/033-tennis-match-analytics-platform](https://github.com/davidkairu1999/033-tennis-match-analytics-platform), verified public owner and `main` |
| Verified application commit | [`78a382f29180c15f71240ea67686883af2e811ec`](https://github.com/davidkairu1999/033-tennis-match-analytics-platform/commit/78a382f29180c15f71240ea67686883af2e811ec); all 52 remote file blobs matched local source/screenshots, with a clean synchronized tree |
| Matching successful CI | [Full-stack verification — run 46950916792](https://github.com/davidkairu1999/033-tennis-match-analytics-platform/actions/runs/46950916792) |
| Portfolio/index integration | At this application-release checkpoint: pending; tracked separately in the consolidated batch report |

The matching CI logs confirm 83 pytest tests, 22 Vitest tests and eight Playwright tests (11.3 seconds in CI), both clean dependency audits, package builds and installed-wheel verification. The browser duration of 10.8 seconds above is the separate local run. See [release evidence](release.md) for the distinction between the verified application revision and this subsequent documentation checkpoint.

CI used Python 3.12.16; local checks used 3.12.14. The pinned HTTPX TestClient stack emits a Starlette deprecation warning recommending httpx2; tests pass, and migration remains a maintenance limitation rather than a completed change.

Personal review, walkthrough and the independent Elo exercise remain pending.
