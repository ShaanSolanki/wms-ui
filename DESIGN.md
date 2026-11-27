# Design

## 1. How I read the brief

A small, correct, explainable system: a 5×5 floor where A1 is the transfer point and 24 locations
store one pallet each, three roles, load/unload, a shuttle status page, and an auditor dashboard
with 7 days of occupancy. The focus is on **integrity under concurrent use**, **access enforced by
the API**, and **history that can never disagree with the map**. Hardware, animation and
infrastructure are out of scope, as the brief says.

### Assumptions

| Area | Decision |
|---|---|
| Load | One atomic operation: palletise at A1 and move it to the chosen storage location. A1 never holds a pallet between requests. |
| Unload | One atomic operation: the pallet goes back to A1 and leaves stock immediately. The pallet row is kept with `status=unloaded` for history and attribution. |
| Pallet identity | Pallet number and barcode must be unique **among pallets in stock**. After a pallet leaves, its number can be used again (real pallets are reused). |
| Roles | One role per user. Admin can do everything, including the technician's stock operations and the auditor's dashboard. Admins can create other admins (the brief lists auditor/technician; allowing admin too avoids a single point of failure) with guards: you cannot demote or deactivate yourself, and the last active admin cannot be removed. |
| "Remove access" | Deactivate (`is_active=false`), not delete. The person cannot sign in, their refresh tokens are revoked, and their past movements keep their name. Access can be restored. |
| Passwords | Django validators: at least 12 characters, not common, not only digits, not similar to the username. Admin sets a temporary password; there is no email flow. |
| Shuttle | One shuttle (`SH-01`), read-only in the UI. Values live in the database; editing and simulation are not required by the brief. |
| Time zone | Asia/Kolkata for "end of day" and for displayed dates. |
| Map freshness | Poll every 3 s while the tab is visible, and refetch immediately after the user's own changes. |

## 2. Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["React + TypeScript SPA<br/>Mantine, TanStack Query"]
  end
  subgraph API["Django REST Framework"]
    V["Views<br/>(thin)"] --> P["Permission classes<br/>IsAdmin / IsAuditorOrAdmin / IsTechnicianOrAdmin"]
    V --> S["Service layer<br/>load_pallet / unload_pallet"]
    V --> D["Dashboard<br/>summary + history replay"]
  end
  DB[("SQLite (local/eval)<br/>Postgres on Neon (hosted)")]
  UI -- "JWT over HTTPS, JSON<br/>poll /api/warehouse/ every 3 s (ETag)" --> V
  S --> DB
  D --> DB
```

- **UI** (`wms-ui`): Vite + React 18 + TypeScript (strict). Mantine for accessible components and the
  chart, TanStack Query for caching, polling and refetch-on-focus, react-hook-form + zod for the Load form.
- **API** (`wms-api`): Django 5.1 + DRF, simplejwt, drf-spectacular (Swagger at `/api/docs/`).
  Views stay thin. Business rules live in `warehouse/services.py`, permissions in `warehouse/permissions.py`.
- **Errors**: one shape everywhere, `{"error": {"code", "message", "fields"}}`. The UI shows `message`
  in a toast and puts `fields` onto the form inputs.

### Data model

```mermaid
erDiagram
  USER ||--o{ MOVEMENT : "actor"
  USER ||--o{ PALLET : "loaded_by / unloaded_by"
  LOCATION ||--o| PALLET : "holds (in stock)"
  LOCATION ||--o{ MOVEMENT : "at"
  PALLET ||--|{ MOVEMENT : "has"
  USER { string username; string role; bool is_active }
  LOCATION { string code "A1..E5"; int row; char col; string kind "transfer|storage" }
  PALLET { string pallet_number; string barcode; string item_name; int quantity; string status "in_stock|unloaded"; datetime loaded_at; datetime unloaded_at }
  MOVEMENT { string type "load|unload"; datetime created_at; string idempotency_key "unique, nullable" }
  SHUTTLE { string identifier; string status; int battery_percent "0..100" }
```

**Integrity is enforced by the database, not only by Python:**

| Constraint | Why |
|---|---|
| `UNIQUE(location) WHERE status='in_stock'` | One pallet per location, even if two requests race. |
| `UNIQUE(pallet_number) WHERE status='in_stock'`, same for `barcode` | No duplicate pallets in stock; numbers can be reused after unload. |
| `CHECK(quantity > 0)` | No empty pallets. |
| `CHECK((in_stock AND location NOT NULL) OR (unloaded AND location IS NULL))` | Status and location can never disagree. |
| `CHECK(0 <= battery_percent <= 100)`, location row/col checks | Valid reference data. |

The 25 locations are created by a data migration (they are part of the schema's meaning), and
`seed_demo` re-checks them.

## 3. Workflows

### Load (with the race handled)

```mermaid
sequenceDiagram
  participant T1 as Technician 1
  participant T2 as Technician 2
  participant API
  participant DB
  T1->>API: POST /api/pallets/load/ {location: C3}, Idempotency-Key k1
  T2->>API: POST /api/pallets/load/ {location: C3}, Idempotency-Key k2
  API->>DB: BEGIN; SELECT location C3 FOR UPDATE
  Note over API,DB: Postgres blocks T2's request on the row lock.<br/>SQLite serialises writers.
  API->>DB: is C3 free? pallet number unused? INSERT pallet + movement
  API->>DB: COMMIT
  API-->>T1: 201 Created (PLT-104 in C3)
  API->>DB: (T2) SELECT C3 FOR UPDATE, is C3 free? no
  API-->>T2: 409 "C3 is already occupied"
  Note over API,DB: If a request ever slips past the check,<br/>the partial UNIQUE index rejects the INSERT,<br/>IntegrityError becomes 409.
```

- **Validation** happens first (400 with field errors), then the role check (403), then the rules above.
- **Idempotency:** the Load dialog creates a UUID each time it opens and sends it as `Idempotency-Key`.
  A repeated key (double click, network retry) returns the original pallet with 200 instead of
  creating a second one. A key reused by a different user returns 409.

### Unload (stale screens handled)

The client sends `expected_pallet_id`, the pallet it was showing. Inside a transaction the API
locks the location and checks that it still holds that pallet. If someone else unloaded it and
loaded a different pallet meanwhile, the answer is **409** ("C3 now holds PLT-200…") instead of
removing the wrong pallet. An empty location gives 409, and A1 gives 400.

### Map freshness

- `GET /api/warehouse/` returns all 25 cells and a content hash as `ETag`. The UI polls every
  **3 s** with `If-None-Match`, so an unchanged map costs a body-less `304`.
- Polling pauses while the tab is hidden (`refetchIntervalInBackground: false`) and refetches on focus.
- After the user's own load/unload, the map, pallets, activity and dashboard queries are
  invalidated at once, so the user's change shows immediately, not on the next poll.
- The header badge shows "Live · updated Ns ago" and turns grey if polling fails.

## 4. Permissions

Enforced by DRF permission classes. The UI hides what a role cannot use, but the API returns
**403** regardless. Both are tested (pytest role matrix and Playwright).

| Capability | Admin | Auditor | Technician | Endpoint |
|---|:-:|:-:|:-:|---|
| Sign in, view map, pallet details, shuttle | ✅ | ✅ | ✅ | `GET /api/warehouse/`, `/api/pallets/…`, `/api/shuttle/` |
| Load / unload | ✅ | ❌ 403 | ✅ | `POST /api/pallets/load/`, `/api/locations/{code}/unload/` |
| Dashboard, history, activity | ✅ | ✅ | ❌ 403 | `/api/dashboard/…`, `/api/movements/` |
| Users: create, role, reset password, remove access | ✅ | ❌ 403 | ❌ 403 | `/api/users/…` |
| Not signed in | 401 everywhere except `/health/` and login | | | |

## 5. Validation

Same rules in the zod schema (UI) and the DRF serializer (API). The API is the source of truth.

| Field | Rule |
|---|---|
| Pallet number | Trimmed and uppercased; `^[A-Z0-9-]{3,20}$` (e.g. `PLT-104`) |
| Barcode | Trimmed; `^[0-9A-Za-z-]{6,32}$`. No EAN checksum: barcodes on synthetic data vary in format, so a checksum would reject valid internal codes. |
| Item name | 1–100 characters after trimming; inner whitespace collapsed |
| Quantity | Whole number 1–100,000 |
| Destination | Must exist, must be storage (not A1), must be free. The dropdown lists only free locations. |

## 6. Failure scenarios

| Scenario | What happens |
|---|---|
| Two users load the same location | Row lock + partial unique index. The second gets 409, a toast "The warehouse changed", and the map refetches. |
| Location filled while my Load dialog is open | 409. The destination field is cleared and the map refreshes. Covered by a Playwright test. |
| Unload from a stale screen | `expected_pallet_id` mismatch, so 409 and nothing is removed. |
| Double click / retry on Load | Idempotency key: one pallet, the same response. The button is also disabled while the request is in flight. |
| Access token expires (15 min) | The client refreshes once (shared by parallel requests) and retries. If refresh fails, it goes to login with "Your session expired". |
| User deactivated or password reset while signed in | Their refresh tokens are blacklisted, and the access token is rejected because the user is inactive. The next request ends the session. Covered by a Playwright test. |
| Admin removes their own access / last admin | Refused with a clear message (400). The UI also disables those actions for yourself. |
| Network error / API asleep | The error state shows a Retry button. The message mentions the free-tier cold start. Query retries cover short blips, but never 4xx. |
| Wrong role calls the API directly | 403 with `{"error": {"code": "permission_denied"}}`. |
| Brute-force login | Scoped throttle, 30 attempts/min per client (`LOGIN_RATE`). |
| Warehouse full | The Load button is disabled and the dropdown says "No free locations". |

## 7. History chart: what a daily value means

> **occupied(D)** = the number of the 24 storage locations holding a pallet **at the end of day D
> (23:59:59 Asia/Kolkata)**. For **today** it is the live state. **free(D) = 24 − occupied(D)**.

- History is **replayed from the append-only `Movement` log** (every load and unload writes one row).
  There is no separate "history" table that could drift from reality, and the last bar always
  equals the live map. A test checks this.
- **Sample data:** `seed_demo` writes 7 days of synthetic loads/unloads as real `Movement` rows with
  backdated timestamps, using `random.seed(42)`, relative to the day it runs. A fresh database
  always gets the same daily values (`8, 11, 14, 10, 13, 15, 12`). This only happens when no movements
  exist, so real activity is never mixed with or overwritten by sample data. After that, the chart
  follows real usage.
- The definition is shown under the chart, and the values are also in a table, which is accessible
  and easy to verify.

## 8. Trade-offs

| Choice | Alternative | Why |
|---|---|---|
| Polling (3 s, ETag) | WebSockets / SSE | Meets "within 5 s" with no extra infrastructure. Works on free hosting that sleeps and needs no sticky connections. 304s keep it cheap. At larger scale, I'd move to SSE. |
| JWT (access in memory, refresh in localStorage) | Session cookie + CSRF | UI and API are on different origins (Vercel / Render), and third-party cookies are unreliable. Trade-off: localStorage is readable by XSS. Mitigations: short access lifetime, React escaping, no `dangerouslySetInnerHTML`. |
| Refresh tokens **not rotated** | Rotation + blacklist | Rotation broke sessions shared across tabs and saved test sessions. Tokens are still revoked on logout, deactivation and password reset, and expire after 24 h. |
| Event replay for history | Nightly snapshot table | At 24 locations, replay is a handful of `COUNT` queries and can't disagree with the map. At scale, I'd add a daily snapshot job. |
| SQLite locally, Postgres hosted | Postgres everywhere | The brief mandates SQLite for evaluation, and the hosted disk is ephemeral. Constraints are portable. Row locks are real on Postgres; SQLite serialises writers. |
| Constraints + service checks | Service checks only | Python checks give friendly messages; the database guarantees correctness under races. |
| Deactivate users | Delete users | Keeps attribution in history and is reversible. |

## 9. Deferred work (consciously not built)

- Editing pallet details or moving a pallet between storage locations (not requested).
- Shuttle telemetry, status editing, or a queue of shuttle jobs (the brief excludes these).
- Pagination of the pallet list (capped at 500, and the warehouse holds at most 24 in stock).
- Audit log for user-management actions (stock movements are logged; admin actions are not).
- Rate-limit storage is per process (local memory). Several API instances would need a shared cache.
- Self-service password change and forced change on first login.
