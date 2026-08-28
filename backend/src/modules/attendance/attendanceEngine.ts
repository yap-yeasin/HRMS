import { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { resolveWeeklyOffDays, resolveIsHoliday } from '../shared/calendarResolution';

export type TxClient = Prisma.TransactionClient | PrismaClient;

/**
 * Resolves the shift assigned to an employee on a given date.
 * Effective-dated lookup: shift_assignments row where
 * effective_from <= date AND (effective_to IS NULL OR effective_to >= date).
 * Direct shift assignment takes precedence over a shift-group assignment
 * (group resolves to a shift via day-of-week — see resolveShiftFromGroup).
 */
export async function resolveShiftForEmployeeDate(tx: TxClient, employeeId: bigint, date: Date) {
  const assignment = await tx.shiftAssignment.findFirst({
    where: {
      employeeId,
      effectiveFrom: { lte: date },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }],
    },
    orderBy: { effectiveFrom: 'desc' },
    include: { shift: true, shiftGroup: { include: { items: true } } },
  });

  if (!assignment) return null;
  if (assignment.shift) return assignment.shift;

  if (assignment.shiftGroup) {
    // day_of_week convention: 1=Sunday..7=Saturday, matching DB spec.
    const dayOfWeek = date.getUTCDay() + 1;
    const item = assignment.shiftGroup.items.find(
      (i) =>
        i.dayOfWeek === dayOfWeek &&
        i.effectiveFrom <= date &&
        (i.effectiveTo === null || i.effectiveTo >= date)
    );
    if (!item) return null;
    return tx.shift.findUnique({ where: { id: item.shiftId } });
  }

  return null;
}

/** Combines a business date with a shift's TIME-of-day field into a real DateTime. */
export function combineDateAndTime(date: Date, time: Date): Date {
  const combined = new Date(date);
  combined.setUTCHours(time.getUTCHours(), time.getUTCMinutes(), time.getUTCSeconds(), 0);
  return combined;
}

/**
 * Computes attendance for one employee on one date and writes/updates the
 * attendance_daily row. Idempotent: safe to re-run (e.g. after a punch
 * correction or a policy fix) — it always recomputes from raw logs rather
 * than incrementally patching, and bumps calculation_version.
 *
 * Night-shift rule (API spec §25): a shift starting e.g. 22:00 on 15 Aug is
 * attendance date 15 Aug even though it ends after midnight — this holds
 * because we always index by the date the SHIFT STARTS, and the window we
 * search raw logs in extends past midnight when shift.crossDay is true.
 */
export async function calculateAttendanceForEmployeeDate(
  employeeId: bigint,
  branchId: bigint,
  attendanceDate: Date,
  tx: TxClient = prisma
) {
  const shift = await resolveShiftForEmployeeDate(tx, employeeId, attendanceDate);

  // Approved leave already set this day's status via leave.service.ts — a
  // batch re-run of attendance processing (e.g. after a punch correction
  // elsewhere in the period) must not silently clobber that back to
  // ABSENT/PRESENT. Same "don't overwrite a status another module already
  // committed" principle as the `locked` check below.
  const existingRow = await tx.attendanceDaily.findUnique({
    where: { employeeId_attendanceDate: { employeeId, attendanceDate } },
  });
  if (existingRow?.status === 'ON_LEAVE' && !existingRow.locked) {
    return existingRow;
  }

  // Holiday/weekly-off check happens before punch-matching, but only wins
  // when there's nothing to actually credit the employee for. If they have
  // an assigned shift AND punched in anyway (e.g. essential staff called in
  // on a holiday), their attendance is calculated normally from those
  // punches — the OT engine is what applies the holiday/weekend premium for
  // that work, not this status field. This mirrors the same
  // "assigned-shift-overlap wins" rule used in the overtime engine.
  const employee = await tx.employee.findUnique({ where: { id: employeeId }, select: { companyId: true, defaultHolidayCalendarId: true } });
  if (employee) {
    const isHoliday = await resolveIsHoliday(employee.defaultHolidayCalendarId, branchId, attendanceDate);
    const offDays = isHoliday ? [] : await resolveWeeklyOffDays(employee.companyId, branchId);
    const dayOfWeek = attendanceDate.getUTCDay() + 1; // 1=Sunday..7=Saturday, matching weekly_off_policies convention
    const isWeeklyOff = !isHoliday && offDays.includes(dayOfWeek);

    if (isHoliday || isWeeklyOff) {
      const hasPunches = shift
        ? (await tx.attendanceRawLog.count({ where: { employeeId, punchDatetime: { gte: new Date(attendanceDate.getTime() - 4 * 60 * 60 * 1000), lte: new Date(attendanceDate.getTime() + 28 * 60 * 60 * 1000) } } })) > 0
        : false;

      if (!hasPunches) {
        return upsertAttendanceDaily(tx, employeeId, branchId, attendanceDate, shift?.id ?? null, {
          status: isHoliday ? 'HOLIDAY' : 'WEEKLY_OFF',
          exceptionStatus: 'NONE',
        });
      }
      // Has punches despite being a holiday/off day — fall through to the
      // normal shift-based calculation below so they get credited properly.
    }
  }

  if (!shift) {
    // No shift assigned — nothing to calculate against.
    return upsertAttendanceDaily(tx, employeeId, branchId, attendanceDate, null, {
      status: 'ABSENT',
      exceptionStatus: 'NONE',
    });
  }

  const shiftStart = combineDateAndTime(attendanceDate, shift.startTime);
  let shiftEnd = combineDateAndTime(attendanceDate, shift.endTime);
  if (shift.crossDay || shiftEnd <= shiftStart) {
    shiftEnd = new Date(shiftEnd.getTime() + 24 * 60 * 60 * 1000);
  }

  // Search window: a buffer before shift start and after shift end so early
  // arrivals / late departures are still captured, without bleeding into
  // the *next* shift's punches for back-to-back shift patterns.
  const bufferMs = 4 * 60 * 60 * 1000; // 4 hours
  const windowStart = new Date(shiftStart.getTime() - bufferMs);
  const windowEnd = new Date(shiftEnd.getTime() + bufferMs);

  const rawLogs = await tx.attendanceRawLog.findMany({
    where: { employeeId, punchDatetime: { gte: windowStart, lte: windowEnd } },
    orderBy: { punchDatetime: 'asc' },
  });

  if (rawLogs.length === 0) {
    return upsertAttendanceDaily(tx, employeeId, branchId, attendanceDate, shift.id, {
      status: 'ABSENT',
      exceptionStatus: 'MISSING_PUNCH',
    });
  }

  const firstIn = rawLogs[0].punchDatetime;
  const lastOut = rawLogs[rawLogs.length - 1].punchDatetime;

  const grossMinutes = Math.max(0, Math.round((lastOut.getTime() - firstIn.getTime()) / 60000));
  const netWorkingMinutes = Math.max(0, grossMinutes - shift.breakMinutes);

  const graceDeadline = new Date(shiftStart.getTime() + shift.graceMinutes * 60000);
  const lateMinutes = firstIn > graceDeadline ? Math.round((firstIn.getTime() - shiftStart.getTime()) / 60000) : 0;

  const earlyOutDeadline = new Date(shiftEnd.getTime() - shift.earlyOutGraceMinutes * 60000);
  const earlyOutMinutes = lastOut < earlyOutDeadline ? Math.round((shiftEnd.getTime() - lastOut.getTime()) / 60000) : 0;

  let overtimeMinutes = 0;
  if (shift.otThresholdMinutes > 0 && netWorkingMinutes > shift.otThresholdMinutes) {
    overtimeMinutes = Math.min(netWorkingMinutes - shift.otThresholdMinutes, shift.maxOtMinutes || Infinity);
  }

  let status: 'PRESENT' | 'HALF_DAY' | 'ABSENT' | 'LATE' = 'PRESENT';
  if (netWorkingMinutes <= shift.absentMinutes) status = 'ABSENT';
  else if (netWorkingMinutes <= shift.halfDayMinutes) status = 'HALF_DAY';
  else if (lateMinutes > 0) status = 'LATE';
  else if (netWorkingMinutes < shift.minimumWorkingMinutes) status = 'HALF_DAY';

  let exceptionStatus: 'NONE' | 'LATE' | 'EARLY_OUT' | 'OVERTIME_UNAPPROVED' = 'NONE';
  if (lateMinutes > 0) exceptionStatus = 'LATE';
  else if (earlyOutMinutes > 0) exceptionStatus = 'EARLY_OUT';
  else if (overtimeMinutes > 0) exceptionStatus = 'OVERTIME_UNAPPROVED';

  await tx.attendanceRawLog.updateMany({
    where: { id: { in: rawLogs.map((r) => r.id) } },
    data: { processingStatus: 'PROCESSED' },
  });

  return upsertAttendanceDaily(tx, employeeId, branchId, attendanceDate, shift.id, {
    firstIn,
    lastOut,
    grossMinutes,
    breakMinutes: shift.breakMinutes,
    netWorkingMinutes,
    lateMinutes,
    earlyOutMinutes,
    overtimeMinutes,
    status,
    exceptionStatus,
  });
}

async function upsertAttendanceDaily(
  tx: TxClient,
  employeeId: bigint,
  branchId: bigint,
  attendanceDate: Date,
  shiftId: bigint | null,
  fields: Record<string, unknown>
) {
  const existing = await tx.attendanceDaily.findUnique({
    where: { employeeId_attendanceDate: { employeeId, attendanceDate } },
  });

  // Locked/finalized attendance is never silently overwritten by a re-run —
  // per DB spec §17 rule 2, changes to finalized attendance must go through
  // an adjustment record instead.
  if (existing?.locked) {
    return existing;
  }

  const data = { branchId, shiftId, ...fields, calculationVersion: (existing?.calculationVersion ?? 0) + 1 };

  if (existing) {
    return tx.attendanceDaily.update({ where: { id: existing.id }, data });
  }
  return tx.attendanceDaily.create({ data: { employeeId, attendanceDate, ...data } as any });
}

/** Processes every active employee in a branch across an inclusive date range. */
export async function processAttendanceForBranch(branchId: bigint, startDate: Date, endDate: Date) {
  const employees = await prisma.employee.findMany({
    where: { currentBranchId: branchId, deletedAt: null },
    select: { id: true },
  });

  let processed = 0;
  const errors: { employeeId: string; date: string; message: string }[] = [];

  for (const emp of employees) {
    for (let d = new Date(startDate); d <= endDate; d.setUTCDate(d.getUTCDate() + 1)) {
      const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      try {
        await calculateAttendanceForEmployeeDate(emp.id, branchId, date);
        processed++;
      } catch (err: any) {
        errors.push({ employeeId: String(emp.id), date: date.toISOString().slice(0, 10), message: err.message });
      }
    }
  }

  return { employeeCount: employees.length, processed, errors };
}
