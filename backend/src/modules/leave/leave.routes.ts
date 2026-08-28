import { Router } from 'express';
import { z } from 'zod';
import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../../config/prisma';
import { buildCrudRouter } from '../../utils/crudFactory';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission, restrictToSelf } from '../../middleware/auth';
import { ok, created } from '../../utils/response';
import { applyForLeave, approveLeave, rejectLeave, cancelLeave, adjustBalance, serializeLeave } from './leave.service';

// ---------------------------------------------------------------------------
// Leave types
// ---------------------------------------------------------------------------

const leaveTypeSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  paid_leave: z.boolean().default(true),
  allow_half_day: z.boolean().default(true),
  carry_forward: z.boolean().default(false),
  encashment_allowed: z.boolean().default(false),
  attachment_required: z.boolean().default(false),
  negative_balance_allowed: z.boolean().default(false),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const leaveTypesRouter: Router = buildCrudRouter({
  model: prisma.leaveType,
  permissionModule: 'leave',
  createSchema: leaveTypeSchema,
  updateSchema: leaveTypeSchema.partial(),
  branchScoped: false,
  filterFields: ['company_id'],
});

// ---------------------------------------------------------------------------
// Leave policies
// ---------------------------------------------------------------------------

const leavePolicySchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  branch_id: z.string().transform((v) => BigInt(v)).optional(),
  employee_type_id: z.string().transform((v) => BigInt(v)).optional(),
  leave_type_id: z.string().transform((v) => BigInt(v)),
  annual_entitlement: z.number(),
  accrual_method: z.string().max(50).optional(),
  accrual_frequency: z.string().max(50).optional(),
  carry_forward_limit: z.number().optional(),
  max_consecutive_days: z.number().int().optional(),
  min_notice_days: z.number().int().optional(),
  probation_allowed: z.boolean().default(false),
  count_holidays: z.boolean().default(false),
  count_weekly_off: z.boolean().default(false),
  effective_from: z.string(),
  effective_to: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const leavePoliciesRouter: Router = Router();
leavePoliciesRouter.use(authenticate);

leavePoliciesRouter.get(
  '/',
  requirePermission('leave.view'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.company_id) where.companyId = BigInt(String(req.query.company_id));
    if (req.query.leave_type_id) where.leaveTypeId = BigInt(String(req.query.leave_type_id));
    const policies = await prisma.leavePolicy.findMany({ where, orderBy: { id: 'asc' } });
    return ok(res, policies.map(serializeLeave));
  })
);

leavePoliciesRouter.post(
  '/',
  requirePermission('leave.create'),
  asyncHandler(async (req, res) => {
    const input = leavePolicySchema.parse(req.body);
    const policy = await prisma.leavePolicy.create({
      data: {
        companyId: input.company_id,
        branchId: input.branch_id,
        employeeTypeId: input.employee_type_id,
        leaveTypeId: input.leave_type_id,
        annualEntitlement: new Decimal(input.annual_entitlement),
        accrualMethod: input.accrual_method,
        accrualFrequency: input.accrual_frequency,
        carryForwardLimit: input.carry_forward_limit !== undefined ? new Decimal(input.carry_forward_limit) : undefined,
        maxConsecutiveDays: input.max_consecutive_days,
        minNoticeDays: input.min_notice_days,
        probationAllowed: input.probation_allowed,
        countHolidays: input.count_holidays,
        countWeeklyOff: input.count_weekly_off,
        effectiveFrom: new Date(input.effective_from),
        effectiveTo: input.effective_to ? new Date(input.effective_to) : undefined,
        status: input.status,
      },
    });
    return created(res, serializeLeave(policy));
  })
);

leavePoliciesRouter.put(
  '/:id',
  requirePermission('leave.edit'),
  asyncHandler(async (req, res) => {
    const input = leavePolicySchema.partial().parse(req.body);
    const data: any = {};
    if (input.annual_entitlement !== undefined) data.annualEntitlement = new Decimal(input.annual_entitlement);
    if (input.carry_forward_limit !== undefined) data.carryForwardLimit = new Decimal(input.carry_forward_limit);
    if (input.accrual_method !== undefined) data.accrualMethod = input.accrual_method;
    if (input.accrual_frequency !== undefined) data.accrualFrequency = input.accrual_frequency;
    if (input.max_consecutive_days !== undefined) data.maxConsecutiveDays = input.max_consecutive_days;
    if (input.min_notice_days !== undefined) data.minNoticeDays = input.min_notice_days;
    if (input.probation_allowed !== undefined) data.probationAllowed = input.probation_allowed;
    if (input.count_holidays !== undefined) data.countHolidays = input.count_holidays;
    if (input.count_weekly_off !== undefined) data.countWeeklyOff = input.count_weekly_off;
    if (input.effective_to !== undefined) data.effectiveTo = new Date(input.effective_to);
    if (input.status !== undefined) data.status = input.status;

    const policy = await prisma.leavePolicy.update({ where: { id: BigInt(req.params.id) }, data });
    return ok(res, serializeLeave(policy), 'Updated');
  })
);

// ---------------------------------------------------------------------------
// Leave balances — mounted at /employees/:id/leave-balances and /leave-balances/:id/adjust
// ---------------------------------------------------------------------------

export const employeeLeaveBalancesRouter: Router = Router({ mergeParams: true });
employeeLeaveBalancesRouter.use(authenticate);

employeeLeaveBalancesRouter.get(
  '/',
  requirePermission('leave.view'),
  asyncHandler(async (req, res) => {
    const balances = await prisma.leaveBalance.findMany({
      where: { employeeId: BigInt(req.params.id) },
      include: { leaveType: { select: { name: true, code: true } } },
      orderBy: { leaveYear: 'desc' },
    });
    return ok(res, balances.map(serializeLeave));
  })
);

export const leaveBalancesRouter: Router = Router();
leaveBalancesRouter.use(authenticate);

const adjustSchema = z.object({
  field: z.enum(['openingBalance', 'earned', 'adjusted', 'encashed', 'expired']),
  delta: z.number(),
  remarks: z.string().optional(),
});

leaveBalancesRouter.post(
  '/:id/adjust',
  requirePermission('leave.adjust'),
  asyncHandler(async (req, res) => {
    const input = adjustSchema.parse(req.body);
    const balance = await adjustBalance({
      balanceId: BigInt(req.params.id),
      field: input.field,
      delta: new Decimal(input.delta),
      remarks: input.remarks,
    });
    return ok(res, serializeLeave(balance), 'Balance adjusted');
  })
);

// ---------------------------------------------------------------------------
// Leave applications
// ---------------------------------------------------------------------------

export const employeeLeaveApplicationsRouter: Router = Router({ mergeParams: true });
employeeLeaveApplicationsRouter.use(authenticate);

const applySchema = z.object({
  leave_type_id: z.string().transform((v) => BigInt(v)),
  branch_id: z.string().transform((v) => BigInt(v)),
  start_date: z.string(),
  end_date: z.string(),
  start_portion: z.enum(['FULL', 'FIRST_HALF', 'SECOND_HALF']).default('FULL'),
  end_portion: z.enum(['FULL', 'FIRST_HALF', 'SECOND_HALF']).default('FULL'),
  reason: z.string().optional(),
  attachment_path: z.string().optional(),
});

employeeLeaveApplicationsRouter.post(
  '/',
  requirePermission('leave.create'),
  asyncHandler(async (req, res) => {
    const input = applySchema.parse(req.body);
    const application = await applyForLeave({
      employeeId: BigInt(req.params.id),
      branchId: input.branch_id,
      leaveTypeId: input.leave_type_id,
      startDate: new Date(input.start_date),
      endDate: new Date(input.end_date),
      startPortion: input.start_portion,
      endPortion: input.end_portion,
      reason: input.reason,
      attachmentPath: input.attachment_path,
    });
    return created(res, serializeLeave(application));
  })
);

export const leaveApplicationsRouter: Router = Router();
leaveApplicationsRouter.use(authenticate);

leaveApplicationsRouter.get(
  '/',
  requirePermission('leave.view'),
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
      prisma.leaveApplication.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { submittedAt: 'desc' },
        include: { employee: { select: { fullName: true, employeeNo: true } }, leaveType: { select: { name: true, code: true } } },
      }),
      prisma.leaveApplication.count({ where }),
    ]);
    return ok(res, items.map(serializeLeave), 'OK', { page, page_size: pageSize, total });
  })
);

leaveApplicationsRouter.get(
  '/:id',
  requirePermission('leave.view'),
  asyncHandler(async (req, res) => {
    const application = await prisma.leaveApplication.findUnique({
      where: { id: BigInt(req.params.id) },
      include: { approvals: true, leaveType: true },
    });
    if (!application) throw Errors.notFound('Leave application not found');
    return ok(res, serializeLeave(application));
  })
);

const decisionSchema = z.object({ comments: z.string().optional() });

leaveApplicationsRouter.post(
  '/:id/approve',
  requirePermission('leave.approve'),
  asyncHandler(async (req, res) => {
    const { comments } = decisionSchema.parse(req.body ?? {});
    const result = await approveLeave(BigInt(req.params.id), req.auth ? BigInt(req.auth.sub) : undefined, comments);
    return ok(res, serializeLeave(result), 'Leave approved');
  })
);

leaveApplicationsRouter.post(
  '/:id/reject',
  requirePermission('leave.reject'),
  asyncHandler(async (req, res) => {
    const { comments } = decisionSchema.parse(req.body ?? {});
    const result = await rejectLeave(BigInt(req.params.id), req.auth ? BigInt(req.auth.sub) : undefined, comments);
    return ok(res, serializeLeave(result), 'Leave rejected');
  })
);

leaveApplicationsRouter.post(
  '/:id/cancel',
  requirePermission('leave.cancel'),
  asyncHandler(async (req, res) => {
    const result = await cancelLeave(BigInt(req.params.id), req.auth ? BigInt(req.auth.sub) : undefined);
    return ok(res, serializeLeave(result), 'Leave cancelled');
  })
);
