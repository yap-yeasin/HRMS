# Build phases (per SRS §50)

- [x] **Phase 1 — Foundation**: auth (login/refresh/logout/me/change-password),
      roles, permissions, companies, branches (+ dependencies endpoint),
      departments, designations, employee types. Prisma schema includes the
      full DB design (all phases) so later phases won't require destructive
      migrations to core relationships.
- [x] **Phase 2 — Employee**: employee profile CRUD, documents (upload/list/download-via-signed-URL/delete),
      banking, dependents, education, branch transfer (writes history + updates current fields),
      status change (writes history + closes prior open row), history endpoint,
      async CSV import via BullMQ worker + job-status endpoint.
- [x] **Phase 3 — Attendance**: shifts (+ shift groups + employee assignments), holiday calendars,
      weekly-off policies, attendance policies, devices (CRUD + push endpoint at
      `/integrations/devices/:code/attendance` with device-secret auth + dedup),
      attendance calculation engine (grace time, night-shift-crosses-midnight,
      late/early-out/OT minutes, idempotent re-run), daily attendance, exceptions,
      regularization + approve/reject, finalize/unfinalize (audit-logged, elevated permission).
- [x] **Phase 4 — Leave**: leave types, leave policies, leave balances (+ manual adjustment),
      leave applications (apply/approve/reject/cancel with proper pending→used→released
      balance bookkeeping via `leave_balance_transactions`), and attendance integration —
      approving leave marks the covered dates `ON_LEAVE` in `attendance_daily`; cancelling
      an approved leave re-runs the calculation engine for those dates.
- [x] **Phase 5 — Overtime**: OT policies (with branch + employee-type override resolution,
      matching the same hierarchy used everywhere else), OT requests (submit/approve/reject),
      and an OT calculation engine that determines day-type (normal/weekend/holiday/night)
      and applies the matching multiplier — approving a request auto-triggers calculation
      in the frontend flow.
- [x] **Phase 6 — Payroll**: payroll groups/periods/runs (draft→validate→approve→lock,
      reopen requires a reason and is audit-logged, same pattern as attendance unfinalize),
      salary components/structures (effective-dated, closes out the prior structure
      automatically), a calculation engine that pulls together attendance days, approved
      leave (paid/unpaid split), and calculated overtime into gross→net salary, loans
      (with installment schedule generation) + salary advances + bonuses (CRUD, loan
      installments and bonuses wired into the calculation; advances wired by recovery
      month), and payslip generation (plain-text snapshot + signed download URL,
      matching the same private-document pattern from Phase 2).
- [x] **Phase 7 — Reports/Dashboards**: JSON report endpoints (employees, attendance,
      leave, overtime, payroll) with server-enforced branch scoping, async CSV export
      via BullMQ with a signed download URL (same private-storage pattern as documents
      and payslips), and five dashboards (super-admin, hr, attendance, payroll, employee
      self-service) — every dashboard query applies the caller's branch scope itself,
      never trusting a client-supplied branch filter.
- [x] **Phase 8 — ESS/Notifications/Hardening**: `SELF_ONLY` data-scope enforcement
      via `restrictToSelf()` middleware (server-side, not UI-hidden — applied to
      employee detail/list, leave applications, overtime requests, payslips),
      an example `EMPLOYEE_SELF_SERVICE` role in the seed, in-app notifications
      (wired into leave/OT approve-reject and payslip generation) with a
      frontend bell + dropdown, an audit log viewer, a genuinely complete
      OpenAPI 3.1 document (121 paths / 160 operations, served live at
      `GET /docs/openapi.json` and `/docs/openapi.yaml`), and a security
      review against every item in API spec §23 (`docs/SECURITY.md`) — which
      caught and fixed a real gap (CORS was wide-open with no way to restrict
      it; now configurable via `CORS_ALLOWED_ORIGINS`).

## All 8 phases are now complete. What to do next

1. **Run it for real.** Every phase in this build was verified by manual
   schema cross-checking and TypeScript compilation, but this sandbox never
   had a live MySQL or Redis instance. Follow the root `README.md` Quick
   Start — `npx prisma migrate dev` is the first genuine end-to-end test.
2. **Read `docs/SECURITY.md` and `docs/openapi.yaml`** before any
   non-local deployment — the security doc is an honest checklist, not a
   clean bill of health (credential rotation and exhaustive audit-log
   coverage are real, named gaps).
3. **Work through the "Known limitations" sections above**, roughly in this
   priority order: (a) attendance policy resolution / multi-punch handling,
   (b) leave period-boundary clipping in payroll, (c) formula-type salary
   components, (d) XLSX/PDF report exports if needed, (e) extend audit
   logging coverage per the SECURITY.md table.
4. **Confirm the pending business decisions from SRS §53** — this build
   made every genuinely business-specific number (OT multipliers, weekend
   days, night windows, payroll proration method) an admin-configurable
   setting rather than a guess, but someone still has to actually set them
   correctly for your organization before payroll numbers are trustworthy.

## Known limitations in Phase 7 (Reports/Dashboards)

- **CSV and PDF export are both implemented; XLSX is not.** JSON is already
  available directly via the GET report endpoints. PDF export uses `pdfkit`
  (`src/utils/pdfTable.ts`) — a real, tested tabular renderer (verified by
  actually running it and checking the output is a structurally valid PDF,
  not just typechecked), landscape A4, auto-paginating. It's a basic table,
  not a styled/branded report — no logos, grouped sections, or custom
  layout. If you need spreadsheet formatting (formulas, multiple sheets),
  add `exceljs` for XLSX separately; that's a different tool from pdfkit.
- **Report queries cap at 5,000 rows** (`take: 5000` in `reports.service.ts`)
  as a safety net against an unbounded query — fine for CSV export of a
  branch's worth of data, but a company with very large datasets querying
  an unfiltered date range will silently get truncated results rather than
  an error. Worth turning into a hard error with a "narrow your date range"
  message before this scales further.
- **Overtime report scoping filters in application code, not the SQL
  query** (`getOvertimeReport` fetches then `.filter()`s by branch) since
  overtime doesn't have its own branch column — it's derived from the
  employee's current branch. Correct, but less efficient than a proper
  join; fine at current scale, revisit if overtime volume grows.

## Known limitations in Phase 6 (Payroll)

Every proration/deduction method is genuinely admin-configurable (see the
`PayrollPolicy` model doc comment) — nothing here repeats the hardcoding
mistake from the original Phase 5 pass. What's still incomplete:

- **Statutory tax is hardcoded to zero, on purpose.** No tax calculation
  exists anywhere in this codebase — it's explicitly out of scope per SRS §53
  until the client confirms the actual formula. `taxDeduction` is a real
  column that's always 0 until that's built, not a bug.
- **Percentage/formula-based salary components are only partially handled.**
  `SalaryStructureDetail.percentage` resolves against gross salary in the
  component breakdown, but `SalaryStructureDetail.formulaOverride` and
  `SalaryComponent.formula` (the FORMULA calculation type) aren't evaluated
  at all — only FIXED and PERCENTAGE actually compute a number. Needed
  before this handles anything beyond flat allowances.
- **Leave days spanning a payroll period boundary aren't clipped to the
  period.** `getLeaveDaysForPeriod` attributes a leave application's full
  `totalDays` to any period it overlaps, rather than splitting the count at
  the period boundary. Fine for leave that starts/ends within one period
  (the common case); will double-count or misattribute days for leave that
  spans two payroll periods.
- **`WORKING_DAYS` proration treats holidays as still "working"** — only
  weekly-off days shrink the denominator, not holidays. This is a
  deliberate modeling choice (documented in `payrollEngine.ts`), not an
  oversight, but confirm it matches the client's actual expectation.
- Same "logic-reviewed and schema-cross-checked, not run against a live
  database" caveat as every other phase — this one especially deserves a
  real test run before trusting it with real salaries, given how many
  modules it pulls together.

## Notes for whoever picks up the next phase
- Auth issues a JWT with `permissions: string[]` (module.action codes) and
  `branchIds: string[]` (or `["*"]` for ALL_COMPANY scope) baked in at login/refresh
  time — don't re-query the DB for authorization inside route handlers, only
  for data lookups.
- Use `buildCrudRouter()` (`src/utils/crudFactory.ts`) for straightforward
  master-data CRUD; write bespoke routers (like `auth`, `roles`, `branches`,
  `employees`) when there's non-trivial business logic (workflow, calculations,
  file upload, etc).
- Every new async-job-worthy action (device sync, bulk import, attendance
  processing, payroll run, exports) should go through BullMQ, not run inline
  in the request handler — see `src/queue/` for the pattern established in
  Phase 2 (queue definition, worker, `AsyncJob` DB row for status polling
  even from a separate process). Run workers with `npm run worker`, separate
  from `npm run dev`.
- Effective-dated tables (policies, salary structures, branch history, shift
  assignments) must be queried with `effective_from <= :date AND
  (effective_to IS NULL OR effective_to >= :date)` — never just "current row."
  See `employees.service.ts` (`transferEmployee`, `changeEmployeeStatus`) for
  the pattern: write a history row AND update the denormalized "current"
  field, in the same transaction.
- Private files (documents, and later payslips) go through
  `src/utils/documentStorage.ts` — never serve them via static middleware.
  Every read is a short-lived signed URL (5 min TTL). Swap the local-disk
  implementation for S3/GCS later without touching route code.
- Requires `REDIS_URL` (BullMQ) — Redis wasn't available in the sandbox this
  was built in, so the import worker is code-reviewed but not run end-to-end.
  Test this first when you pick up Phase 3, since attendance/payroll lean on
  the same queue pattern much more heavily.

## Known limitations in the Phase 3 attendance engine (fix before production use)

- **`attendance_policies` (the branch/company-level policy table) isn't
  consulted at all** — the engine currently reads grace/threshold minutes
  directly off the `shifts` row only. This matches the API spec's shift
  fields, but if you want branch-level policy to apply to shifts that don't
  set their own overrides, add the resolution step (shift value if non-null,
  else effective-dated `attendance_policies` row for the employee's branch).
- **Raw-log-to-shift matching is a simple first/last punch within a time
  window**, not a proper punch-pairing algorithm. This is fine for a single
  in/single out shift (the common case) but will misbehave for multi-punch
  scenarios (e.g. lunch break punches) if `multiple_punches_allowed` policy
  logic isn't layered on top — flagged as a real gap, not just a nice-to-have.
- The device push endpoint and attendance-processing worker are code-reviewed
  but **not run against a live device or Redis instance** — same sandbox
  limitation as Phase 2's import worker. Test the full loop (push a punch →
  process → check `attendance_daily`) as your first real validation step.

### Update: holiday/weekly-off are now wired into the attendance engine

`calculateAttendanceForEmployeeDate` now checks the employee's holiday
calendar and the branch's `weekly_off_policies` (via the shared resolver
in `shared/calendarResolution.ts`) *before* running punch-matching. If the
date is a holiday/weekly-off day and the employee has no punches, the day
is marked `HOLIDAY`/`WEEKLY_OFF` — not `ABSENT`. If they punched in anyway
(e.g. essential staff called in), the normal shift-based calculation still
runs so they're credited properly; the OT engine is what applies the
holiday/weekend premium for that work.

Also fixed: re-running attendance processing (e.g. after correcting a punch
elsewhere in the period) no longer silently overwrites a day that leave
approval already marked `ON_LEAVE` — the engine now checks for that status
the same way it already checked `locked`.

## Known limitations in Phase 4 (Leave)

- **Payroll-impact flagging is set up but not consumed yet.** `leave_types.paidLeave`
  exists and approving leave marks `attendance_daily.status = ON_LEAVE`, but
  the actual "paid leave → full salary, unpaid leave → deduction" logic
  (API spec §12 / §25 acceptance criteria) is real Phase 6 payroll work —
  don't assume it's done just because the leave type has a `paidLeave` flag.
- **`min_notice_days` and `max_consecutive_days` on `leave_policies` aren't
  enforced yet** — the policy CRUD exists, `applyForLeave` doesn't look it up.
  Worth adding before this goes to real HR use, since these are exactly the
  kind of rule people expect the system to catch automatically.
- Leave application approve/reject/cancel — like the rest of this build — is
  logic-reviewed and cross-checked against the schema, but not run against a
  live database yet.

### Update: leave day-counting now honors `count_holidays`/`count_weekly_off`

The original Phase 4 pass counted every calendar day in a leave request,
ignoring the `countHolidays`/`countWeeklyOff` flags that already existed on
`leave_policies`. Fixed: `applyForLeave` now resolves the applicable policy
(same branch/employee-type override hierarchy used everywhere else) and
`countLeaveDays` walks the date range day-by-day, excluding holiday and
weekly-off days unless the policy says to count them. Both flags default to
"don't count" (matching the schema's own column defaults) when no policy is
configured. This reuses the same `resolveWeeklyOffDays`/`resolveIsHoliday`
helpers the overtime engine uses (now in `shared/calendarResolution.ts`),
so weekend/holiday resolution can't drift between the two modules.

## Known limitations in Phase 5 (Overtime)

- **`calculatedAmount` only populates when the policy uses `rate_type: FIXED`
  with a `fixed_hourly_rate` set.** `MULTIPLIER`-type policies (rate derived
  from the employee's base salary component) can't resolve an amount until
  `salary_structures` exists — that's Phase 6. The calculation still records
  eligible/approved minutes and the day-type/multiplier that *would* apply,
  so nothing is lost, it's just not monetized yet.
- Same "logic-reviewed, not run against a live DB" caveat as every other
  phase in this build.

### Update: day-type detection is now fully admin-configurable (no hardcoded rules)

The original Phase 5 pass hardcoded Friday/Saturday as "weekend" and a
22:00–06:00 window as "night." That's been replaced:

- **Weekend detection** resolves the employee's branch (falling back to a
  company-wide policy) against `weekly_off_policies.off_days_json` — set via
  the new **Weekly Off Policies** admin page (checkboxes, no assumptions).
- **Night window** is two `TIME` fields (`night_start_time`/`night_end_time`)
  on `overtime_policies`, set via the new **Overtime Policies** admin page.
  If left unconfigured, night classification simply never triggers — the
  system doesn't guess a default.
- **Shift-overlap rule**: if the requested OT time overlaps the employee's
  own assigned shift for that date (via `shift_assignments`, same
  effective-dated resolution the attendance engine uses), it always
  classifies as `NORMAL` regardless of weekend/holiday/night settings — a
  rostered night-shift or weekend-rotation worker's *scheduled* hours are
  never treated as premium OT just because the calendar day is a
  configured off-day.

This logic lives in `overtimeEngine.ts` → `determineDayType()`, and reuses
`resolveShiftForEmployeeDate`/`combineDateAndTime` (now exported) from the
attendance engine rather than duplicating shift-window math.
