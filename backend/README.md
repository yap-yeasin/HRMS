# HRMS Backend (Phase 1 — Foundation)

Node.js + TypeScript + Express + Prisma (MySQL 8).

## What's implemented

- **Phase 1**: Auth (login/refresh/logout/me/change-password), RBAC (users, roles, permissions), org master data
  (companies, branches, departments, designations, employee types) — all via a shared CRUD factory.
- **Phase 2**: Employee module — profile CRUD, documents (upload/list/download via signed URL/delete),
  bank accounts, dependents, education, branch transfer, employment-status change (both write
  effective-dated history), history endpoint, async CSV bulk import via BullMQ worker.
- Response envelope, error handling, and HTTP codes match `HRMS_API_Specification_v1.0.md` §2.
- Branch/data-scope enforcement via JWT `branchIds` claim + `requireBranchAccess` middleware.
- Private document storage with short-lived signed download URLs (never served statically).
- Full DB schema from the approved DB design spec is in `prisma/schema.prisma`.

## Setup

```bash
cp .env.example .env        # then edit DATABASE_URL, JWT secrets
npm install
npx prisma migrate dev --name init   # creates the MySQL schema
npm run seed                          # permission catalog, Super Admin role/user, demo company+branch
npm run dev                           # starts API on http://localhost:4000
npm run worker                        # separate terminal — starts the async job worker(s); requires Redis
```

Default login after seeding: `admin` / `ChangeMe123!` — **change this immediately**
in any real environment; it's for local development only.

> This scaffold was built in a network-restricted sandbox that couldn't reach
> Prisma's binary CDN, so `prisma generate`/`migrate` have not been run against
> a live database yet. Run the setup steps above in your own environment — if
> anything doesn't compile, it's most likely a Prisma client type mismatch,
> which `npx tsc --noEmit` after `prisma generate` will catch immediately.

## Try it

```bash
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"ChangeMe123!"}'

# copy the accessToken from the response, then:
curl http://localhost:4000/api/v1/companies \
  -H "Authorization: Bearer <accessToken>"
```

## Project layout

```
src/
  config/        env, prisma client singleton
  middleware/     authenticate, requirePermission, requireBranchAccess, error handler
  modules/        one folder per domain module (routes + service + zod schema)
  utils/          response envelope, JWT helpers, CRUD factory
  routes/         mounts all module routers under /api/v1
prisma/
  schema.prisma   full DB design (all phases)
  seed.ts         permission catalog + Super Admin bootstrap
```

See `PHASES.md` for what's next.
