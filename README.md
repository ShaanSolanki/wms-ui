# Warehouse Management System

A 5×5 warehouse floor (A1 transfer point + 24 storage locations) with pallet load/unload, a shuttle
status page, an auditor dashboard with 7-day occupancy history, and admin user management.
**React + TypeScript** UI (this repo) and **Django REST Framework** API
([wms-api](https://github.com/ShaanSolanki/wms-api)).

[![E2E](https://github.com/ShaanSolanki/wms-ui/actions/workflows/e2e.yml/badge.svg)](https://github.com/ShaanSolanki/wms-ui/actions/workflows/e2e.yml)
[![API tests](https://github.com/ShaanSolanki/wms-api/actions/workflows/ci.yml/badge.svg)](https://github.com/ShaanSolanki/wms-api/actions/workflows/ci.yml)

| | |
|---|---|
| ![Map with pallet details](docs/screenshots/map-desktop.png) | ![Dashboard](docs/screenshots/dashboard.png) |
| ![Mobile map](docs/screenshots/map-mobile.png) | ![Mobile details sheet](docs/screenshots/map-mobile-sheet.png) |

## Links

| | |
|---|---|
| UI repository | https://github.com/ShaanSolanki/wms-ui |
| API repository | https://github.com/ShaanSolanki/wms-api (setup: [API README](https://github.com/ShaanSolanki/wms-api#readme)) |
| Hosted UI | https://wms-ui-alpha.vercel.app (Vercel) |
| Login page | https://wms-ui-alpha.vercel.app/login |
| Hosted API | https://wms-api-fiex.onrender.com (Render, Ohio). Swagger: https://wms-api-fiex.onrender.com/api/docs/ · health: `/health/` |
| Hosted database | Neon Postgres (US East). Free tier, persistent; Render's disk is not used for data |
| Design | [DESIGN.md](DESIGN.md) · Testing: [TESTING.md](TESTING.md) · AI usage: [AI_USAGE.md](AI_USAGE.md) |

Demo usernames: `demo_admin`, `demo_auditor`, `demo_technician`. Passwords are provided separately,
not in this repository. The hosted API runs on a free tier that sleeps: **the first request after
idle can take ~50 s**.

## Features

- **Map:** 5×5 grid with row/column labels and a legend. Green = free, red = occupied, dashed blue = A1.
  Every cell also shows an icon and the word "Free", "Occupied" or "Transfer", so colour is never the only cue.
  Each cell has an accessible name like "C3, occupied, pallet PLT-104", and arrow keys move between cells.
- **Live:** the map polls every 3 s (ETag/304), pauses in hidden tabs, and updates immediately after your own changes.
- **Load:** dialog with validation mirroring the server, only free destinations offered, and an idempotency key
  against double submits. Conflicts (someone else filled the spot) are explained and the map refreshes.
- **Unload:** confirmation names the pallet. A stale screen can't unload a different pallet (409).
- **Shuttle:** identifier, status and battery from the database.
- **Dashboard (auditor/admin):** occupied/free/utilisation/today stats, a 7-day stacked chart with its
  definition and a values table, searchable stock table with CSV export, and recent activity.
- **Users (admin):** create, change role, reset password, remove/restore access, with self-lockout guards.
- Role-based navigation and a friendly 403 page. **The API enforces every rule itself.**
- Responsive (360 px and up, bottom sheet on phones), dark mode, loading/empty/error states with retry.

## Run locally

**Runtimes:** Node.js **20 LTS** (also tested on 24; see `.nvmrc`), Python **3.12** (also 3.13).

```bash
# 1) API (in a clone of wms-api)
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export EVAL_ADMIN_PASSWORD=... EVAL_AUDITOR_PASSWORD=... EVAL_TECHNICIAN_PASSWORD=...   # your own disposable values
python manage.py migrate --noinput
python manage.py seed_demo                    # idempotent: users, 25 locations, shuttle, 7-day sample history
python manage.py runserver 127.0.0.1:8000 --noreload

# 2) UI (this repo)
npm install
npm start                                     # http://127.0.0.1:5173 (HOST/PORT honoured)

# 3) Tests (both servers running, same EVAL_* values exported)
npx playwright install chromium
npm test
```

`python manage.py reset_demo --yes` wipes pallets/movements and re-seeds, but **only** on SQLite at an
explicitly set `SQLITE_PATH`. `scripts/eval-local.sh` reproduces the evaluator from fresh clones.

### Environment variables (UI)

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` → `REACT_APP_API_BASE_URL` → `API_BASE_URL` | `http://127.0.0.1:8000` | API base URL, first one set wins (read at dev-server start / build time) |
| `HOST`, `PORT` | `127.0.0.1`, `5173` | Dev server |
| `UI_BASE_URL` / `BASE_URL`, `API_BASE_URL`, `EVAL_*`, `PLAYWRIGHT_JSON_OUTPUT_FILE` | see [TESTING.md](TESTING.md) | Playwright |

API variables (`SQLITE_PATH`, `DATABASE_URL`, `DJANGO_SECRET_KEY`, `CORS_ALLOWED_ORIGINS`, …) are listed in
the [API README](https://github.com/ShaanSolanki/wms-api#environment-variables). Both repos have a `.env.example` with placeholders.

## Tests and results

- **Playwright:** `npm test`. 18 tests (3 sign-in setups, 14 desktop, 1 Pixel 7): workflows, roles
  (UI and API 403s), concurrency conflict, validation, user admin, **cross-session sync within 5 s**,
  dashboard consistency, mobile. **Recorded 27 Nov 2026: 18 passed, twice in a row on the same DB.**
- **API (pytest):** 85 tests. Recorded: all passed (SQLite and Neon Postgres).
- Details, approach, recorded output and known gaps: [TESTING.md](TESTING.md).

## Known limitations

- Free hosting sleeps: the first request after idle is slow (~50 s). The UI shows a clear network error with Retry if it times out.
- Polling, not push: other sessions' changes appear within ~3 s, not instantly.
- The refresh token is stored in localStorage (see trade-offs in [DESIGN.md](DESIGN.md#8-trade-offs)).
- No pallet editing or moving between storage locations, and no shuttle control (not requested).
- E2E runs create deactivated `e2e_*` users that are not deleted (users are never hard-deleted by design).

## Project structure

```
src/
  api/          client.ts (fetch + JWT refresh), queries.ts (TanStack Query hooks, polling, mutations), types.ts
  auth/         AuthContext.tsx (session), guards.tsx (RequireAuth, RequireRole)
  components/   AppLayout, WarehouseGrid (+ CSS module), LocationDrawer, LoadModal
  pages/        Login, Map, Shuttle, Dashboard, Users, StatusPages (403/404/error)
e2e/            Playwright specs + fixtures (API helper, cleanup)
scripts/        eval-local.sh, screenshots.mjs
```

## Attribution

- Libraries: React, React Router, TanStack Query, Mantine (core, hooks, notifications, charts → Recharts),
  Tabler Icons, react-hook-form, zod, Vite, Playwright; Django, Django REST Framework,
  djangorestframework-simplejwt, django-cors-headers, drf-spectacular, dj-database-url, WhiteNoise,
  gunicorn, pytest-django. All under their own open-source licences.
- No templates or code from other projects or employers were used. All data is synthetic.
- Built with an AI pair programmer; see [AI_USAGE.md](AI_USAGE.md) for what that means here.
