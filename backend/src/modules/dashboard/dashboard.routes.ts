import { Router } from 'express';
import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../../config/prisma';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission } from '../../middleware/auth';
import { ok } from '../../utils/response';

const router = Router();
router.use(authenticate);

function branchWhere(req: any, field = 'branchId') {
  if (req.auth.branchIds.includes('*')) return {};
  return { [field]: { in: req.auth.branchIds.map((b: string) => BigInt(b)) } };
}

router.get(
  '/super-admin',
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    const [companies, branches, employees, pendingLeave, pendingOt, latestPayrollRun] = await Promise.all([
      prisma.company.count(),
      prisma.branch.count(),
      prisma.employee.count({ where: { deletedAt: null, employmentStatus: 'ACTIVE' } }),
      prisma.leaveApplication.count({ where: { status: 'PENDING' } }),
      prisma.overtimeRequest.count({ where: { status: 'PENDING' } }),
      prisma.payrollRun.findFirst({ orderBy: { id: 'desc' }, include: { payrollPeriod: true } }),
    ]);

    return ok(res, {
      companies,
      branches,
      activeEmployees: employees,
      pendingLeaveApplications: pendingLeave,
      pendingOvertimeRequests: pendingOt,
      latestPayrollRun: latestPayrollRun
        ? { id: String(latestPayrollRun.id), status: latestPayrollRun.status, periodEnd: latestPayrollRun.payrollPeriod.periodEnd }
        : null,
    });
  })
);

router.get(
  '/hr',
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    const where = branchWhere(req, 'currentBranchId');
    const [total, active, onLeave, pendingLeave, expiringDocs] = await Promise.all([
      prisma.employee.count({ where: { ...where, deletedAt: null } }),
      prisma.employee.count({ where: { ...where, deletedAt: null, employmentStatus: 'ACTIVE' } }),
      prisma.employee.count({ where: { ...where, deletedAt: null, employmentStatus: 'ON_LEAVE' } }),
      prisma.leaveApplication.count({ where: { status: 'PENDING', ...branchWhere(req) } }),
      prisma.employeeDocument.count({
        where: {
          expiryDate: { gte: new Date(), lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
          employee: where,
        },
      }),
    ]);

    return ok(res, { totalEmployees: total, activeEmployees: active, onLeaveToday: onLeave, pendingLeaveApprovals: pendingLeave, documentsExpiringIn30Days: expiringDocs });
  })
);

router.get(
  '/attendance',
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    const today = new Date(new Date().toISOString().slice(0, 10));
    const where = { ...branchWhere(req), attendanceDate: today };

    const [present, absent, late, halfDay, onLeave, exceptionsOpen] = await Promise.all([
      prisma.attendanceDaily.count({ where: { ...where, status: 'PRESENT' } }),
      prisma.attendanceDaily.count({ where: { ...where, status: 'ABSENT' } }),
      prisma.attendanceDaily.count({ where: { ...where, status: 'LATE' } }),
      prisma.attendanceDaily.count({ where: { ...where, status: 'HALF_DAY' } }),
      prisma.attendanceDaily.count({ where: { ...where, status: 'ON_LEAVE' } }),
      prisma.attendanceException.count({ where: { status: 'OPEN', attendanceDaily: branchWhere(req) } }),
    ]);

    return ok(res, { date: today.toISOString().slice(0, 10), present, absent, late, halfDay, onLeave, openExceptions: exceptionsOpen });
  })
);

router.get(
  '/payroll',
  requirePermission('payroll.view'),
  asyncHandler(async (req, res) => {
    const latestRun = await prisma.payrollRun.findFirst({
      where: branchWhere(req),
      orderBy: { id: 'desc' },
      include: { payrollPeriod: true },
    });
    if (!latestRun) return ok(res, { latestRun: null });

    const results = await prisma.payrollEmployeeResult.findMany({ where: { payrollRunId: latestRun.id } });
    const totalNet = results.reduce((sum, r) => sum.plus(r.netSalary), new Decimal(0));

    return ok(res, {
      latestRun: {
        id: String(latestRun.id),
        status: latestRun.status,
        periodStart: latestRun.payrollPeriod.periodStart,
        periodEnd: latestRun.payrollPeriod.periodEnd,
        employeeCount: results.length,
        totalNetSalary: totalNet.toString(),
      },
    });
  })
);

router.get(
  '/employee',
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: BigInt(req.auth!.sub) } });
    if (!user?.employeeId) throw Errors.badRequest('This account is not linked to an employee record');

    const employeeId = user.employeeId;
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

    const [attendanceThisMonth, leaveBalances, pendingLeave, pendingOt] = await Promise.all([
      prisma.attendanceDaily.findMany({ where: { employeeId, attendanceDate: { gte: monthStart } }, select: { status: true } }),
      prisma.leaveBalance.findMany({ where: { employeeId, leaveYear: new Date().getFullYear() }, include: { leaveType: { select: { name: true } } } }),
      prisma.leaveApplication.count({ where: { employeeId, status: 'PENDING' } }),
      prisma.overtimeRequest.count({ where: { employeeId, status: 'PENDING' } }),
    ]);

    const presentDays = attendanceThisMonth.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;

    return ok(res, {
      presentDaysThisMonth: presentDays,
      leaveBalances: leaveBalances.map((b) => ({ leaveType: b.leaveType.name, closingBalance: b.closingBalance.toString() })),
      pendingLeaveApplications: pendingLeave,
      pendingOvertimeRequests: pendingOt,
    });
  })
);

export default router;
