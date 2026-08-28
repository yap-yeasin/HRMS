import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { buildCrudRouter } from '../../utils/crudFactory';
import { authenticate, requirePermission } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { created, ok } from '../../utils/response';

function serialize(record: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(record)) out[k] = typeof v === 'bigint' ? String(v) : v;
  return out;
}

// ---------------------------------------------------------------------------
// Holiday calendars
// ---------------------------------------------------------------------------

const holidayCalendarSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  branch_id: z.string().transform((v) => BigInt(v)).optional(),
  name: z.string().min(1).max(255),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const holidayCalendarsRouter: Router = buildCrudRouter({
  model: prisma.holidayCalendar,
  permissionModule: 'shifts', // calendars are attendance-engine inputs, same permission family as shifts
  createSchema: holidayCalendarSchema,
  updateSchema: holidayCalendarSchema.partial(),
  branchScoped: true,
  filterFields: ['company_id', 'branch_id'],
});

const holidaySchema = z.object({
  holiday_date: z.string(),
  name: z.string().min(1).max(255),
  holiday_type: z.string().max(50).optional(),
  paid: z.boolean().default(true),
  optional_flag: z.boolean().default(false),
  applicable_employee_type_id: z.string().transform((v) => BigInt(v)).optional(),
  remarks: z.string().optional(),
});

holidayCalendarsRouter.post(
  '/:id/holidays',
  authenticate,
  requirePermission('shifts.edit'),
  asyncHandler(async (req, res) => {
    const input = holidaySchema.parse(req.body);
    const holiday = await prisma.holiday.create({
      data: {
        holidayCalendarId: BigInt(req.params.id),
        holidayDate: new Date(input.holiday_date),
        name: input.name,
        holidayType: input.holiday_type,
        paid: input.paid,
        optionalFlag: input.optional_flag,
        applicableEmployeeTypeId: input.applicable_employee_type_id,
        remarks: input.remarks,
      },
    });
    return created(res, serialize(holiday));
  })
);

holidayCalendarsRouter.get(
  '/:id/holidays',
  authenticate,
  requirePermission('shifts.view'),
  asyncHandler(async (req, res) => {
    const holidays = await prisma.holiday.findMany({
      where: { holidayCalendarId: BigInt(req.params.id) },
      orderBy: { holidayDate: 'asc' },
    });
    return ok(res, holidays.map(serialize));
  })
);

// ---------------------------------------------------------------------------
// Weekly-off policies
// ---------------------------------------------------------------------------

const weeklyOffSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  branch_id: z.string().transform((v) => BigInt(v)).optional(),
  name: z.string().min(1).max(255),
  off_days_json: z.array(z.number().int().min(1).max(7)),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const weeklyOffPoliciesRouter: Router = buildCrudRouter({
  model: prisma.weeklyOffPolicy,
  permissionModule: 'shifts',
  createSchema: weeklyOffSchema,
  updateSchema: weeklyOffSchema.partial(),
  branchScoped: true,
  filterFields: ['company_id', 'branch_id'],
});

// ---------------------------------------------------------------------------
// Attendance policies
// ---------------------------------------------------------------------------

const attendancePolicySchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  branch_id: z.string().transform((v) => BigInt(v)).optional(),
  name: z.string().min(1).max(255),
  grace_minutes: z.number().int().min(0).default(0),
  early_out_grace_minutes: z.number().int().min(0).default(0),
  minimum_working_minutes: z.number().int().min(0).default(0),
  half_day_minutes: z.number().int().min(0).default(0),
  absent_minutes: z.number().int().min(0).default(0),
  ot_threshold_minutes: z.number().int().min(0).default(0),
  max_ot_minutes: z.number().int().min(0).default(0),
  late_deduction_enabled: z.boolean().default(false),
  ot_enabled: z.boolean().default(true),
  multiple_punches_allowed: z.boolean().default(true),
  missing_punch_requires_approval: z.boolean().default(true),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const attendancePoliciesRouter: Router = buildCrudRouter({
  model: prisma.attendancePolicy,
  permissionModule: 'attendance',
  createSchema: attendancePolicySchema,
  updateSchema: attendancePolicySchema.partial(),
  branchScoped: true,
  filterFields: ['company_id', 'branch_id'],
});
