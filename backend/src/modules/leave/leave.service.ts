import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../../config/prisma';
import { Errors } from '../../middleware/errorHandler';
import { calculateAttendanceForEmployeeDate } from '../attendance/attendanceEngine';
import { resolveWeeklyOffDays, resolveIsHoliday } from '../shared/calendarResolution';
import { notifyUser, findUserIdForEmployee } from '../notifications/notify';

/**
 * Resolves the most specific effective-dated leave policy for an employee:
 * employee-type + branch specific first, then branch-only, then
 * company-wide. Same override hierarchy used everywhere else in this
 * codebase. Falls back to a "count nothing extra" default (countHolidays:
 * false, countWeeklyOff: false — same as the schema's own column defaults)
 * when no policy has been configured, rather than guessing.
 */
async function resolveLeavePolicy(companyId: bigint, branchId: bigint, employeeTypeId: bigint | null, leaveTypeId: bigint, date: Date) {
  const candidates = await prisma.leavePolicy.findMany({
    where: {
      companyId,
      leaveTypeId,
      effectiveFrom: { lte: date },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }],
    },
  });

  const scored = candidates
    .map((p) => {
      let score = 0;
      if (p.branchId === branchId) score += 2;
      else if (p.branchId !== null) return null;
      if (employeeTypeId && p.employeeTypeId === employeeTypeId) score += 1;
      else if (p.employeeTypeId !== null) return null;
      return { policy: p, score };
    })
    .filter((x): x is { policy: (typeof candidates)[number]; score: number } => x !== null)
    .sort((a, b) => b.score - a.score);

  return scored[0]?.policy ?? null;
}

/**
 * Counts leave days between start/end inclusive, applying half-day portions
 * on the first/last day only, and — per the applicable leave policy's
 * `count_holidays`/`count_weekly_off` flags — excluding holiday and
 * weekly-off days from the count unless the policy explicitly says to
 * count them. Both flags default to false (don't count) when no policy is
 * configured, matching the schema's own column defaults rather than
 * guessing a different behavior.
 *
 * Weekly-off/holiday resolution is shared with the overtime engine (see
 * shared/calendarResolution.ts) so both stay consistent as admin settings
 * change, instead of drifting apart with separately-hardcoded logic.
 */
async function countLeaveDays(
  companyId: bigint,
  branchId: bigint,
  employeeDefaultCalendarId: bigint | null,
  startDate: Date,
  endDate: Date,
  startPortion: string,
  endPortion: string,
  countHolidays: boolean,
  countWeeklyOff: boolean
): Promise<Decimal> {
  const msPerDay = 24 * 60 * 60 * 1000;
  const dayCount = Math.round((endDate.getTime() - startDate.getTime()) / msPerDay) + 1;
  if (dayCount <= 0) throw Errors.badRequest('end_date must be on or after start_date');

  const offDays = countWeeklyOff ? [] : await resolveWeeklyOffDays(companyId, branchId);

  let total = new Decimal(0);
  for (let i = 0; i < dayCount; i++) {
    const date = new Date(startDate.getTime() + i * msPerDay);
    const dayOfWeek = date.getUTCDay() + 1; // 1=Sunday..7=Saturday, matching weekly_off_policies convention

    if (!countWeeklyOff && offDays.includes(dayOfWeek)) continue;
    if (!countHolidays && (await resolveIsHoliday(employeeDefaultCalendarId, branchId, date))) continue;

    const isFirstDay = i === 0;
    const isLastDay = i === dayCount - 1;
    let dayValue = new Decimal(1);
    if (isFirstDay && isLastDay) {
      // Single-day request: either portion marked non-FULL makes it a half
      // day — don't subtract 0.5 twice just because both fields were sent.
      if (startPortion !== 'FULL' || endPortion !== 'FULL') dayValue = new Decimal(0.5);
    } else {
      if (isFirstDay && startPortion !== 'FULL') dayValue = dayValue.minus(0.5);
      if (isLastDay && endPortion !== 'FULL') dayValue = dayValue.minus(0.5);
    }
    total = total.plus(dayValue.lessThan(0) ? 0 : dayValue);
  }

  return total;
}

async function getOrCreateBalance(employeeId: bigint, leaveTypeId: bigint, leaveYear: number) {
  const existing = await prisma.leaveBalance.findUnique({
    where: { employeeId_leaveTypeId_leaveYear: { employeeId, leaveTypeId, leaveYear } },
  });
  if (existing) return existing;

  return prisma.leaveBalance.create({
    data: { employeeId, leaveTypeId, leaveYear, openingBalance: 0, closingBalance: 0 },
  });
}

function recomputeClosing(balance: {
  openingBalance: Decimal;
  earned: Decimal;
  used: Decimal;
  adjusted: Decimal;
  encashed: Decimal;
  expired: Decimal;
}): Decimal {
  return balance.openingBalance
    .plus(balance.earned)
    .plus(balance.adjusted)
    .minus(balance.used)
    .minus(balance.encashed)
    .minus(balance.expired);
}

export async function applyForLeave(input: {
  employeeId: bigint;
  branchId: bigint;
  leaveTypeId: bigint;
  startDate: Date;
  endDate: Date;
  startPortion: string;
  endPortion: string;
  reason?: string;
  attachmentPath?: string;
}) {
  const [leaveType, employee] = await Promise.all([
    prisma.leaveType.findUnique({ where: { id: input.leaveTypeId } }),
    prisma.employee.findUnique({ where: { id: input.employeeId } }),
  ]);
  if (!leaveType) throw Errors.notFound('Leave type not found');
  if (!employee) throw Errors.notFound('Employee not found');
  if (!leaveType.allowHalfDay && (input.startPortion !== 'FULL' || input.endPortion !== 'FULL')) {
    throw Errors.badRequest(`${leaveType.name} does not allow half-day leave`);
  }

  const policy = await resolveLeavePolicy(employee.companyId, input.branchId, employee.currentEmployeeTypeId, input.leaveTypeId, input.startDate);

  const totalDays = await countLeaveDays(
    employee.companyId,
    input.branchId,
    employee.defaultHolidayCalendarId,
    input.startDate,
    input.endDate,
    input.startPortion,
    input.endPortion,
    policy?.countHolidays ?? false,
    policy?.countWeeklyOff ?? false
  );
  if (totalDays.lessThanOrEqualTo(0)) {
    throw Errors.badRequest('The selected date range contains no countable leave days (all days fall on holidays/weekly-off, which this policy excludes)');
  }

  const leaveYear = input.startDate.getUTCFullYear();

  return prisma.$transaction(async (tx) => {
    const balance = await tx.leaveBalance.upsert({
      where: { employeeId_leaveTypeId_leaveYear: { employeeId: input.employeeId, leaveTypeId: input.leaveTypeId, leaveYear } },
      update: {},
      create: { employeeId: input.employeeId, leaveTypeId: input.leaveTypeId, leaveYear, openingBalance: 0, closingBalance: 0 },
    });

    if (!leaveType.negativeBalanceAllowed) {
      const available = recomputeClosing(balance).minus(balance.pending);
      if (available.lessThan(totalDays)) {
        throw Errors.badRequest(
          `Insufficient leave balance: ${available.toString()} days available, ${totalDays.toString()} requested`
        );
      }
    }

    const application = await tx.leaveApplication.create({
      data: {
        employeeId: input.employeeId,
        branchId: input.branchId,
        leaveTypeId: input.leaveTypeId,
        startDate: input.startDate,
        endDate: input.endDate,
        startPortion: input.startPortion as any,
        endPortion: input.endPortion as any,
        totalDays,
        reason: input.reason,
        attachmentPath: input.attachmentPath,
        status: 'PENDING',
      },
    });

    // Reserve the balance immediately on submission (released on reject/cancel,
    // converted to `used` on approval) so two overlapping requests can't both
    // succeed against the same balance.
    await tx.leaveBalance.update({
      where: { id: balance.id },
      data: { pending: balance.pending.plus(totalDays) },
    });
    await tx.leaveBalanceTransaction.create({
      data: {
        leaveBalanceId: balance.id,
        transactionType: 'RESERVE_PENDING',
        quantity: totalDays,
        referenceType: 'leave_application',
        referenceId: application.id,
      },
    });

    return application;
  });
}

export async function approveLeave(applicationId: bigint, approverUserId?: bigint, comments?: string) {
  const application = await prisma.leaveApplication.findUnique({ where: { id: applicationId } });
  if (!application) throw Errors.notFound('Leave application not found');
  if (application.status !== 'PENDING') throw Errors.conflict('Only pending applications can be approved');

  const leaveYear = application.startDate.getUTCFullYear();

  const result = await prisma.$transaction(async (tx) => {
    const balance = await getOrCreateBalance(application.employeeId, application.leaveTypeId, leaveYear);

    await tx.leaveBalance.update({
      where: { id: balance.id },
      data: {
        pending: balance.pending.minus(application.totalDays),
        used: balance.used.plus(application.totalDays),
      },
    });
    await tx.leaveBalanceTransaction.create({
      data: {
        leaveBalanceId: balance.id,
        transactionType: 'USE',
        quantity: application.totalDays,
        referenceType: 'leave_application',
        referenceId: application.id,
      },
    });

    const updated = await tx.leaveApplication.update({
      where: { id: application.id },
      data: { status: 'APPROVED', approvedAt: new Date() },
    });

    await tx.leaveApproval.create({
      data: { leaveApplicationId: application.id, approverUserId, action: 'APPROVE', comments },
    });

    return updated;
  });

  // Mark attendance_daily as ON_LEAVE for the covered date range so the
  // attendance view and (eventually, Phase 6) payroll agree with leave —
  // per API spec §12: "Approved paid leave must flow to payroll as paid
  // status." This only sets the status flag now; the payroll deduction
  // logic itself is Phase 6 work.
  for (let d = new Date(application.startDate); d <= application.endDate; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const existing = await prisma.attendanceDaily.findUnique({
      where: { employeeId_attendanceDate: { employeeId: application.employeeId, attendanceDate: date } },
    });
    if (existing?.locked) continue; // never override a locked/finalized day silently
    await prisma.attendanceDaily.upsert({
      where: { employeeId_attendanceDate: { employeeId: application.employeeId, attendanceDate: date } },
      update: { status: 'ON_LEAVE', exceptionStatus: 'NONE' },
      create: {
        employeeId: application.employeeId,
        attendanceDate: date,
        branchId: application.branchId,
        status: 'ON_LEAVE',
      },
    });
  }

  const notifyUserId = await findUserIdForEmployee(application.employeeId);
  if (notifyUserId) {
    await notifyUser({
      userId: notifyUserId,
      type: 'leave.approved',
      title: 'Leave application approved',
      message: `Your leave request from ${application.startDate.toISOString().slice(0, 10)} to ${application.endDate.toISOString().slice(0, 10)} was approved.`,
      referenceType: 'leave_application',
      referenceId: application.id,
    });
  }

  return result;
}

export async function rejectLeave(applicationId: bigint, approverUserId?: bigint, comments?: string) {
  const application = await prisma.leaveApplication.findUnique({ where: { id: applicationId } });
  if (!application) throw Errors.notFound('Leave application not found');
  if (application.status !== 'PENDING') throw Errors.conflict('Only pending applications can be rejected');

  const leaveYear = application.startDate.getUTCFullYear();

  return prisma.$transaction(async (tx) => {
    const balance = await getOrCreateBalance(application.employeeId, application.leaveTypeId, leaveYear);
    await tx.leaveBalance.update({
      where: { id: balance.id },
      data: { pending: balance.pending.minus(application.totalDays) },
    });
    await tx.leaveBalanceTransaction.create({
      data: {
        leaveBalanceId: balance.id,
        transactionType: 'RELEASE_PENDING',
        quantity: application.totalDays,
        referenceType: 'leave_application',
        referenceId: application.id,
      },
    });

    const updated = await tx.leaveApplication.update({ where: { id: application.id }, data: { status: 'REJECTED' } });
    await tx.leaveApproval.create({
      data: { leaveApplicationId: application.id, approverUserId, action: 'REJECT', comments },
    });
    return updated;
  }).then(async (updated) => {
    const notifyUserId = await findUserIdForEmployee(application.employeeId);
    if (notifyUserId) {
      await notifyUser({
        userId: notifyUserId,
        type: 'leave.rejected',
        title: 'Leave application rejected',
        message: `Your leave request from ${application.startDate.toISOString().slice(0, 10)} to ${application.endDate.toISOString().slice(0, 10)} was rejected.${comments ? ` Reason: ${comments}` : ''}`,
        referenceType: 'leave_application',
        referenceId: application.id,
      });
    }
    return updated;
  });
}

export async function cancelLeave(applicationId: bigint, cancelledBy?: bigint) {
  const application = await prisma.leaveApplication.findUnique({ where: { id: applicationId } });
  if (!application) throw Errors.notFound('Leave application not found');
  if (!['PENDING', 'APPROVED'].includes(application.status)) {
    throw Errors.conflict('Only pending or approved applications can be cancelled');
  }

  const leaveYear = application.startDate.getUTCFullYear();
  const wasApproved = application.status === 'APPROVED';

  const result = await prisma.$transaction(async (tx) => {
    const balance = await getOrCreateBalance(application.employeeId, application.leaveTypeId, leaveYear);

    if (wasApproved) {
      await tx.leaveBalance.update({ where: { id: balance.id }, data: { used: balance.used.minus(application.totalDays) } });
      await tx.leaveBalanceTransaction.create({
        data: {
          leaveBalanceId: balance.id,
          transactionType: 'CANCEL_USED',
          quantity: application.totalDays,
          referenceType: 'leave_application',
          referenceId: application.id,
        },
      });
    } else {
      await tx.leaveBalance.update({ where: { id: balance.id }, data: { pending: balance.pending.minus(application.totalDays) } });
      await tx.leaveBalanceTransaction.create({
        data: {
          leaveBalanceId: balance.id,
          transactionType: 'RELEASE_PENDING',
          quantity: application.totalDays,
          referenceType: 'leave_application',
          referenceId: application.id,
        },
      });
    }

    return tx.leaveApplication.update({
      where: { id: application.id },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });
  });

  // If leave was already reflected in attendance_daily, re-run the normal
  // calculation engine for the affected dates so it reverts to a real
  // punch-based result instead of being stuck at ON_LEAVE.
  if (wasApproved) {
    for (let d = new Date(application.startDate); d <= application.endDate; d.setUTCDate(d.getUTCDate() + 1)) {
      const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      const existing = await prisma.attendanceDaily.findUnique({
        where: { employeeId_attendanceDate: { employeeId: application.employeeId, attendanceDate: date } },
      });
      if (existing?.locked) continue;
      await calculateAttendanceForEmployeeDate(application.employeeId, application.branchId, date);
    }
  }

  return result;
}

export async function adjustBalance(input: {
  balanceId: bigint;
  field: 'openingBalance' | 'earned' | 'adjusted' | 'encashed' | 'expired';
  delta: Decimal;
  remarks?: string;
}) {
  const balance = await prisma.leaveBalance.findUnique({ where: { id: input.balanceId } });
  if (!balance) throw Errors.notFound('Leave balance not found');

  const updated = await prisma.leaveBalance.update({
    where: { id: balance.id },
    data: { [input.field]: (balance as any)[input.field].plus(input.delta) },
  });

  const recomputed = await prisma.leaveBalance.update({
    where: { id: balance.id },
    data: { closingBalance: recomputeClosing(updated) },
  });

  await prisma.leaveBalanceTransaction.create({
    data: {
      leaveBalanceId: balance.id,
      transactionType: 'MANUAL_ADJUSTMENT',
      quantity: input.delta,
      remarks: input.remarks,
    },
  });

  return recomputed;
}

export function serializeLeave(record: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(record)) {
    if (typeof v === 'bigint') out[k] = String(v);
    else if (v instanceof Decimal) out[k] = v.toString();
    else out[k] = v;
  }
  return out;
}
