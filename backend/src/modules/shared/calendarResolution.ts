import { prisma } from '../../config/prisma';

/**
 * Resolves the weekly-off days that apply to a branch, branch-specific
 * policy taking precedence over a company-wide one. Returns the configured
 * off-days array (day-of-week, 1=Sunday..7=Saturday, matching the
 * shift_group_items convention) — never a hardcoded assumption about which
 * days are "the weekend." Returns [] if nothing is configured, meaning
 * weekend-dependent logic simply never triggers until an admin sets a
 * policy, rather than silently guessing.
 */
export async function resolveWeeklyOffDays(companyId: bigint, branchId: bigint): Promise<number[]> {
  const policies = await prisma.weeklyOffPolicy.findMany({
    where: { companyId, status: 'ACTIVE', OR: [{ branchId }, { branchId: null }] },
  });
  const branchSpecific = policies.find((p) => p.branchId === branchId);
  const chosen = branchSpecific ?? policies.find((p) => p.branchId === null);
  if (!chosen) return [];
  return (chosen.offDaysJson as unknown as number[]) ?? [];
}

/** Resolves whether `date` is a holiday — checks the employee's own holiday calendar first, then any branch calendar. */
export async function resolveIsHoliday(employeeDefaultCalendarId: bigint | null, branchId: bigint, date: Date): Promise<boolean> {
  if (employeeDefaultCalendarId) {
    const holiday = await prisma.holiday.findFirst({ where: { holidayDate: date, holidayCalendarId: employeeDefaultCalendarId } });
    if (holiday) return true;
  }
  const branchHoliday = await prisma.holiday.findFirst({ where: { holidayDate: date, calendar: { branchId } } });
  return !!branchHoliday;
}
