import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../../config/prisma';
import { Errors } from '../../middleware/errorHandler';
import { resolveShiftForEmployeeDate, combineDateAndTime } from '../attendance/attendanceEngine';
import { resolveWeeklyOffDays, resolveIsHoliday } from '../shared/calendarResolution';

export async function resolveOvertimePolicy(companyId: bigint, branchId: bigint, employeeTypeId: bigint | null, date: Date) {
  const candidates = await prisma.overtimePolicy.findMany({
    where: {
      companyId,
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
 * Checks whether [otStart, otEnd) overlaps the employee's own assigned
 * shift window for that date. If it does, the requested OT time is already
 * part of the employee's normal scheduled working hours — per business
 * rule, that counts as regular working time, NOT weekend/holiday/night OT,
 * even if the calendar date happens to be a configured weekly-off day or
 * holiday (e.g. a rostered night-shift or weekend-rotation worker).
 */
async function overlapsAssignedShift(employeeId: bigint, date: Date, otStart: Date, otEnd: Date): Promise<boolean> {
  const shift = await resolveShiftForEmployeeDate(prisma, employeeId, date);
  if (!shift) return false;

  const shiftStart = combineDateAndTime(date, shift.startTime);
  let shiftEnd = combineDateAndTime(date, shift.endTime);
  if (shift.crossDay || shiftEnd <= shiftStart) {
    shiftEnd = new Date(shiftEnd.getTime() + 24 * 60 * 60 * 1000);
  }

  return otStart < shiftEnd && otEnd > shiftStart;
}

/**
 * Determines the day-type for an OT request. Every input (weekly-off days,
 * holiday calendar, night window) is admin-configured — nothing here is a
 * hardcoded assumption about which days are weekends or what "night" means.
 * If the OT time overlaps the employee's own assigned shift, it's always
 * NORMAL regardless of calendar day (see overlapsAssignedShift doc comment).
 */
async function determineDayType(
  employeeId: bigint,
  employeeDefaultCalendarId: bigint | null,
  companyId: bigint,
  branchId: bigint,
  date: Date,
  otStart: Date,
  otEnd: Date,
  policy: { nightStartTime: Date | null; nightEndTime: Date | null }
): Promise<'HOLIDAY' | 'WEEKEND' | 'NIGHT' | 'NORMAL'> {
  if (await overlapsAssignedShift(employeeId, date, otStart, otEnd)) {
    return 'NORMAL';
  }

  if (await resolveIsHoliday(employeeDefaultCalendarId, branchId, date)) return 'HOLIDAY';

  const offDays = await resolveWeeklyOffDays(companyId, branchId);
  const dayOfWeek = date.getUTCDay() + 1; // 1=Sunday..7=Saturday, matching weekly_off_policies convention
  if (offDays.includes(dayOfWeek)) return 'WEEKEND';

  if (policy.nightStartTime && policy.nightEndTime) {
    const nightStartMinutes = policy.nightStartTime.getUTCHours() * 60 + policy.nightStartTime.getUTCMinutes();
    const nightEndMinutes = policy.nightEndTime.getUTCHours() * 60 + policy.nightEndTime.getUTCMinutes();
    const otStartMinutes = otStart.getUTCHours() * 60 + otStart.getUTCMinutes();

    const inNightWindow =
      nightStartMinutes <= nightEndMinutes
        ? otStartMinutes >= nightStartMinutes && otStartMinutes < nightEndMinutes
        : otStartMinutes >= nightStartMinutes || otStartMinutes < nightEndMinutes; // window crosses midnight
    if (inNightWindow) return 'NIGHT';
  }

  return 'NORMAL';
}

function multiplierFor(
  policy: { multiplier: Decimal; weekendMultiplier: Decimal; holidayMultiplier: Decimal; nightMultiplier: Decimal },
  dayType: string
): Decimal {
  switch (dayType) {
    case 'HOLIDAY':
      return policy.holidayMultiplier;
    case 'WEEKEND':
      return policy.weekendMultiplier;
    case 'NIGHT':
      return policy.nightMultiplier;
    default:
      return policy.multiplier;
  }
}

export async function calculateOvertimeForRequest(requestId: bigint) {
  const request = await prisma.overtimeRequest.findUnique({ where: { id: requestId }, include: { employee: true } });
  if (!request) throw Errors.notFound('Overtime request not found');
  if (request.status !== 'APPROVED') throw Errors.conflict('Only approved requests can be calculated');

  const policy = await resolveOvertimePolicy(
    request.employee.companyId,
    request.branchId,
    request.employee.currentEmployeeTypeId,
    request.otDate
  );
  if (!policy || !policy.eligible) {
    throw Errors.badRequest('No eligible overtime policy found for this employee/branch/date — configure one under Overtime Policies first');
  }

  const dayType = await determineDayType(
    request.employeeId,
    request.employee.defaultHolidayCalendarId,
    request.employee.companyId,
    request.branchId,
    request.otDate,
    request.startDatetime,
    request.endDatetime,
    policy
  );
  const multiplier = multiplierFor(policy, dayType);

  let approvedMinutes = request.requestedMinutes;
  if (policy.maxDailyMinutes && approvedMinutes > policy.maxDailyMinutes) approvedMinutes = policy.maxDailyMinutes;
  if (policy.roundingMinutes > 0) approvedMinutes = Math.floor(approvedMinutes / policy.roundingMinutes) * policy.roundingMinutes;

  let calculatedAmount: Decimal | undefined;
  if (policy.rateType === 'FIXED' && policy.fixedHourlyRate) {
    const hours = new Decimal(approvedMinutes).dividedBy(60);
    calculatedAmount = policy.fixedHourlyRate.times(multiplier).times(hours);
  }
  // rate_type MULTIPLIER against base salary component requires
  // salary_structures (Phase 6) — left null until then.

  const existing = await prisma.overtimeCalculation.findUnique({ where: { overtimeRequestId: requestId } });

  const data = {
    employeeId: request.employeeId,
    overtimeRequestId: request.id,
    otDate: request.otDate,
    eligibleMinutes: request.requestedMinutes,
    approvedMinutes,
    dayType,
    multiplierApplied: multiplier,
    calculatedAmount,
    policyId: policy.id,
    status: 'CALCULATED' as const,
    calculationVersion: (existing?.calculationVersion ?? 0) + 1,
  };

  if (existing) {
    return prisma.overtimeCalculation.update({ where: { id: existing.id }, data });
  }
  return prisma.overtimeCalculation.create({ data });
}
