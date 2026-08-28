# HRMS Frontend

React + TypeScript + Vite. Talks to the backend at `VITE_API_BASE_URL`
(`http://localhost:4000/api/v1` by default — see `.env`).

## What's implemented

- JWT auth flow: login, `/auth/me` on load, automatic access-token refresh
  on 401 (queued so concurrent requests don't trigger duplicate refreshes),
  logout with refresh-token revocation.
- Protected routing (`ProtectedRoute` + `AppShell` sidebar layout).
- **Every master-data module has a real add form**, not just a list view:
  Companies, Branches, Departments, Designations, Employee Types, Devices,
  Shifts, Users (with role checkboxes), Roles (create + a grouped
  permission editor). Simple ones share `SimpleCrudPage`; Shifts/Devices/
  Users/Roles are bespoke since their fields don't fit the generic shape.
- **Employees**: searchable list, create form, and a tabbed detail page
  (Overview, Documents, Banking, Leave, Payroll, History) with working
  transfer, status-change, document upload/download, salary structure
  setup, and leave application actions.
- **Attendance, Leave, Overtime, Payroll**: process/run triggers with job
  polling, approve/reject workflows, and (for Overtime) a request-creation
  form matching the pattern Leave already had.
- **Reports**: view any of the 5 report types inline, or export as CSV or
  PDF (async, with a signed download link once the job completes).
- **Notifications**: a bell in the top bar with unread count, dropdown,
  mark-read/mark-all-read.
- **Profile**: click your avatar (top right) to see your account, change
  your password, and — if you have `users.edit` — update your contact info.
- All dates render as `25-August-2026` (`src/utils/dateFormat.ts`) — never
  the browser's locale-default format.
- Design tokens in `src/styles/tokens.css` — a quiet slate/paper palette
  chosen for a tool used all day, not a marketing look.

## Setup

```bash
cp .env.example .env    # point VITE_API_BASE_URL at your running backend
npm install
npm run dev              # http://localhost:5173
```

Log in with the seeded admin account from the backend (`admin` / `ChangeMe123!`).

## Notes

- Tokens are stored in `localStorage` (`src/auth/tokenStorage.ts`) — fine for
  a standalone app like this; swap for httpOnly cookies later if you want to
  harden against XSS token theft.
- `hasPermission()` on `useAuth()` is wired but not yet used to hide nav
  items/buttons — worth doing once more than one role exists in practice.
  Note this is a UX nicety only: the backend already enforces permissions
  independently, so hiding a button is never a substitute for that.
- The Shifts add form covers the core fields (times, grace, break, OT
  threshold) but not every field the backend supports (early-out grace,
  half-day/absent thresholds, max OT) — usable now, extend the form if you
  need finer per-shift control.
- The Departments/Designations branch dropdown lists all branches regardless
  of the selected company — fine for single-company use, worth filtering by
  company once multi-company matters.
