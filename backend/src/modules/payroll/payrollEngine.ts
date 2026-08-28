import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../../config/prisma';
import { Errors } from '../../middleware/errorHandler';
import { resolveWeeklyOffDays } from '../shared/calendarResolution';

async function resolvePayrollPolicy(companyId: bigint, branchId: bigint) {
  const policies = await prisma.payrollPolicy.findMany({ where: { companyId, status: 'ACTIVE', OR: [{ branchId }, { branchId: null }] } });
  const branchSpecific = policies.find((p) => p.branchId === branchId);
  return branchSpecific ?? policies.find((p) => p.branchId === null) ?? null;
}

async function resolveSalaryStructure(employeeId: bigint, date: Date) {
  return prisma.salaryStructure.findFirst({
    where: { employeeId, status: 'ACTIVE', effectiveFrom: { lte: date }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }] },
    orderBy: { effectiveFrom: 'desc' },
    include: { details: { include: { salaryComponent: true } } },
  });
}

async function resolveDenominatorDays(companyId: bigint, branchId: bigint, periodStart: Date, periodEnd: Date, method: string | null): Promise<number> {
  const msPerDay = 24 * 60 * 60 * 1000;
  const totalDays = Math.round((periodEnd.getTime() - periodStart.getTime()) / msPerDay) + 1;

  if (method !== 'WORKING_DAYS') return totalDays;

  const offDays = await resolveWeeklyOffDays(companyId, branchId);
  if (offDays.length === 0) return totalDays;

  let workingDays = 0;
  for (let i = 0; i < totalDays; i++) {
    const date = new Date(periodStart.getTime() + i * msPerDay);
    const dayOfWeek = date.getUTCDay() + 1;
    if (!offDays.includes(dayOfWeek)) workingDays++;
  }
  return workingDays;
}

async function getLeaveDaysForPeriod(employeeId: bigint, periodStart: Date, periodEnd: Date) {
  const applications = await prisma.leaveApplication.findMany({
    where: {
      employeeId,
      status: 'APPROVED',
      startDate: { lte: periodEnd },
      endDate: { gte: periodStart },
    },
    include: { leaveType: true },
  });

  let paidLeaveDays = new Decimal(0);
  let unpaidLeaveDays = new Decimal(0);
  for (const app of applications) {
    if (app.leaveType.paidLeave) paidLeaveDays = paidLeaveDays.plus(app.totalDays);
    else unpaidLeaveDays = unpaidLeaveDays.plus(app.totalDays);
  }
  return { paidLeaveDays, unpaidLeaveDays };
}

async function getAttendanceDaysForPeriod(employeeId: bigint, periodStart: Date, periodEnd: Date) {
  const rows = await prisma.attendanceDaily.findMany({
    where: { employeeId, attendanceDate: { gte: periodStart, lte: periodEnd } },
  });

  let presentDays = new Decimal(0);
  let absentDays = new Decimal(0);
  for (const row of rows) {
    if (row.status === 'PRESENT' || row.status === 'LATE') presentDays = presentDays.plus(1);
    else if (row.status === 'HALF_DAY') presentDays = presentDays.plus(0.5);
    else if (row.status === 'ABSENT') absentDays = absentDays.plus(1);
  }
  return { presentDays, absentDays };
}

async function getOvertimeForPeriod(employeeId: bigint, periodStart: Date, periodEnd: Date) {
  const calculations = await prisma.overtimeCalculation.findMany({
    where: { employeeId, otDate: { gte: periodStart, lte: periodEnd }, status: { in: ['CALCULATED', 'PAID'] } },
  });
  const totalMinutes = calculations.reduce((sum, c) => sum + c.approvedMinutes, 0);
  const totalAmount = calculations.reduce((sum, c) => sum.plus(c.calculatedAmount ?? new Decimal(0)), new Decimal(0));
  return { otHours: new Decimal(totalMinutes).dividedBy(60), totalOt: totalAmount };
}

async function getLoanDeductionForPeriod(employeeId: bigint, payrollPeriodId: bigint) {
  const installments = await prisma.loanInstallment.findMany({
    where: { payrollPeriodId, status: 'DUE', employeeLoan: { employeeId, status: 'ACTIVE' } },
  });
  return installments.reduce((sum, i) => sum.plus(i.dueAmount), new Decimal(0));
}

async function getAdvanceDeductionForPeriod(employeeId: bigint, periodStart: Date, periodEnd: Date) {
  const advances = await prisma.salaryAdvance.findMany({
    where: { employeeId, status: 'APPROVED', recoveryMonth: { gte: periodStart, lte: periodEnd } },
  });
  return advances.reduce((sum, a) => sum.plus(a.amount), new Decimal(0));
}

async function getBonusForPeriod(employeeId: bigint, payrollPeriodId: bigint) {
  const bonuses = await prisma.employeeBonus.findMany({ where: { employeeId, payrollPeriodId, status: 'APPROVED' } });
  return bonuses.reduce((sum, b) => sum.plus(b.amount), new Decimal(0));
}

export async function calculatePayrollForEmployee(payrollRunId: bigint, employeeId: bigint, branchId: bigint, payrollPeriodId: bigint) {
  const period = await prisma.payrollPeriod.findUnique({ where: { id: payrollPeriodId } });
  if (!period) throw Errors.notFound('Payroll period not found');

  const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
  if (!employee) throw Errors.notFound('Employee not found');

  const structure = await resolveSalaryStructure(employeeId, period.periodStart);
  const policy = await resolvePayrollPolicy(employee.companyId, branchId);

  const denominatorDays = await resolveDenominatorDays(
    employee.companyId,
    branchId,
    period.periodStart,
    period.periodEnd,
    policy?.salaryProrationMethod ?? null
  );

  const [{ presentDays, absentDays }, { paidLeaveDays, unpaidLeaveDays }, { otHours, totalOt }, loanDeduction, advanceDeduction, totalBonus] =
    await Promise.all([
      getAttendanceDaysForPeriod(employeeId, period.periodStart, period.periodEnd),
      getLeaveDaysForPeriod(employeeId, period.periodStart, period.periodEnd),
      getOvertimeForPeriod(employeeId, period.periodStart, period.periodEnd),
      getLoanDeductionForPeriod(employeeId, payrollPeriodId),
      getAdvanceDeductionForPeriod(employeeId, period.periodStart, period.periodEnd),
      getBonusForPeriod(employeeId, payrollPeriodId),
    ]);

  const grossEarnings = structure?.grossSalary ?? new Decimal(0);

  let unpaidLeaveDeduction = new Decimal(0);
  if (policy?.unpaidLeaveProrationMethod && policy.unpaidLeaveProrationMethod !== 'NONE' && denominatorDays > 0) {
    const perDayRate = grossEarnings.dividedBy(denominatorDays);
    unpaidLeaveDeduction = perDayRate.times(unpaidLeaveDays);
  }

  let lateDeduction = new Decimal(0);
  if (policy?.lateDeductionMethod === 'PER_MINUTE_RATE' && policy.lateDeductionPerMinute) {
    const rows = await prisma.attendanceDaily.findMany({
      where: { employeeId, attendanceDate: { gte: period.periodStart, lte: period.periodEnd } },
      select: { lateMinutes: true },
    });
    const totalLateMinutes = rows.reduce((sum, r) => sum + r.lateMinutes, 0);
    lateDeduction = policy.lateDeductionPerMinute.times(totalLateMinutes);
  }

  const totalDeduction = unpaidLeaveDeduction.plus(lateDeduction).plus(loanDeduction).plus(advanceDeduction);
  const taxDeduction = new Decimal(0);

  const netSalary = grossEarnings.plus(totalOt).plus(totalBonus).minus(totalDeduction).minus(taxDeduction);

  const resultData = {
    presentDays,
    paidLeaveDays,
    unpaidLeaveDays,
    absentDays,
    otHours,
    grossEarnings,
    totalAllowance: new Decimal(0),
    totalOt,
    totalBonus,
    totalDeduction,
    unpaidLeaveDeduction,
    lateDeduction,
    loanDeduction,
    advanceDeduction,
    taxDeduction,
    netSalary,
    status: 'CALCULATED' as const,
  };

  const existing = await prisma.payrollEmployeeResult.findUnique({
    where: { payrollRunId_employeeId: { payrollRunId, employeeId } },
  });

  const result = existing
    ? await prisma.payrollEmployeeResult.update({ where: { id: existing.id }, data: resultData })
    : await prisma.payrollEmployeeResult.create({ data: { payrollRunId, employeeId, branchId, ...resultData } });

  await prisma.payrollComponentResult.deleteMany({ where: { payrollEmployeeResultId: result.id } });
  if (structure) {
    for (const detail of structure.details) {
      const amount = detail.amount ?? (detail.percentage ? grossEarnings.times(detail.percentage).dividedBy(100) : new Decimal(0));
      await prisma.payrollComponentResult.create({
        data: {
          payrollEmployeeResultId: result.id,
          salaryComponentId: detail.salaryComponentId,
          amount,
          sourceType: 'salary_structure',
          sourceId: structure.id,
        },
      });
    }
  }

  return result;
}

export async function runPayrollForBranch(payrollRunId: bigint) {
  const run = await prisma.payrollRun.findUnique({ where: { id: payrollRunId }, include: { payrollPeriod: true } });
  if (!run) throw Errors.notFound('Payroll run not found');
  if (run.status !== 'DRAFT') throw Errors.conflict('Only draft runs can be (re)calculated');

  const where: any = { deletedAt: null, employmentStatus: 'ACTIVE' };
  if (run.branchId) where.currentBranchId = run.branchId;

  const employees = await prisma.employee.findMany({ where, select: { id: true, currentBranchId: true } });

  let processed = 0;
  const errors: { employeeId: string; message: string }[] = [];

  for (const emp of employees) {
    try {
      await calculatePayrollForEmployee(payrollRunId, emp.id, emp.currentBranchId ?? run.branchId!, run.payrollPeriodId);
      processed++;
    } catch (err: any) {
      errors.push({ employeeId: String(emp.id), message: err.message });
    }
  }

  await prisma.payrollRun.update({ where: { id: run.id }, data: { completedAt: new Date() } });

  return { employeeCount: employees.length, processed, errors };
}
