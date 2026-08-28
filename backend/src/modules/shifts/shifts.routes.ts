import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { buildCrudRouter } from '../../utils/crudFactory';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission } from '../../middleware/auth';
import { ok, created } from '../../utils/response';

const timeStr = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Expected HH:mm or HH:mm:ss');

function toTimeDate(t: string): Date {
  const [h, m, s] = t.split(':').map(Number);
  return new Date(Date.UTC(1970, 0, 1, h, m, s ?? 0));
}

const shiftCreateSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  branch_id: z.string().transform((v) => BigInt(v)).optional(),
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  shift_type: z.string().max(50).optional(),
  start_time: timeStr,
  end_time: timeStr,
  break_minutes: z.number().int().min(0).default(0),
  grace_minutes: z.number().int().min(0).default(0),
  early_out_grace_minutes: z.number().int().min(0).default(0),
  minimum_working_minutes: z.number().int().min(0).default(0),
  half_day_minutes: z.number().int().min(0).default(0),
  absent_minutes: z.number().int().min(0).default(0),
  ot_threshold_minutes: z.number().int().min(0).default(0),
  max_ot_minutes: z.number().int().min(0).default(0),
  cross_day: z.boolean().default(false),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

const shiftRouter: Router = Router();
shiftRouter.use(authenticate);

shiftRouter.get(
  '/',
  requirePermission('shifts.view'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.company_id) where.companyId = BigInt(String(req.query.company_id));
    const shifts = await prisma.shift.findMany({ where, orderBy: { id: 'asc' } });
    return ok(res, shifts.map(serialize));
  })
);

shiftRouter.post(
  '/',
  requirePermission('shifts.create'),
  asyncHandler(async (req, res) => {
    const input = shiftCreateSchema.parse(req.body);
    const shift = await prisma.shift.create({
      data: {
        ...toCamelData(input),
        startTime: toTimeDate(input.start_time),
        endTime: toTimeDate(input.end_time),
      } as any,
    });
    return created(res, serialize(shift));
  })
);

shiftRouter.get(
  '/:id',
  requirePermission('shifts.view'),
  asyncHandler(async (req, res) => {
    const shift = await prisma.shift.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!shift) throw Errors.notFound('Shift not found');
    return ok(res, serialize(shift));
  })
);

shiftRouter.put(
  '/:id',
  requirePermission('shifts.edit'),
  asyncHandler(async (req, res) => {
    const input = shiftCreateSchema.partial().parse(req.body);
    const data: any = toCamelData(input);
    if (input.start_time) data.startTime = toTimeDate(input.start_time);
    if (input.end_time) data.endTime = toTimeDate(input.end_time);
    const shift = await prisma.shift.update({ where: { id: BigInt(req.params.id) }, data });
    return ok(res, serialize(shift), 'Updated');
  })
);

// ---------------------------------------------------------------------------
// Shift groups
// ---------------------------------------------------------------------------

const shiftGroupSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  branch_id: z.string().transform((v) => BigInt(v)).optional(),
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const shiftGroupsRouter: Router = buildCrudRouter({
  model: prisma.shiftGroup,
  permissionModule: 'shifts',
  createSchema: shiftGroupSchema,
  updateSchema: shiftGroupSchema.partial(),
  branchScoped: true,
  filterFields: ['company_id', 'branch_id'],
});

const shiftGroupItemSchema = z.object({
  day_of_week: z.number().int().min(1).max(7),
  shift_id: z.string().transform((v) => BigInt(v)),
  sequence_no: z.number().int().default(1),
  effective_from: z.string().optional(),
  effective_to: z.string().optional(),
});

shiftGroupsRouter.post(
  '/:id/items',
  requirePermission('shifts.edit'),
  asyncHandler(async (req, res) => {
    const input = shiftGroupItemSchema.parse(req.body);
    const item = await prisma.shiftGroupItem.create({
      data: {
        shiftGroupId: BigInt(req.params.id),
        dayOfWeek: input.day_of_week,
        shiftId: input.shift_id,
        sequenceNo: input.sequence_no,
        effectiveFrom: input.effective_from ? new Date(input.effective_from) : new Date(),
        effectiveTo: input.effective_to ? new Date(input.effective_to) : undefined,
      },
    });
    return created(res, serialize(item));
  })
);

// ---------------------------------------------------------------------------
// Employee shift assignments — mounted under /employees/:id/shift-assignments
// ---------------------------------------------------------------------------

const assignmentSchema = z.object({
  shift_id: z.string().transform((v) => BigInt(v)).optional(),
  shift_group_id: z.string().transform((v) => BigInt(v)).optional(),
  effective_from: z.string(),
  effective_to: z.string().optional(),
  source: z.string().max(50).optional(),
});

export const shiftAssignmentsRouter: Router = Router({ mergeParams: true });
shiftAssignmentsRouter.use(authenticate);

shiftAssignmentsRouter.post(
  '/',
  requirePermission('shifts.configure'),
  asyncHandler(async (req, res) => {
    const input = assignmentSchema.parse(req.body);
    if (!input.shift_id && !input.shift_group_id) throw Errors.badRequest('shift_id or shift_group_id is required');

    const assignment = await prisma.shiftAssignment.create({
      data: {
        employeeId: BigInt(req.params.id),
        shiftId: input.shift_id,
        shiftGroupId: input.shift_group_id,
        effectiveFrom: new Date(input.effective_from),
        effectiveTo: input.effective_to ? new Date(input.effective_to) : undefined,
        source: input.source ?? 'MANUAL',
      },
    });
    return created(res, serialize(assignment));
  })
);

shiftAssignmentsRouter.get(
  '/',
  requirePermission('shifts.view'),
  asyncHandler(async (req, res) => {
    const assignments = await prisma.shiftAssignment.findMany({
      where: { employeeId: BigInt(req.params.id) },
      orderBy: { effectiveFrom: 'desc' },
      include: { shift: true, shiftGroup: true },
    });
    return ok(res, assignments.map(serialize));
  })
);

function serialize(record: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(record)) out[k] = typeof v === 'bigint' ? String(v) : v;
  return out;
}

function toCamelData(input: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (k === 'start_time' || k === 'end_time') continue; // handled separately (needs Date conversion)
    out[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = v;
  }
  return out;
}

export default shiftRouter;
