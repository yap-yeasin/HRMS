# HRMS — Complete (Phases 1–8)

Multi-branch HR/Attendance/Payroll system, built against the approved SRS/BPD,
DB design, ERD, and API spec. **All 8 phases from the original roadmap are done.**

- `backend/` — Node.js + TypeScript + Express + Prisma (MySQL 8)
- `frontend/` — React + TypeScript + Vite
- `backend/docs/openapi.yaml` — full API contract (121 paths, 160 operations), also served live at `/docs/openapi.json`
- `backend/docs/SECURITY.md` — honest checklist against every API spec §23 requirement

## Quick start

```bash
# 1. Backend
cd backend
cp .env.example .env          # edit DATABASE_URL to point at your MySQL 8 instance
npm install
npx prisma migrate dev --name init
npm run seed                  # creates admin / ChangeMe123!
npm run dev                   # http://localhost:4000

# 1b. Backend worker (separate terminal — needed for imports/attendance/payroll/exports; requires Redis)
cd backend
npm run worker

# 2. Frontend (separate terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                   # http://localhost:5173
```

Open http://localhost:5173, log in with `admin` / `ChangeMe123!`.
API contract: http://localhost:4000/docs/openapi.json (or `.yaml`).

## What's built

- **Phase 1 — Foundation**: auth, RBAC, org master data.
- **Phase 2 — Employee**: full profile, documents (signed URLs), banking, transfer/status history, async CSV import.
- **Phase 3 — Attendance**: shifts, devices (secret-authenticated push endpoint, dedup), a real calculation engine
  (grace time, night-shift-crosses-midnight, holiday/weekly-off aware).
- **Phase 4 — Leave**: types, policies, balances (reserve→use→release bookkeeping), applications, attendance integration.
- **Phase 5 — Overtime**: policies, requests, a day-type (normal/weekend/holiday/night) calculation engine —
  every rule admin-configurable, including a shift-overlap rule (scheduled hours are never treated as premium OT).
- **Phase 6 — Payroll**: salary structures, payroll groups/periods/runs (draft→validate→approve→lock→reopen with
  audit), a calculation engine pulling attendance+leave+OT into net salary, loans/advances/bonuses, payslips.
- **Phase 7 — Reports/Dashboards**: 5 JSON reports + async CSV export, 5 dashboards — all branch-scope enforced server-side.
- **Phase 8 — ESS/Notifications/Hardening**: server-enforced self-service data scope, in-app notifications,
  audit log viewer, full OpenAPI 3.1 doc, security review (with one real gap found and fixed — CORS).

See `backend/PHASES.md` for the full phase-by-phase detail and every documented limitation.

## Important: verify in your own environment

This was built in a network-restricted sandbox that could reach npm/GitHub
but **not** Prisma's binary CDN, live MySQL, or Redis. Every phase was
verified as rigorously as the sandbox allowed:

- **Full TypeScript compilation + production build** of the frontend after
  every phase (clean, 0 errors, every time — including 7 real type-import
  issues caught and fixed in Phase 1).
- **A full cross-check of every Prisma delegate call against the actual
  schema models** — 65 unique delegates checked programmatically at the end,
  0 missing — because the un-generated Prisma client hides real field/model
  typos behind the same generic error as "not generated yet," so trusting
  `tsc` alone would have missed real bugs.
- **Real bugs found and fixed along the way**, not just theoretical risk:
  a snake_case/camelCase filter mismatch (Phase 1), a branch-scoping gap on
  the branches module itself (Phase 1), a broken `tsconfig.json` (Phase 2),
  a `jsonwebtoken` type error (Phase 2), a `str_replace` that accidentally
  deleted a function signature (Phase 8, caught immediately by re-typechecking),
  and a wide-open CORS policy (Phase 8 security review).
- **What could not be done here**: `prisma generate`/`migrate` against a
  live database, running the BullMQ workers against real Redis, or hitting
  a real device/browser. Treat the Quick Start above as the real first test.

## Design decisions made on your behalf (worth confirming)

- **ORM**: Prisma. **Auth**: JWT access + refresh, permissions/branch-scope/self-scope
  baked into the token at issue time. **Password hashing**: Argon2id.
  **Async jobs**: BullMQ + Redis (employee import, attendance processing,
  payroll runs, report exports all go through real queues + workers, not
  inline request handling).
- **No hardcoded business rules.** Every genuinely business-specific number
  (which days are the weekend, what counts as "night," OT/leave/payroll
  proration methods) is an admin-configurable database setting, not a
  guess baked into code — this was a deliberate mid-build correction (see
  PHASES.md) after an early pass hardcoded weekend/night detection.

## Important: verify in your own environment

This was built in a network-restricted sandbox that could reach npm/GitHub
but **not** Prisma's binary CDN (`binaries.prisma.sh`), so `prisma generate`
and `prisma migrate` have not been run against a live database. I did:

- A full manual review of `schema.prisma` (relation directions, compound
  unique-key names, field types against the DB design spec).
- A full TypeScript compile + production build of the **frontend**, which
  passed clean (`npm run build` succeeded, 0 errors) after fixing 7 real
  `verbatimModuleSyntax` type-import issues it caught.
- A logic review of the backend that caught and fixed two real bugs: a
  snake_case/camelCase mismatch in list-filtering, and a branch-scoping gap
  for the `branches` module itself.

What I could **not** do here: run `prisma generate` (backend won't compile
without the generated client types) or actually hit a MySQL database. Please
run the Quick Start steps above as your first real test — if TypeScript
errors surface after `prisma generate`, they'll most likely be minor field-name
mismatches between the Zod schemas and Prisma's generated types, which
`npx tsc --noEmit` will point to directly.

## Design decisions made on your behalf (worth confirming)

- **ORM**: Prisma (typed, migration-friendly, good fit for the effective-dated
  schema). Alternative would've been Knex/raw SQL for more control over the
  overlapping-date-range queries Phase 3+ will need — Prisma can still do
  this via `$queryRaw` when its query builder isn't expressive enough.
- **Auth**: JWT access + refresh, permissions/branch-scope baked into the
  access token at issue time (not re-queried per request). Token TTLs are
  15 min access / 30 day refresh — tune per your security policy.
- **Password hashing**: Argon2id (per API spec §23).
- **Async jobs**: BullMQ + Redis is installed but not yet wired up — first
  needed in Phase 3 (device sync, attendance processing).
