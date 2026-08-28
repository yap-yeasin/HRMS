# HRMS — Working Notes for Claude Code

Multi-branch HR/Attendance/Payroll system. Backend: Node.js + TypeScript +
Express + Prisma (MySQL 8) + BullMQ/Redis. Frontend: React + TypeScript + Vite.

**Read `.claude/docs/HANDOFF.md` first** — it is the authoritative, up-to-date
project history: business requirements, architecture decisions, every bug
found/fixed, known limitations, and recommended next steps. This file only
adds day-to-day operating conventions; don't duplicate HANDOFF.md content
here — update HANDOFF.md instead when something in it goes stale.

Companion docs: `backend/PHASES.md` (phase-by-phase build log),
`backend/docs/SECURITY.md` (security checklist), `backend/docs/openapi.yaml`
(API contract, 121 paths / 160 operations).

## Status

All 8 originally-planned phases are built (see root `README.md`). **No
automated test suite exists anywhere** — this is the single highest-value
gap. Several business-critical numbers (OT multiplier, weekend days, night
window, payroll proration method) are architecturally supported but not yet
configured with real values — don't trust payroll/OT/attendance output
until an admin sets them.

## Conventions to follow when editing this codebase

- **No hardcoded business rules.** Every business-specific number (weekend
  days, night-shift window, grace time, OT multipliers, proration method)
  must be an admin-configurable DB setting, never a literal in code. This
  was violated once and explicitly corrected — see HANDOFF.md §7 bug #8.
- **Effective-dated tables** (policies, salary structures, branch/status
  history, shift assignments) — always query with
  `effective_from <= :date AND (effective_to IS NULL OR effective_to >= :date)`,
  never "current row only." When changing one, write a history row AND
  update the denormalized "current" field in the same transaction (see
  `employees.service.ts`).
- **Recompute, don't patch.** Attendance daily records, leave balance
  transactions, and payroll results are fully recalculated on each run, not
  incrementally patched — except once `locked`/`finalized`, which requires a
  sanctioned, audit-logged adjustment flow instead.
- **Authorization is baked into the JWT at login/refresh** (`permissions`,
  `branchIds`, `employeeId`/`isSelfOnly`). Don't re-query the DB for
  authorization inside route handlers — only for data. Backend enforcement
  is independent of the UI; never treat hiding a button as sufficient.
- **Async-job-worthy work goes through BullMQ**, not inline in a request
  handler (imports, attendance processing, payroll runs, exports). Pattern:
  route creates an `AsyncJob` row + queues job → `npm run worker` process
  picks it up → client polls for status. See `src/queue/`.
- **Private files** (documents, payslips) go through
  `src/utils/documentStorage.ts` with short-lived signed URLs — never serve
  via static middleware.
- Use `buildCrudRouter()` (`src/utils/crudFactory.ts`) for simple master-data
  CRUD; write a bespoke router when there's real business logic.
- Money fields are `Decimal`, never `Float`. IDs are `BigInt`. DB columns are
  snake_case (`@map()`), Prisma fields are camelCase.
- Dates render via `frontend/src/utils/dateFormat.ts` (`25-August-2026`
  house style) — never `.toLocaleDateString()`.
- Prisma schema gotchas (see HANDOFF.md §4.2): only `//` comments (no
  `/** */`), no `@default(now()) @db.Date` on MySQL, no `null` inside a
  compound-unique `where` (use `findFirst` + conditional `create`).

## After any non-trivial backend change

Re-typecheck before considering the change done:
```bash
cd backend && npx tsc --noEmit
```
(One past bug — HANDOFF.md §7 #6 — was a function signature accidentally
deleted by an edit, caught immediately by this discipline.) Frontend:
```bash
cd frontend && npm run build
```

## Running the app

Needs a live MySQL 8 + Redis instance to actually run (`npm run dev` +
`npm run worker` in `backend/`, `npm run dev` in `frontend/`) — don't start
these unless asked to; ask first if it's unclear whether the user wants the
stack running.
