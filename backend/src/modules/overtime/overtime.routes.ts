import { Router } from 'express';
import { z } from 'zod';
import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../../config/prisma';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission, requireBranchAccess, restrictToSelf } from '../../middleware/auth';
import { ok, created } from '../../utils/response';
import { calculateOvertimeForRequest } from './overtimeEngine';
import { notifyUser, findUserIdForEmployee } from '../notifications/notify';

const router = Router();
router.use(authenticate);

const timeStr = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Expected HH:mm or HH:mm:ss');
function toTimeDate(t: string): Date {
  const [h, m, s] = t.split(':').map(Number);
  return new Date(Date.UTC(1970, 0, 1, h, m, s ?? 0));
}

function serialize(record: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(record)) {
    if (typeof v === 'bigint') out[k] = String(v);
    else if (v instanceof Decimal) out[k] = v.toString();
    else out[k] = v;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Policies
// ---------------------------------------------------------------------------

const policySchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  branch_id: z.string().transform((v) => BigInt(v)).optional(),
  employee_type_id: z.string().transform((v) => BigInt(v)).optional(),
  name: z.string().min(1).max(255),
  eligible: z.boolean().default(true),
  rate_type: z.enum(['MULTIPLIER', 'FIXED']).default('MULTIPLIER'),
  multiplier: z.number().default(1.5),
  fixed_hourly_rate: z.number().optional(),
  base_component_code: z.string().max(50).optional(),
  weekend_multiplier: z.number().default(2.0),
  holiday_multiplier: z.number().default(2.0),
  night_multiplier: z.number().default(1.5),
  night_start_time: timeStr.optional(),
  night_end_time: timeStr.optional(),
  rounding_minutes: z.number().int().default(0),
  max_daily_minutes: z.number().int().optional(),
  effective_from: z.string(),
  effective_to: z.string().optional(),
});

router.get(
  '/policies',
  requirePermission('overtime.view'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.company_id) where.companyId = BigInt(String(req.query.company_id));
    if (req.query.branch_id) where.branchId = BigInt(String(req.query.branch_id));
    const policies = await prisma.overtimePolicy.findMany({ where, orderBy: { id: 'asc' } });
    return ok(res, policies.map(serialize));
  })
);

router.post(
  '/policies',
  requirePermission('overtime.create'),
  asyncHandler(async (req, res) => {
    const input = policySchema.parse(req.body);
    const policy = await prisma.overtimePolicy.create({
      data: {
        companyId: input.company_id,
        branchId: input.branch_id,
        employeeTypeId: input.employee_type_id,
        name: input.name,
        eligible: input.eligible,
        rateType: input.rate_type,
        multiplier: new Decimal(input.multiplier),
        fixedHourlyRate: input.fixed_hourly_rate !== undefined ? new Decimal(input.fixed_hourly_rate) : undefined,
        baseComponentCode: input.base_component_code,
        weekendMultiplier: new Decimal(input.weekend_multiplier),
        holidayMultiplier: new Decimal(input.holiday_multiplier),
        nightMultiplier: new Decimal(input.night_multiplier),
        nightStartTime: input.night_start_time ? toTimeDate(input.night_start_time) : undefined,
        nightEndTime: input.night_end_time ? toTimeDate(input.night_end_time) : undefined,
        roundingMinutes: input.rounding_minutes,
        maxDailyMinutes: input.max_daily_minutes,
        effectiveFrom: new Date(input.effective_from),
        effectiveTo: input.effective_to ? new Date(input.effective_to) : undefined,
      },
    });
    return created(res, serialize(policy));
  })
);

router.put(
  '/policies/:id',
  requirePermission('overtime.edit'),
  asyncHandler(async (req, res) => {
    const input = policySchema.partial().parse(req.body);
    const data: any = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.eligible !== undefined) data.eligible = input.eligible;
    if (input.rate_type !== undefined) data.rateType = input.rate_type;
    if (input.multiplier !== undefined) data.multiplier = new Decimal(input.multiplier);
    if (input.fixed_hourly_rate !== undefined) data.fixedHourlyRate = new Decimal(input.fixed_hourly_rate);
    if (input.weekend_multiplier !== undefined) data.weekendMultiplier = new Decimal(input.weekend_multiplier);
    if (input.holiday_multiplier !== undefined) data.holidayMultiplier = new Decimal(input.holiday_multiplier);
    if (input.night_multiplier !== undefined) data.nightMultiplier = new Decimal(input.night_multiplier);
    if (input.night_start_time !== undefined) data.nightStartTime = toTimeDate(input.night_start_time);
    if (input.night_end_time !== undefined) data.nightEndTime = toTimeDate(input.night_end_time);
    if (input.rounding_minutes !== undefined) data.roundingMinutes = input.rounding_minutes;
    if (input.max_daily_minutes !== undefined) data.maxDailyMinutes = input.max_daily_minutes;
    if (input.effective_to !== undefined) data.effectiveTo = new Date(input.effective_to);

    const policy = await prisma.overtimePolicy.update({ where: { id: BigInt(req.params.id) }, data });
    return ok(res, serialize(policy), 'Updated');
  })
);

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

const requestSchema = z.object({
  employee_id: z.string().transform((v) => BigInt(v)),
  branch_id: z.string().transform((v) => BigInt(v)),
  ot_date: z.string(),
  start_datetime: z.string(),
  end_datetime: z.string(),
  reason: z.string().optional(),
});

router.post(
  '/requests',
  requirePermission('overtime.create'),
  asyncHandler(async (req, res) => {
    const input = requestSchema.parse(req.body);
    const start = new Date(input.start_datetime);
    const end = new Date(input.end_datetime);
    if (end <= start) throw Errors.badRequest('end_datetime must be after start_datetime');
    const requestedMinutes = Math.round((end.getTime() - start.getTime()) / 60000);

    const request = await prisma.overtimeRequest.create({
      data: {
        employeeId: input.employee_id,
        branchId: input.branch_id,
        otDate: new Date(input.ot_date),
        startDatetime: start,
        endDatetime: end,
        requestedMinutes,
        reason: input.reason,
        submittedBy: req.auth ? BigInt(req.auth.sub) : undefined,
      },
    });
    return created(res, serialize(request));
  })
);

router.get(
  '/requests',
  requirePermission('overtime.view'),
  requireBranchAccess('branch_id'),
  restrictToSelf('employee_id'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.employee_id) where.employeeId = BigInt(String(req.query.employee_id));
    if (req.query.branch_id) where.branchId = BigInt(String(req.query.branch_id));
    if (req.query.status) where.status = String(req.query.status);
    if (!req.auth!.branchIds.includes('*') && !where.branchId) {
      where.branchId = { in: req.auth!.branchIds.map((b) => BigInt(b)) };
    }

    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.page_size ?? '20'), 10)));

    const [items, total] = await Promise.all([
      prisma.overtimeRequest.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { submittedAt: 'desc' },
        include: { employee: { select: { fullName: true, employeeNo: true } } },
      }),
      prisma.overtimeRequest.count({ where }),
    ]);
    return ok(res, items.map(serialize), 'OK', { page, page_size: pageSize, total });
  })
);

router.get(
  '/requests/:id',
  requirePermission('overtime.view'),
  asyncHandler(async (req, res) => {
    const request = await prisma.overtimeRequest.findUnique({
      where: { id: BigInt(req.params.id) },
      include: { approvals: true, calculation: true },
    });
    if (!request) throw Errors.notFound('Overtime request not found');
    return ok(res, serialize(request));
  })
);

const decisionSchema = z.object({ comments: z.string().optional() });

router.post(
  '/requests/:id/approve',
  requirePermission('overtime.approve'),
  asyncHandler(async (req, res) => {
    const { comments } = decisionSchema.parse(req.body ?? {});
    const request = await prisma.overtimeRequest.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!request) throw Errors.notFound('Overtime request not found');
    if (request.status !== 'PENDING') throw Errors.conflict('Only pending requests can be approved');

    const [updated] = await prisma.$transaction([
      prisma.overtimeRequest.update({ where: { id: request.id }, data: { status: 'APPROVED' } }),
      prisma.overtimeApproval.create({
        data: { overtimeRequestId: request.id, approverUserId: req.auth ? BigInt(req.auth.sub) : undefined, action: 'APPROVE', comments },
      }),
    ]);
    const notifyUserId = await findUserIdForEmployee(request.employeeId);
    if (notifyUserId) {
      await notifyUser({
        userId: notifyUserId,
        type: 'overtime.approved',
        title: 'Overtime request approved',
        message: `Your overtime request for ${request.otDate.toISOString().slice(0, 10)} was approved.`,
        referenceType: 'overtime_request',
        referenceId: request.id,
      });
    }
    return ok(res, serialize(updated), 'Overtime approved');
  })
);

router.post(
  '/requests/:id/reject',
  requirePermission('overtime.reject'),
  asyncHandler(async (req, res) => {
    const { comments } = decisionSchema.parse(req.body ?? {});
    const request = await prisma.overtimeRequest.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!request) throw Errors.notFound('Overtime request not found');
    if (request.status !== 'PENDING') throw Errors.conflict('Only pending requests can be rejected');

    const [updated] = await prisma.$transaction([
      prisma.overtimeRequest.update({ where: { id: request.id }, data: { status: 'REJECTED' } }),
      prisma.overtimeApproval.create({
        data: { overtimeRequestId: request.id, approverUserId: req.auth ? BigInt(req.auth.sub) : undefined, action: 'REJECT', comments },
      }),
    ]);
    const notifyUserId = await findUserIdForEmployee(request.employeeId);
    if (notifyUserId) {
      await notifyUser({
        userId: notifyUserId,
        type: 'overtime.rejected',
        title: 'Overtime request rejected',
        message: `Your overtime request for ${request.otDate.toISOString().slice(0, 10)} was rejected.${comments ? ` Reason: ${comments}` : ''}`,
        referenceType: 'overtime_request',
        referenceId: request.id,
      });
    }
    return ok(res, serialize(updated), 'Overtime rejected');
  })
);

// ---------------------------------------------------------------------------
// Calculate / summary
// ---------------------------------------------------------------------------

router.post(
  '/calculate',
  requirePermission('overtime.process'),
  asyncHandler(async (req, res) => {
    const { request_id } = z.object({ request_id: z.string() }).parse(req.body);
    const calculation = await calculateOvertimeForRequest(BigInt(request_id));
    return ok(res, serialize(calculation), 'Overtime calculated');
  })
);

router.get(
  '/summary',
  requirePermission('overtime.view'),
  requireBranchAccess('branch_id'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.employee_id) where.employeeId = BigInt(String(req.query.employee_id));
    if (req.query.start_date || req.query.end_date) {
      where.otDate = {};
      if (req.query.start_date) where.otDate.gte = new Date(String(req.query.start_date));
      if (req.query.end_date) where.otDate.lte = new Date(String(req.query.end_date));
    }

    const calculations = await prisma.overtimeCalculation.findMany({
      where,
      include: { employee: { select: { fullName: true, employeeNo: true } } },
      orderBy: { otDate: 'desc' },
    });

    const totalMinutes = calculations.reduce((sum, c) => sum + c.approvedMinutes, 0);
    const totalAmount = calculations.reduce((sum, c) => sum.plus(c.calculatedAmount ?? new Decimal(0)), new Decimal(0));

    return ok(res, {
      totalMinutes,
      totalAmount: totalAmount.toString(),
      count: calculations.length,
      items: calculations.map(serialize),
    });
  })
);

export default router;
