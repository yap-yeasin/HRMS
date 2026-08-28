# Security review — HRMS API spec §23 checklist

Status of each requirement as actually implemented in this codebase, not
aspirational. "Done" means the code exists and was traced through; "Ops
concern" means it's outside application code (deployment/infra); "Gap" means
it's genuinely not done.

| Requirement | Status | Where / Note |
|---|---|---|
| HTTPS/TLS | Ops concern | Terminate TLS at the load balancer/reverse proxy in front of this API — not application code. |
| Argon2id/bcrypt password hashing | Done | `argon2.hash(..., { type: argon2.argon2id })` — auth, users, devices all use Argon2id. |
| Login rate limiting | Done | `express-rate-limit` on `POST /auth/login` only (20 req / 15 min) — see `app.ts`. Not applied to other auth endpoints (refresh, change-password); worth extending if brute-force on those becomes a concern. |
| Input validation | Done | Every route validates with Zod before touching the DB. No handler trusts raw `req.body`/`req.query`. |
| ORM/parameterized queries | Done | Prisma throughout — no raw SQL string concatenation anywhere in this codebase. |
| Private document storage | Done | `documentStorage.ts` — files live outside any statically-served directory. |
| Signed document URLs | Done | 5-minute-TTL JWT-signed download tokens for employee documents, payslips, and report exports — never a raw storage path. |
| Backend authorization | Done | `requirePermission()` on every route that needs it; verified against the seeded permission catalog (module.action codes). |
| Branch/data-scope enforcement | Done | `requireBranchAccess()` + JWT `branchIds` claim on every branch-scoped list/write; `restrictToSelf()` (Phase 8) additionally enforces `SELF_ONLY` scope server-side for ESS users, not just hidden in the UI. |
| Audit logging for sensitive changes | Partial | Real, but not exhaustive. Logged: attendance unfinalize, payroll run reopen, role permission changes, user disable/password-reset, employee transfer/status-change. Not yet logged: employee document delete, salary structure changes, loan/advance approval, device secret rotation. Extending `writeAuditLog()` calls to these is mechanical — the helper and pattern already exist, just not applied everywhere sensitive. |
| Encrypted device credentials/secrets | Done | Device secrets are Argon2id-hashed at creation, never returned in any response (`devices.routes.ts` explicitly strips `deviceSecretHash` from every serialized response). |
| Credential rotation | Gap | No rotation mechanism for JWT signing secrets or device secrets exists. This is genuinely unbuilt, not just undocumented — treat rotating `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` as a manual ops procedure (requires invalidating all sessions) until a proper key-rotation scheme is built. |
| No raw passwords/device secrets in logs | Done | Morgan logs method/path/status/timing only (`dev`/`combined` formats) — request bodies are never logged. Verified no `console.log` of `req.body` anywhere in sensitive routes. |

## Additional hardening actually present (not in the spec's explicit list, but worth noting)

- **Helmet** middleware sets standard security headers (`app.ts`).
- **CORS defaults to reflecting any origin in dev, but is now configurable**
  via `CORS_ALLOWED_ORIGINS` (comma-separated) — set this to your actual
  frontend origin(s) before any non-local deployment. Previously this was
  wide-open with no way to restrict it; fixed as part of this security pass.
- **Refresh tokens are hashed before storage** (SHA-256) and individually
  revocable — a stolen DB dump doesn't hand over usable refresh tokens, and
  password reset revokes all of a user's existing sessions.
- **Prisma's `$transaction`** wraps every multi-step write that needs
  atomicity (leave balance changes, payroll run status transitions, employee
  transfer/status history) — no partial-write states from a crash mid-operation.

## What was NOT done (and why)

- **No automated security test suite** (dependency vulnerability scanning,
  penetration testing, fuzzing). Given the sandbox constraints throughout
  this build (no live DB, no live Redis), there was no way to run dynamic
  security testing against a running instance — only static code review.
  Run `npm audit` and a real penetration test before production use.
- **No secrets management integration** (Vault, AWS Secrets Manager, etc.) —
  secrets are read from `.env` via `dotenv`, fine for development but should
  be replaced with a real secrets manager in production.
