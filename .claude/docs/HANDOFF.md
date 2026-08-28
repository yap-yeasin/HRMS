# HRMS Project — Master Handoff Document

**Purpose of this document**: a single reference covering business
requirements, technical design, what's actually been built, every bug
found and fixed, and what's still open — written so another AI agent or
developer can pick up development and bug-fixing without re-deriving
context from scratch. Everything in this document reflects the *actual*
implementation, not the original plan — where the two differ, that's called
out explicitly.

Companion documents (read these too, they're not duplicated here in full):
- `backend/PHASES.md` — phase-by-phase build log with detailed known limitations
- `backend/docs/SECURITY.md` — security checklist against the API spec's §23 requirements
- `backend/docs/openapi.yaml` — full API contract (121 paths, 160 operations)
- `README.md` (root) — setup quick start
- The five original spec documents (SRS/BPD, DB design, ERD, API spec) the client provided — still the source of truth for *intended* business behavior

---

## 1. Project Overview

A multi-branch HR/Attendance/Payroll Management System (HRMS) built from
approved specification documents for an organization with multiple
branches, role-scoped access, and a full HR lifecycle (employee →
attendance → leave/overtime → payroll → reporting).

**Stack**: Node.js/Express/TypeScript backend, Prisma ORM, MySQL 8, BullMQ/Redis
for async jobs, React/Vite/TypeScript frontend. No other framework
dependencies (no NestJS, no Next.js — plain Express chosen deliberately for
transparency over convention-heavy frameworks).

**Current status**: All 8 originally-planned phases are built. The system
has now been run twice against real infrastructure: once on the client's
own Linux machine (Pop!_OS, real MySQL 8 + Redis, surfaced and fixed 3 bugs
— see §7), and once in an isolated, disposable local Docker sandbox
(`docker-compose.sandbox.yml`), which was the first time backend `tsc
--noEmit` ever completed and surfaced/fixed a fourth real bug (#19, a
systemic `req`/`res: any` typing gap in `asyncHandler`) — see §6 "Second
real run" and §7. A substantial UI-completeness pass was done after the
first real run (add/create forms for every module, PDF export,
notifications UI, profile page) — see §6, Phase 9.

---

## 2. Business Requirements Summary (condensed from the original SRS/BPD)

The client provided five documents at project start: a master SRS/BPD
(~2,700 lines), a DB design spec, an ERD, and an API spec. Key business
requirements that shaped the architecture:

- **Multi-branch from day one.** Branches are the primary data-scope
  boundary — almost all operational data (employees, attendance, payroll)
  filters by branch, enforced server-side via JWT claims, not just UI hiding.
- **Effective-dated history everywhere.** Branch/department/designation/
  shift/salary/policy changes must be traceable — a transfer or salary
  change on a given date must not corrupt historical attendance/payroll
  calculated before that date. This shaped nearly every schema decision
  (see §4).
- **No hardcoded business rules.** Grace time, weekend days, night-shift
  windows, OT multipliers, payroll proration method — all must be
  admin-configurable via the database, never baked into code. This was
  violated once mid-build (weekend/night detection was hardcoded in the
  overtime engine) and explicitly corrected — see §7 and §8.
- **Immutable raw device logs → calculated daily attendance → locked
  payroll**, with each stage auditable and correction only possible through
  a sanctioned adjustment/regularization flow, never a silent edit.
- **Several business-critical numbers were explicitly left as pending
  client decisions** in the original SRS (§53 of that document): OT
  multiplier, payroll proration denominator (calendar vs. working days),
  late-deduction method, actual weekly-off days, night-shift boundary.
  The architecture supports all of these as configuration; **none of them
  have real values set yet** — an admin must configure them before
  numbers coming out of the system (especially payroll) are trustworthy.
- **Security requirements** (API spec §23): Argon2id hashing, rate limiting,
  branch/data-scope enforcement, private document storage with signed URLs,
  audit logging for sensitive changes, encrypted device credentials.

---

## 3. System Requirements / Technical Design (SRS)

### 3.1 Stack decisions and why
| Choice | Reason |
|---|---|
| Express (not NestJS) | Explicit, transparent middleware chain — easier for a new agent to trace request → auth → handler without framework magic |
| Prisma ORM | Typed, migration-friendly, good fit for the effective-dated schema; `$queryRaw` available as an escape hatch when the query builder isn't expressive enough |
| MySQL 8 | Client-specified |
| BullMQ + Redis | Async jobs: employee import, attendance processing, payroll runs, report exports — none of these run inline in a request handler |
| JWT (access + refresh) | Permissions, branch scope, self-service scope, and employee-link are all resolved once at login/refresh and baked into the access token — handlers never re-query the DB for authorization, only for data |
| Argon2id | Password + device-secret hashing (API spec §23 requirement) |
| React + Vite (no Next.js) | Pure SPA is sufficient; no SSR requirement from the client |

### 3.2 Authorization model
Every authenticated request carries a JWT with:
- `permissions: string[]` — `module.action` codes (e.g. `leave.approve`), checked via `requirePermission()` middleware
- `branchIds: string[]` — accessible branch IDs, or `["*"]` for ALL_COMPANY scope, checked via `requireBranchAccess()` middleware
- `employeeId: string | null` + `isSelfOnly: boolean` — for Employee Self-Service users; `restrictToSelf()` middleware forces employee-scoped queries when `isSelfOnly` is true (added in Phase 8 — see §6)

This is **defense in depth**: UI hides unauthorized actions, but the API
independently rejects them regardless of what the frontend sends.

### 3.3 The override-hierarchy pattern (used throughout)
Attendance policies, leave policies, overtime policies, and payroll
policies all resolve the same way: **Employee-type + branch specific
first → branch-only → company-wide default**. This pattern is implemented
separately in each engine (`attendanceEngine.ts`, `leave.service.ts`,
`overtimeEngine.ts`, `payrollEngine.ts`) rather than as one shared
resolver — a legitimate refactor opportunity if a new agent wants to
consolidate it, but each has slightly different scoring logic so it wasn't
free to unify during the original build.

### 3.4 The "recompute, don't patch" pattern
Attendance daily records, leave balance transactions, and payroll results
are **fully recalculated** on each run/reprocess rather than incrementally
patched — this avoids drift between partial updates. The exception is once
a record is `locked`/`finalized`, at which point recalculation is refused
and the only path forward is a sanctioned adjustment (attendance
regularization, payroll reopen) that is audit-logged.

---

## 4. Database Design — Current State

**72 models** in `backend/prisma/schema.prisma`, organized into 12 sections
(see the numbered comment headers in the file itself):
1. Organization (Company, Branch, Department, Section, Designation, CostCenter)
2. Security (User, Role, Permission, RolePermission, UserRole, UserBranchAccess, UserDepartmentAccess, UserDataScope, AuditLog, RefreshToken)
3. Employee (Employee + 8 related tables: documents, bank accounts, dependents, education, employment/branch/status history, assets)
4. Async Jobs (generic `AsyncJob` tracking table, used by every BullMQ-backed feature)
5. Shifts & Calendars (Shift, ShiftGroup, ShiftGroupItem, ShiftAssignment, HolidayCalendar, Holiday, WeeklyOffPolicy, AttendancePolicy)
6. Devices & Raw Logs (Device, EmployeeDeviceInfo, AttendanceRawLog, DeviceSyncBatch)
7. Daily Attendance (AttendanceDaily, AttendanceException, AttendanceAdjustment)
8. Leave (LeaveType, LeavePolicy, LeaveBalance, LeaveBalanceTransaction, LeaveApplication, LeaveApproval)
9. Overtime (OvertimePolicy, OvertimeRequest, OvertimeApproval, OvertimeCalculation)
10. Payroll (PayrollGroup, SalaryComponent, SalaryStructure(+Detail), PayrollPeriod, PayrollPolicy, PayrollRun, PayrollEmployeeResult(+ComponentResult), PayrollAdjustment, Payslip)
11. Loans/Advances/Bonuses (LoanType, EmployeeLoan, LoanInstallment, SalaryAdvance, Bonus, EmployeeBonus)
12. Notifications (Notification, NotificationTemplate, NotificationLog)

### 4.1 Conventions
- BigInt IDs everywhere, `@map()` to snake_case columns (Prisma model fields are camelCase, DB columns are snake_case).
- Effective-dated tables use `effectiveFrom`/`effectiveTo` (nullable), queried with `effective_from <= :date AND (effective_to IS NULL OR effective_to >= :date)`.
- Money fields are `Decimal` (never Float) — imported from `@prisma/client/runtime/library` as `Decimal` in application code for arithmetic.
- Enums used for all fixed-vocabulary status fields (e.g. `AttendanceStatus`, `LeaveApplicationStatus`, `PayrollRunStatus`).

### 4.2 Real schema bugs found and fixed (see §7 for full detail)
1. **Prisma doesn't support `/** */` block comments** — only `//` line comments. One occurrence (on `PayrollPolicy`) broke `prisma migrate dev` entirely. Fixed.
2. **`@default(now()) @db.Date` is invalid on MySQL** — MySQL doesn't allow `DEFAULT CURRENT_DATE`-style expression defaults on a plain `DATE` column the way Prisma generated it. Affected 4 fields (`UserBranchAccess.effectiveFrom`, `UserDepartmentAccess.effectiveFrom`, `EmployeeBankAccount.effectiveFrom`, `ShiftGroupItem.effectiveFrom`). Fixed by dropping `@db.Date` on those specific fields (they now store full DATETIME) since application code relies on the DB default for at least one of them (bank account creation).
3. **Compound-unique lookups can't include `null`** — Prisma's generated `WhereUniqueInput` types don't accept `null` for a field inside a composite unique key, even when the underlying column is nullable. Broke the seed script's `Role.upsert()` for system-wide roles (`companyId: null`). Fixed by switching to `findFirst` + conditional `create`.

**If you're debugging a new Prisma/MySQL issue**: check for these same
three patterns first — block comments, date-type default mismatches, and
null-in-compound-unique — since they're the ones that slipped past static
analysis in this build.

---

## 5. API Design — Current State

**139 route registrations** across 23 route files (`backend/src/modules/*/*.routes.ts`).
Full contract: `backend/docs/openapi.yaml`, also served live at
`GET /docs/openapi.json` and `/docs/openapi.yaml` once the backend is running.

### 5.1 Response envelope (every endpoint)
```json
// Success
{"success": true, "message": "OK", "data": {...}, "meta": {...}}
// Validation error
{"success": false, "message": "Validation failed", "errors": {"field": ["message"]}}
// Other errors
{"success": false, "message": "..."}
```

### 5.2 Endpoint groups
| Group | Base path | Notes |
|---|---|---|
| Auth | `/auth/*` | login/refresh/logout/me/change-password |
| Users & Roles | `/users`, `/roles`, `/permissions` | role permission changes are audit-logged |
| Master data | `/companies`, `/branches`, `/departments`, `/designations`, `/employee-types`, `/holiday-calendars`, `/weekly-off-policies`, `/attendance-policies` | most use the shared `buildCrudRouter()` factory |
| Employees | `/employees/*` | profile, documents (signed URLs), banking, transfer/status (audit-logged), history, async CSV import |
| Shifts & Devices | `/shifts`, `/shift-groups`, `/devices`, `/integrations/devices/:code/attendance` | the device push endpoint is **not** JWT-authenticated — it uses a per-device secret via `X-Device-Secret` header |
| Attendance | `/attendance/*` | raw logs, daily, async process, exceptions, regularization, finalize/unfinalize (audit-logged) |
| Leave | `/leave-types`, `/leave-policies`, `/leave-balances`, `/leave-applications`, `/employees/:id/leave-*` | approve marks `ON_LEAVE` in attendance + notifies employee |
| Overtime | `/overtime/*` | policies (with night-window config), requests, approve/reject (notifies employee), calculate |
| Payroll | `/payroll/*`, `/salary-components`, `/loan-types`, `/loans`, `/salary-advances`, `/bonuses` | run lifecycle: draft→validate→approve→lock→reopen (reopen is audit-logged, needs a reason) |
| Reports & Dashboards | `/reports/*`, `/dashboard/*` | 5 report types × (JSON inline / async CSV / async PDF); 5 dashboards, all branch-scope enforced server-side |
| Notifications & Audit | `/notifications/*`, `/notification-templates`, `/audit-logs` | audit log is read-only, `audit.view` permission required |

### 5.3 Async job pattern (used by imports, attendance processing, payroll runs, report exports)
1. `POST` endpoint creates an `AsyncJob` row (status `QUEUED`) and adds a job to the relevant BullMQ queue, returns `202` with `job_id`.
2. A separate worker process (`npm run worker`) picks it up, updates status to `RUNNING`, does the work, updates to `COMPLETED`/`FAILED` with a `resultJson`.
3. Client polls `GET .../{job_id}` (path varies per module — not fully standardized, a possible cleanup item) until status is terminal.

---

## 6. Development History (chronological)

### Phase 1 — Foundation
Auth, RBAC, org master data (companies/branches/departments/designations/employee-types).
Backend + frontend scaffolded together. **3 bugs found and fixed during
this phase's own self-review**: snake_case/camelCase mismatch in the CRUD
factory's query filters, a branch-scoping gap where the `branches` module
itself wasn't correctly scoped (it's the scope unit, not scoped *by*
something else), multer 1.x had known CVEs (upgraded to 2.x).

### Phase 2 — Employee
Full profile, documents (signed URLs), banking/dependents/education,
branch transfer + status change (both effective-dated, both now
audit-logged as of Phase 8), async CSV import via BullMQ. Bugs found: a
broken `tsconfig.json` (`rootDir` conflicting with an `include` pattern),
a `jsonwebtoken` type mismatch on `expiresIn`.

### Phase 3 — Attendance
Shifts, shift groups, devices (secret-authenticated push endpoint with
hash-based dedup), the attendance calculation engine (grace time,
night-shift-crosses-midnight handling, holiday/weekly-off aware after a
later fix — see Phase "no hardcoding" below).

### Phase 4 — Leave
Types, policies, balances (reserve→use→release bookkeeping via
`leave_balance_transactions`), applications, attendance integration
(approve marks `ON_LEAVE`).

### Phase 5 — Overtime
Policies, requests, a day-type (normal/weekend/holiday/night) calculation
engine. **This phase originally hardcoded weekend days (Fri/Sat) and the
night window (22:00–06:00)** — flagged and corrected in a dedicated
follow-up pass (see "No-hardcoding correction" below).

### Phase 6 — Payroll
Salary structures, payroll groups/periods/runs (draft→validate→approve→lock→reopen,
audit-logged), a calculation engine pulling attendance+leave+OT into net
salary, loans/advances/bonuses, payslips.

### Phase 7 — Reports/Dashboards
5 JSON reports + async CSV export (PDF added later, see Phase 9), 5
dashboards, all branch-scope enforced server-side.

### Phase 8 — ESS/Notifications/Hardening
`SELF_ONLY` data-scope enforcement via `restrictToSelf()` middleware
(server-side, not just UI-hidden), in-app notifications wired into
leave/OT approve-reject and payslip generation, audit log viewer, full
OpenAPI 3.1 document, a security review against every API spec §23 item
(`docs/SECURITY.md`) — **which found and fixed a real gap**: CORS was
wide-open with no way to restrict it; now configurable via
`CORS_ALLOWED_ORIGINS`.

### No-hardcoding correction (post-Phase-8, before first real run)
The client explicitly rejected the hardcoded weekend/night logic from
Phase 5. Fixed by:
- Adding a `resolveWeeklyOffDays()`/`resolveIsHoliday()` shared module (`shared/calendarResolution.ts`) used by attendance, leave, *and* overtime engines, so they can't drift apart.
- Adding admin-configurable `night_start_time`/`night_end_time` fields on `OvertimePolicy`.
- Adding a **shift-overlap rule**: if an employee's assigned shift covers the requested OT/attendance time, it's always treated as normal scheduled work, regardless of what the calendar day looks like — a rostered night-shift or weekend worker's normal hours are never mistaken for premium time.
- This same audit also found and fixed that `leave_policies.countHolidays`/`countWeeklyOff` existed in the schema since Phase 4 but were never actually consulted, and that the core attendance engine itself never checked holidays/weekly-off at all. Both fixed, reusing the same shared resolver.

### First real-world run (client's own PC, Pop!_OS Linux + real MySQL + Redis)
This is where the 3 schema/seed bugs in §4.2 were found — **none of them
were catchable by static analysis alone**, since the development sandbox
never had a live MySQL instance. This is the single most valuable testing
event in the project's history so far. See §7 for the full bug log.

### Phase 9 — UI completeness pass (post-first-real-run)
The client's screenshots from the real run revealed that most master-data
pages were **list-only with no "Add" button** — a real gap, not a
misunderstanding. Fixed:
- Add/create forms for Companies, Branches, Departments, Designations, Employee Types, Devices, Shifts, Users (with role checkboxes), Roles (create + grouped permission editor).
- Overtime request creation form (previously only Leave had one).
- A shared `formatDate`/`formatDateTime`/`formatTime` utility — every date in the app now renders `25-August-2026` per client preference, replacing browser-locale formatting (13 occurrences across 8 files converted).
- A Profile page + initials-avatar in the top bar (change password always available; edit contact info only if `users.edit` permission is held).
- PDF export for reports, using `pdfkit` — **actually executed and verified** to produce a structurally valid PDF (`%PDF-1.3` header, proper `%%EOF` trailer), not just typechecked.

### Second real run — disposable Docker sandbox (2026-08-29)
A fully isolated local sandbox (`docker-compose.sandbox.yml`, root of repo —
`mysql:8.0` + `redis:7` on non-default host ports 3307/6380, backed by
Docker-managed volumes) was stood up specifically so the stack could be run
and torn down without touching any other database/Redis instance on the
machine. This is the **first time `backend`'s `npx tsc --noEmit` has ever
completed** — every prior verification pass in this project's history was
blocked at "Prisma client not generated," which requires a live database.
Result: `prisma migrate dev` applied cleanly against MySQL 8, seed ran,
`tsc --noEmit` surfaced bug #19 (see §7) which was fixed, then re-ran clean
(0 errors). Backend (`/auth/login` verified against a real DB round-trip),
worker (all 4 BullMQ queues started against real Redis), and frontend
(`npm run build` clean, `npm run dev` served) were all confirmed working
end-to-end for the first time. Env files for this setup:
`backend/.env.sandbox` / `frontend/.env.sandbox` (copy to `.env` to use);
teardown with `docker compose -f docker-compose.sandbox.yml down -v`.

---

## 7. Bug Log (full list, in case a new agent hits something similar)

| # | Bug | Found in | Root cause | Fix |
|---|---|---|---|---|
| 1 | Query filters silently no-op | Phase 1 self-review | CRUD factory used snake_case query param names directly as Prisma `where` keys instead of converting to camelCase | Added `toCamel()` conversion before building `where` |
| 2 | Branch list showed all branches to any user | Phase 1 self-review | `branches` module IS the scope unit, factory's generic branch-scoping assumed a `branchId` foreign key column that doesn't exist on `Branch` itself | Added `isBranchEntity` flag to the CRUD factory, scopes on `id` instead |
| 3 | multer 1.x CVEs | Phase 2, `npm install` warning | Used outdated multer version | Upgraded to 2.x |
| 4 | `tsc -p` failed | Phase 2 | `tsconfig.json`'s `include` pulled in `prisma/seed.ts` which conflicted with `rootDir: "src"` | Removed seed.ts from `include` |
| 5 | jsonwebtoken type error | Phase 2 | `expiresIn` option type mismatch with newer `@types/jsonwebtoken` | Type assertion to `jwt.SignOptions['expiresIn']` |
| 6 | `rejectLeave` function signature deleted | Phase 8, self-caught | A `str_replace` edit's old/new string boundaries were miscalculated | Caught immediately by re-typechecking after every batch of edits — this is why that discipline matters |
| 7 | CORS wide open | Phase 8 security review | `cors()` called with no options | Added `CORS_ALLOWED_ORIGINS` env var, configurable origin list |
| 8 | Weekend/night hardcoded in OT engine | Client correction, post-Phase-8 | Used literal Fri/Sat and 22:00–06:00 instead of DB-driven config | Rebuilt with `weekly_off_policies` + admin-configurable night window + shift-overlap rule |
| 9 | Leave day-counting ignored holidays/weekly-off | Same audit as #8 | `countHolidays`/`countWeeklyOff` columns existed but were never read | Wired into `countLeaveDays()` |
| 10 | Core attendance engine never checked holidays/weekly-off | Same audit as #8 | Never implemented in Phase 3 | Added holiday/weekly-off check before punch-matching, with a "still credit real punches" exception |
| 11 | Attendance reprocessing could clobber `ON_LEAVE` status | Same audit as #8 | Engine only checked `locked`, not `ON_LEAVE` | Added explicit check to skip recalculation on `ON_LEAVE` days |
| 12 | Prisma `/** */` block comment | **First real run** | Prisma schema language only supports `//` comments | Converted to `//` line comments |
| 13 | MySQL rejected `DATE` column default | **First real run** | `@default(now()) @db.Date` generates invalid MySQL DDL | Dropped `@db.Date` on the 4 affected fields |
| 14 | Seed script crashed on nullable compound-unique | **First real run** | Prisma disallows `null` inside a composite unique `where` lookup | Switched to `findFirst` + conditional `create` |
| 15 | No "Add" forms on most master-data pages | Client's screenshots, post-first-run | Only Employees got a create form during original build; other modules were built list-only | Built forms for all 9 remaining modules (Phase 9) |
| 16 | Dates rendered in browser locale, not house style | Client instruction, post-first-run | Used `.toLocaleDateString()` throughout | Shared `formatDate()` utility, all 13 occurrences converted |
| 17 | Export `format` field wasn't passed through to the queue job | Phase 9, self-caught while adding PDF | `reports.routes.ts` built the job payload without including `input.format` | Fixed alongside the PDF feature addition |
| 18 | Download route hardcoded `.csv`/`text/csv` regardless of actual file | Phase 9, self-caught while adding PDF | Content-type/extension were never made conditional | Now checks `storageKey.endsWith('.pdf')` |
| 19 | `req`/`res` silently typed `any` in every route handler | **First sandboxed Docker run** (`backend/src/middleware/errorHandler.ts`) | `asyncHandler<T extends (...args: any[]) => Promise<any>>(fn: T)`'s generic constraint gave TypeScript no real parameter types to contextually infer from, so every handler wrapped in `asyncHandler(async (req, res) => ...)` across the whole backend had `req`/`res` typed as `any` — undetected because backend `tsc --noEmit` had never once completed before (it needs a generated Prisma client, which needs a live database, which no prior sandbox in this project's history had). Only surfaced as a couple of explicit `TS7006` errors on nested `.map((b) => ...)` callbacks; the underlying `any` typing was silent everywhere else | Rewrote `asyncHandler` to take a concretely-typed `(req: Request, res: Response, next: NextFunction) => Promise<any>` instead of an inferred generic. Backend now typechecks clean (0 errors) with real `Request`/`Response` types enforced in every handler |

---

## 8. Known Limitations / Technical Debt (consolidated — see `PHASES.md` for full detail per phase)

**Architectural gaps** (real missing functionality, not just polish):
- No automated test suite exists anywhere (no Jest/Vitest, no integration tests). Everything has been verified by manual schema cross-checking, TypeScript compilation, and — as of the first real run — actual execution. **Writing a real test suite is probably the single highest-value next investment.**
- Formula-type salary components (`SalaryComponent.calculationType = FORMULA`) are declared in the schema but never evaluated — only FIXED and PERCENTAGE compute a real number.
- Statutory tax is hardcoded to `0` — genuinely out of scope per the original SRS §53 pending-decisions list, not a bug, but also genuinely not built.
- Leave applications spanning a payroll period boundary aren't clipped to the period — `getLeaveDaysForPeriod` attributes full `totalDays` to any period it overlaps.
- XLSX export doesn't exist (CSV and PDF do).
- No automated dependency vulnerability scanning (`npm audit` was run manually once, not continuously).
- Async job status-polling paths aren't standardized across modules (`/attendance/process/:job_id` vs `/payroll/runs/jobs/:job_id` vs `/reports/exports/:job_id` — inconsistent nesting).

**Frontend gaps**:
- Shift add-form covers core fields only (times, grace, break, OT threshold) — not every backend-supported field (early-out grace, half-day/absent thresholds, max OT).
- Departments/Designations branch dropdown isn't filtered by the selected company.
- No employee "edit" form for most fields beyond what's on the detail-page tabs (the API supports full `PUT /employees/:id`, UI doesn't expose every field).
- `hasPermission()` exists but isn't used to conditionally hide nav items yet (not a security issue — backend independently enforces everything — just a UX nicety not yet built).

**Security** (full detail in `docs/SECURITY.md`):
- No credential-rotation mechanism for JWT secrets or device secrets — manual ops procedure only.
- Audit logging covers the most sensitive actions but isn't exhaustive (document delete, salary structure changes, and loan/advance approval aren't logged yet — the `writeAuditLog()` helper exists, just isn't called everywhere it plausibly should be).

**Never actually run against production-scale data** — the one real test was against a fresh, empty database. Performance under real data volume (hundreds/thousands of employees, months of attendance history) is untested.

---

## 9. Setup (condensed — see root `README.md` for full detail)

```bash
# Backend
cd backend
cp .env.example .env   # edit DATABASE_URL, generate JWT/signing secrets
npm install
npx prisma migrate dev --name init
npm run seed            # admin / ChangeMe123!
npm run dev              # :4000

# Worker (separate terminal — needed for imports/attendance/payroll/exports)
npm run worker           # requires Redis running

# Frontend (separate terminal)
cd frontend
cp .env.example .env
npm install
npm run dev               # :5173
```

API contract once running: `http://localhost:4000/docs/openapi.json`

**Known environment gotchas** (from the real setup, see full transcript if
needed): the `hrms` MySQL user needs broad privileges (`GRANT ALL
PRIVILEGES ON *.*`) because `prisma migrate dev` creates a temporary
shadow database to validate changes — a user scoped to only the `hrms`
database will fail with error P3014.

---

## 10. Recommended Next Steps (priority order)

1. **Write a real test suite.** Nothing in this codebase has automated
   test coverage. Given the calculation engines (attendance, overtime,
   payroll) are the highest-risk/highest-value code, start there —
   especially the effective-dating and override-hierarchy logic, which is
   easy to get subtly wrong and hard to verify by inspection alone.
2. **Configure the pending business decisions** (§2) for the actual client
   organization: weekly-off days, night-shift window, OT multipliers,
   payroll proration method. The architecture is ready; the numbers aren't set.
3. **Run against realistic data volume** to find performance issues before
   they're a production emergency.
4. **Extend audit logging** to the remaining sensitive actions listed in §8.
5. **Address the frontend gaps** in §8 as they become actual blockers for
   real usage, not preemptively.
6. **Consider consolidating the override-hierarchy resolution logic**
   (§3.3) into one shared function if a new agent finds themselves needing
   to modify all four engines in lockstep — currently a legitimate but
   real duplication.

---

## 11. File/Folder Reference

```
hrms/
├── README.md                       # setup quick start
├── docs/
│   └── HANDOFF.md                  # this document
├── backend/
│   ├── PHASES.md                   # detailed phase-by-phase build log + limitations
│   ├── README.md                   # backend-specific setup
│   ├── docs/
│   │   ├── openapi.yaml            # full API contract
│   │   └── SECURITY.md             # security checklist
│   ├── prisma/
│   │   ├── schema.prisma           # 72 models, source of truth for DB structure
│   │   └── seed.ts                 # bootstrap data (permissions, roles, demo company/branch/admin)
│   └── src/
│       ├── modules/                # one folder per domain (routes + service + engine where applicable)
│       ├── middleware/              # auth, error handling
│       ├── utils/                   # shared helpers (response envelope, JWT, audit log, CSV, PDF, document storage)
│       └── queue/                   # BullMQ queue definitions + workers
└── frontend/
    ├── README.md                   # frontend-specific setup
    └── src/
        ├── pages/                  # one file per route, roughly one per module
        ├── components/              # shared UI (SimpleCrudPage, MasterDataListPage, NotificationBell, UserAvatar, etc.)
        ├── auth/                    # AuthContext, token storage
        ├── api/                     # axios client, useOptions hook
        └── utils/                   # dateFormat.ts
```
