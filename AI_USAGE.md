# AI usage

## Tools

- **Claude Code** (Anthropic, Claude Opus model) in the terminal, used as a pair programmer for
  this whole assignment. No other AI tools were used.

## What it was used for

Built with Claude Code as a pair programmer. I set the architecture and stack up front (DRF + JWT,
DB-level constraints, event-log history, polling, Mantine, TanStack Query, Playwright approach), and
Claude Code wrote most of the code, tests and the first drafts of these documents in small steps.
I reviewed, ran and tested every part.

| Area | AI role |
|---|---|
| Django models, constraints, service layer, endpoints | Generated from my spec; I checked every rule against the brief |
| `seed_demo` / `reset_demo` | Generated; I verified idempotency and the reset guard by running them |
| React UI | Generated component by component; I checked it in the browser at desktop and phone sizes |
| pytest + Playwright suites | Generated scenarios from my list of risks; all run locally |
| DESIGN.md / README / TESTING.md | Drafted by AI from the code, then edited to match what was actually built |
| UI visual redesign | After the first version looked like a default component-library app, I asked for a calmer operations-tool look; the AI rebuilt layout, map cells and dashboard and I reviewed screenshots at desktop and phone sizes |
| Deployment | I signed in to GitHub, Render, Vercel and Neon; the AI filled the service forms in a browser, set environment variables and verified the hosted URLs |

## How outputs were checked

- **Every suite was run, not assumed:** pytest (85 tests; also run on Neon Postgres) and Playwright (18 tests) locally, with
  Playwright run twice in a row against the same database to prove repeatability and cleanup.
- **The constraints were exercised directly** in a Django shell: a second pallet in the same
  location, a duplicate in-stock pallet number and quantity 0 all fail in the database itself, and a
  pallet number can be reused after unload.
- **The real server was smoke-tested** with DEBUG off: `/health/`, `/api/docs/`, JWT login, a 403
  for the wrong role.
- **`seed_demo` was run twice:** no duplicates. The history chart's daily values match the seeded
  targets, and the last day equals the live map.
- **Screenshots were reviewed** at 1280 px and Pixel 7 sizes, in light and dark mode.
- OpenAPI schema generation was validated (`manage.py spectacular --validate`) with zero warnings.

## Concrete corrections made during the build

These were real problems in the first AI output, found by running things:

1. **Refresh-token rotation broke saved sessions.** With `ROTATE_REFRESH_TOKENS` +
   blacklist-after-rotation, the first refresh invalidated the token saved for the other tests (and
   for other open tabs). Rotation was turned off, and explicit revocation was kept on logout,
   deactivation and password reset. The trade-off is documented in DESIGN.md.
2. **`last_login` was never updated** (simplejwt doesn't do it by default), so the Users page showed
   "Never" for everyone. Fixed with `UPDATE_LAST_LOGIN` and a test.
3. **Playwright test isolation bug:** `browser.newContext()` inherited the file's admin session, so
   "sign in as the new user" was silently redirected away from the login page. Fixed with an explicit
   empty storage state.
4. **Mobile nav assertion was wrong:** Mantine hides the collapsed navbar by translating it
   off-screen, so "hidden" was false. The test now checks `toBeInViewport()`.
5. **Ambiguous locator:** `getByLabel('Destination storage location')` also matched the open listbox.
   It now targets the textbox role.
6. **Type mismatch** between `@hookform/resolvers` v3 and react-hook-form 7.5x transform types. Upgraded
   the resolver to v5 instead of casting the types away.
7. **`.env` not read by `vite.config.ts`.** `process.env` there doesn't include `.env` files, so the
   documented `.env` setup would silently use the default API URL. Fixed with `loadEnv`, while real
   environment variables still take precedence.
8. **Mobile bottom sheet took the full screen** (`size="auto"`), seen in screenshots. Set to 65%.
9. **Shuttle lookup** used `get_object_or_404` on a sliced queryset. Replaced with `.first()` and an
   explicit 404 message.
10. **Slow tests:** the API suite took 73 s because of PBKDF2 password hashing. Tests now use a fast
    hasher (test-only), and the suite runs in about 2 s.

11. **Cold start on a fresh clone.** The evaluator simulation script (fresh clones, cold caches)
    failed even though every local run had passed: the first page load waited more than 45 s for Vite
    dependency pre-bundling, so sign-in timed out. Local runs had hidden it because of a warm
    `node_modules/.vite` cache. Fixed with `optimizeDeps.include` and `warmup` (about 5 s cold), and verified
    with a second fresh-clone run.
12. **Vite reloaded pages mid-test** because it watched `playwright-report/`, which Playwright rewrites
    at the start of every run. This caused an intermittent setup failure. The test artifacts are now excluded from the watcher.

13. **Sample history was not reproducible just after midnight.** A test failed when run at 00:20 IST:
    seeding placed some of "today's" events before midnight, which changed yesterday's value. Today's events
    are now kept between midnight and now, with a regression test that fakes 00:03.
14. **Origin values with a trailing slash** (e.g. `{ui_url}/`) would fail django-cors-headers' startup check and
    stop the API from starting. Origins are now normalised, with a test.
15. **Status words cut off on phones** ("Occupie") were spotted in screenshots after the redesign. On narrow
    screens the pallet number and icon are dropped first, so the status word always fits.

## Remaining uncertainty

- Behaviour under **real Postgres row locking** with truly simultaneous requests is reasoned about
  (and the database constraint is the final guarantee), but the concurrent race was tested by forcing
  the constraint path in pytest, not by a multi-threaded load test.
- The evaluator's exact environment (OS, Node/Python versions) may differ from mine. CI runs on
  Ubuntu with Python 3.12 and Node 20 to reduce that risk.
- Free-tier hosting (sleep, cold start, provider limits) is outside my control during the review window.
