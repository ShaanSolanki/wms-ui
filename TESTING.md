# Testing

Two suites:

| Suite | Where | What it proves |
|---|---|---|
| **Playwright E2E** (graded) | this repo, `e2e/` | Real UI + real API + real database: workflows, roles, failures, 5-second sync, mobile. |
| **pytest** (API) | `wms-api/tests/` | Role matrix on every endpoint, load/unload rules, race → 409, stale unload, idempotency, user-admin guards, seed idempotency, history replay. |

## Playwright

### Command

```bash
npm test          # = playwright test (non-interactive, exits non-zero on failure)
```

The UI and API must already be running. The evaluator starts them, so `webServer` is disabled.
For local convenience only, `PW_START_SERVERS=1 npm test` starts both.

### Environment

| Variable | Default | Used for |
|---|---|---|
| `UI_BASE_URL` / `BASE_URL` | `http://127.0.0.1:5173` | Pages under test |
| `API_BASE_URL` | `http://127.0.0.1:8000` | Arranging data, API-level assertions (403s), cleanup |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_USERNAME` | `demo_admin`, `demo_auditor`, `demo_technician` | Sign-in |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_PASSWORD` | **required** | Sign-in. The same values must have been given to `seed_demo`. |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | `test-results/results.json` | Full JSON report (all tests, not failures only) |

Reporters: `list` (console), `json` (full), `html` with `open: 'never'` (never blocks).

### Approach

- **Auth:** a `setup` project signs in each role **through the login form** and saves the session
  (`playwright/.auth/<role>.json`, git-ignored). The other tests reuse it. No credentials in code.
- **Data isolation:** each test asks the API for free locations at run time, uses unique pallet
  numbers (`E2E-<time>-<n>`), and unloads everything it loaded in a fixture teardown, even when the
  test fails. The suite does not depend on seed contents beyond "some locations are free", and it
  leaves the warehouse as it found it.
- **Serial (`workers: 1`):** all tests share one warehouse, so running them one at a time keeps them
  independent and repeatable. The suite takes about 1–1.5 minutes.
- **Assertions go both ways:** what the user sees (cell state text, accessible names, toasts, details
  panel) **and** what the API now says (pallet stored/unloaded, 403 for the wrong role).
- **No retries** (`retries: 0`), so flakiness would show up instead of being hidden.

### Scenarios (18 tests, 2 projects: Desktop Chrome + Pixel 7)

| File | Test | Why it matters |
|---|---|---|
| `auth.setup.ts` | Sign in as admin / auditor / technician (3) | Login form works for every role; role badge correct |
| `stock.spec.ts` | Technician loads a pallet into a free location | Core workflow; cell turns "Occupied" with the pallet number; details panel shows entered values; API confirms |
| | Technician unloads a pallet | Confirm dialog names the pallet; cell turns "Free"; pallet leaves stock but its record stays as `unloaded` |
| | Location filled by someone else while the dialog is open | Real concurrency path: 409 shown to the user, the map refreshes, nothing of ours is stored |
| | Form validation | Required, format, range and integer errors shown; **zero** load requests sent |
| | A1 transfer point | Distinct cell, no Unload, not offered as destination; API also returns 400 |
| `roles.spec.ts` | Auditor is read-only | No Load/Unload controls **and** direct API POSTs return 403; data unchanged |
| | Auditor can open the dashboard but not Users | Role-based navigation and friendly 403 page |
| | Technician cannot reach Users/Dashboard | Hidden in nav, 403 page in UI, 403 from three API endpoints |
| `users.spec.ts` | Admin creates user → resets password → removes access | New user signs in only with the new password; after removal their open session ends and sign-in fails |
| | Admin cannot remove their own access | Self-lockout guard visible in the UI |
| `sync.spec.ts` | Load in one session appears in another within 5 s | The brief's explicit requirement: two separate browser contexts, no reload, timed |
| `dashboard.spec.ts` | Dashboard counts match the map; chart has 7 days | Stats equal the API map; each day sums to 24; last day = live state; search finds the new pallet |
| | Shuttle page matches the API | Identifier, status, battery from the database |
| | Signed-out users are sent to login | Route guard |
| `mobile.spec.ts` | Map usable on a phone (Pixel 7) | 25 cells, no horizontal scroll, cells ≥ 44 px, burger nav, bottom sheet with details |

### Recorded results

Run on **27 Nov 2026**, Windows 11, Node 24.2, Python 3.13, Chromium (Playwright 1.65), SQLite,
fresh `seed_demo`. The suite was run **twice in a row** against the same database to check
repeatability:

```
Run 1: 18 passed (1.0m)
Run 2: 18 passed (1.5m)
```

**Evaluator simulation** (`scripts/eval-local.sh`: fresh clones of both committed repos, new venv,
fresh `npm install`, `playwright install chromium`, `migrate`, `seed_demo`, `npm start`, `npm test`):

```
Run 3 (fresh clones, cold Vite cache): 18 passed (3.4m), exit code 0, JSON report written
```

The first version of this simulation **failed**: on a fresh clone the first page load waited more than 45 s
for Vite to pre-bundle dependencies, so the sign-in setup timed out. Fixed by pre-bundling at server start
(`optimizeDeps.include` + `warmup`, cold first load is about 5 s now) and a 120 s timeout for the setup project only.

**After the UI redesign (27 Nov):** `npm test` 18 passed (1.2m) locally, and the E2E CI job passed on Ubuntu from a
fresh install. Selectors were updated (details are now a `region` beside the map instead of a dialog).

**Hosted smoke check (28 Nov, scripted Playwright against the hosted URLs, not part of `npm test`):** all three roles
sign in; the technician loaded and unloaded a pallet; the auditor dashboard showed 7 days and no Load button on the map; the admin
Users page loaded; on a Pixel 7 viewport there was no horizontal overflow and the details sheet opened. The hosted API
returned 403 for auditor → `/api/users/` and technician → `/api/dashboard/summary/`.

After runs 1 and 2 the warehouse still had the same 12 occupied locations as after seeding (cleanup works).
Skipped tests: none. Known flaky tests: none observed.

Gaps, honestly:
- Token expiry and refresh are covered by API tests and code review, not by an E2E test (it would mean waiting 15 minutes or adding a test-only setting).
- The "two users load the same location at the same instant" race is tested at the API level (pytest
  forces the database constraint path). The E2E test covers the user-visible version: the location
  is filled while the dialog is open.
- `users.spec.ts` creates a new deactivated user on each run. There is no delete endpoint by design, so these accumulate in a long-lived database.

## pytest (API)

```bash
cd wms-api && python -m pytest
```

Recorded 27 Nov 2026:

- **85 passed in ~2.5 s** on SQLite (28 Nov, after the midnight seeding fix below) (Python 3.13, local). CI runs the same suite on Python 3.12.
- **83 passed** (27 Nov, before two tests were added) against **Neon Postgres** (the hosted database engine; pytest creates and drops its own test database), so
  the partial unique indexes, check constraints and `select_for_update` path behave the same on both engines.
  (It took 11 minutes only because every query crossed India → US-East.)
