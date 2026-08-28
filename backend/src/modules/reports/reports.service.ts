import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../../config/prisma';

export interface ReportFilters {
  branchId?: bigint;
  departmentId?: bigint;
  employeeTypeId?: bigint;
  employeeId?: bigint;
  status?: string;
  startDate?: Date;
  endDate?: Date;
  allowedBranchIds?: bigint[] | 'ALL';
}

function serializeRow(record: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(record)) {
    if (typeof v === 'bigint') out[k] = String(v);
    else if (v instanceof Decimal) out[k] = v.toString();
    else if (v instanceof Date) out[k] = v.toISOString();
    else out[k] = v;
  }
  return out;
}

function applyBranchScope(where: any, filters: ReportFilters, field = 'currentBranchId') {
  if (filters.allowedBranchIds && filters.allowedBranchIds !== 'ALL') {
    where[field] = { in: filters.allowedBranchIds };
  }
  if (filters.branchId) where[field] = filters.branchId;
}

export async function getEmployeeReport(filters: ReportFilters) {
  const where: any = { deletedAt: null };
  applyBranchScope(where, filters);
  if (filters.departmentId) where.currentDepartmentId = filters.departmentId;
  if (filters.employeeTypeId) where.currentEmployeeTypeId = filters.employeeTypeId;
  if (filters.employeeId) where.id = filters.employeeId;
  if (filters.status) where.employmentStatus = filters.status;

  const employees = await prisma.employee.findMany({
    where,
    select: {
      id: true,
      employeeNo: true,
      fullName: true,
      employmentStatus: true,
      joiningDate: true,
      currentBranchId: true,
      currentDepartmentId: true,
      currentDesignationId: true,
      currentEmployeeTypeId: true,
      personalEmail: true,
      mobile: true,
    },
    orderBy: { id: 'asc' },
  });
  return employees.map(serializeRow);
}

export async function getAttendanceReport(filters: ReportFilters) {
  const where: any = {};
  applyBranchScope(where, filters, 'branchId');
  if (filters.employeeId) where.employeeId = filters.employeeId;
  if (filters.status) where.status = filters.status;
  if (filters.startDate || filters.endDate) {
    where.attendanceDate = {};
    if (filters.startDate) where.attendanceDate.gte = filters.startDate;
    if (filters.endDate) where.attendanceDate.lte = filters.endDate;
  }
  if (filters.departmentId) where.employee = { currentDepartmentId: filters.departmentId };

  const rows = await prisma.attendanceDaily.findMany({
    where,
    include: { employee: { select: { fullName: true, employeeNo: true } } },
    orderBy: [{ attendanceDate: 'desc' }, { employeeId: 'asc' }],
    take: 5000,
  });

  return rows.map((r) => ({
    attendanceDate: r.attendanceDate,
    employeeNo: r.employee.employeeNo,
    employeeName: r.employee.fullName,
    status: r.status,
    firstIn: r.firstIn,
    lastOut: r.lastOut,
    lateMinutes: r.lateMinutes,
    earlyOutMinutes: r.earlyOutMinutes,
    overtimeMinutes: r.overtimeMinutes,
    netWorkingMinutes: r.netWorkingMinutes,
  }));
}

export async function getLeaveReport(filters: ReportFilters) {
  const where: any = {};
  applyBranchScope(where, filters, 'branchId');
  if (filters.employeeId) where.employeeId = filters.employeeId;
  if (filters.status) where.status = filters.status;
  if (filters.startDate || filters.endDate) {
    where.AND = [
      filters.startDate ? { endDate: { gte: filters.startDate } } : {},
      filters.endDate ? { startDate: { lte: filters.endDate } } : {},
    ];
  }
  if (filters.departmentId) where.employee = { currentDepartmentId: filters.departmentId };

  const rows = await prisma.leaveApplication.findMany({
    where,
    include: { employee: { select: { fullName: true, employeeNo: true } }, leaveType: { select: { name: true, code: true } } },
    orderBy: { startDate: 'desc' },
    take: 5000,
  });

  return rows.map((r) => ({
    employeeNo: r.employee.employeeNo,
    employeeName: r.employee.fullName,
    leaveType: r.leaveType.name,
    startDate: r.startDate,
    endDate: r.endDate,
    totalDays: r.totalDays,
    status: r.status,
    reason: r.reason,
  }));
}

export async function getOvertimeReport(filters: ReportFilters) {
  const where: any = {};
  if (filters.employeeId) where.employeeId = filters.employeeId;
  if (filters.startDate || filters.endDate) {
    where.otDate = {};
    if (filters.startDate) where.otDate.gte = filters.startDate;
    if (filters.endDate) where.otDate.lte = filters.endDate;
  }

  const rows = await prisma.overtimeCalculation.findMany({
    where,
    include: { employee: { select: { fullName: true, employeeNo: true, currentBranchId: true, currentDepartmentId: true } } },
    orderBy: { otDate: 'desc' },
    take: 5000,
  });

  const scoped = rows.filter((r) => {
    if (filters.allowedBranchIds && filters.allowedBranchIds !== 'ALL') {
      if (!r.employee.currentBranchId || !filters.allowedBranchIds.includes(r.employee.currentBranchId)) return false;
    }
    if (filters.branchId && r.employee.currentBranchId !== filters.branchId) return false;
    if (filters.departmentId && r.employee.currentDepartmentId !== filters.departmentId) return false;
    return true;
  });

  return scoped.map((r) => ({
    employeeNo: r.employee.employeeNo,
    employeeName: r.employee.fullName,
    otDate: r.otDate,
    dayType: r.dayType,
    approvedMinutes: r.approvedMinutes,
    multiplierApplied: r.multiplierApplied,
    calculatedAmount: r.calculatedAmount,
    status: r.status,
  }));
}

export async function getPayrollReport(filters: ReportFilters) {
  const where: any = {};
  applyBranchScope(where, filters, 'branchId');
  if (filters.employeeId) where.employeeId = filters.employeeId;
  if (filters.status) where.status = filters.status;

  const rows = await prisma.payrollEmployeeResult.findMany({
    where,
    include: { employee: { select: { fullName: true, employeeNo: true } }, payrollRun: { include: { payrollPeriod: true } } },
    orderBy: { id: 'desc' },
    take: 5000,
  });

  return rows.map((r) => ({
    employeeNo: r.employee.employeeNo,
    employeeName: r.employee.fullName,
    periodStart: r.payrollRun.payrollPeriod.periodStart,
    periodEnd: r.payrollRun.payrollPeriod.periodEnd,
    grossEarnings: r.grossEarnings,
    totalOt: r.totalOt,
    totalDeduction: r.totalDeduction,
    netSalary: r.netSalary,
    runStatus: r.payrollRun.status,
  }));
}

export { serializeRow };
