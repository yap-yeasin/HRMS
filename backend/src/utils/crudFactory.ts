import { Router } from 'express';
import { ZodTypeAny } from 'zod';
import { prisma } from '../config/prisma';
import { asyncHandler, Errors } from '../middleware/errorHandler';
import { authenticate, requirePermission, requireBranchAccess } from '../middleware/auth';
import { ok, created } from '../utils/response';

interface CrudOptions {
  /** Prisma delegate name, e.g. prisma.branch, prisma.department */
  model: any;
  /** module_code used in permission checks, e.g. "branches" -> branches.view/create/edit */
  permissionModule: string;
  /** zod schema for create (full) */
  createSchema: ZodTypeAny;
  /** zod schema for update (partial) */
  updateSchema: ZodTypeAny;
  /** whether list/detail/write routes should enforce branch-scope via a `branchId` FK column */
  branchScoped?: boolean;
  /**
   * Set true when the model itself IS the branch entity (e.g. the `branches`
   * module) — scoping then filters on `id` against the caller's accessible
   * branch IDs instead of a `branchId` foreign key, since none exists.
   */
  isBranchEntity?: boolean;
  /** extra query filters supported (besides pagination) mapped to prisma where fields */
  filterFields?: string[];
}

// Serializes BigInt fields to strings for JSON (BigInt is not JSON-serializable natively).
function serialize(record: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(record)) {
    out[k] = typeof v === 'bigint' ? String(v) : v;
  }
  return out;
}

export function buildCrudRouter(opts: CrudOptions): Router {
  const router = Router();
  router.use(authenticate);
  const branchGuard = opts.branchScoped ? [requireBranchAccess('branch_id')] : [];

  router.get(
    '/',
    requirePermission(`${opts.permissionModule}.view`),
    asyncHandler(async (req, res) => {
      const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10));
      const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.page_size ?? '20'), 10)));

      const where: any = {};
      for (const field of opts.filterFields ?? []) {
        if (req.query[field] !== undefined) {
          const camelField = toCamel(field);
          where[camelField] = BigIntish(field, req.query[field] as string);
        }
      }
      // Branch scoping: non-ALL_COMPANY users only see rows in their accessible branches
      if (!req.auth!.branchIds.includes('*')) {
        const branchIds = req.auth!.branchIds.map((b) => BigInt(b));
        if (opts.isBranchEntity) where.id = { in: branchIds };
        else if (opts.branchScoped) where.branchId = { in: branchIds };
      }

      const [items, total] = await Promise.all([
        opts.model.findMany({ where, skip: (page - 1) * pageSize, take: pageSize, orderBy: { id: 'asc' } }),
        opts.model.count({ where }),
      ]);
      return ok(res, items.map(serialize), 'OK', { page, page_size: pageSize, total });
    })
  );

  router.post(
    '/',
    requirePermission(`${opts.permissionModule}.create`),
    ...branchGuard,
    asyncHandler(async (req, res) => {
      const input = opts.createSchema.parse(req.body);
      const record = await opts.model.create({ data: toDataKeys(input) });
      return created(res, serialize(record));
    })
  );

  router.get(
    '/:id',
    requirePermission(`${opts.permissionModule}.view`),
    asyncHandler(async (req, res) => {
      const record = await opts.model.findUnique({ where: { id: BigInt(req.params.id) } });
      if (!record) throw Errors.notFound('Record not found');
      if (!req.auth!.branchIds.includes('*')) {
        if (opts.isBranchEntity && !req.auth!.branchIds.includes(String(record.id))) {
          throw Errors.forbidden('No access to this branch');
        }
        if (opts.branchScoped && record.branchId && !req.auth!.branchIds.includes(String(record.branchId))) {
          throw Errors.forbidden('No access to this branch');
        }
      }
      return ok(res, serialize(record));
    })
  );

  router.put(
    '/:id',
    requirePermission(`${opts.permissionModule}.edit`),
    asyncHandler(async (req, res) => {
      const input = opts.updateSchema.parse(req.body);
      const record = await opts.model.update({ where: { id: BigInt(req.params.id) }, data: toDataKeys(input) });
      return ok(res, serialize(record), 'Updated');
    })
  );

  return router;
}

// Converts snake_case body/query keys (per API spec convention) to the
// camelCase keys Prisma expects, only where a 1:1 mapping is unambiguous.
function toCamel(key: string) {
  return key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

function toDataKeys(input: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    out[toCamel(k)] = v;
  }
  return out;
}

function BigIntish(field: string, value: string) {
  return field.endsWith('_id') || field === 'id' ? BigInt(value) : value;
}
