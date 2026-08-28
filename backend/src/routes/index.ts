import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes';
import userRoutes from '../modules/users/users.routes';
import roleRoutes from '../modules/roles/roles.routes';
import permissionRoutes from '../modules/permissions/permissions.routes';
import companyRoutes from '../modules/companies/companies.routes';
import branchRoutes from '../modules/branches/branches.routes';
import departmentRoutes from '../modules/departments/departments.routes';
import designationRoutes from '../modules/designations/designations.routes';
import employeeTypeRoutes from '../modules/employeeTypes/employeeTypes.routes';
import employeeRoutes from '../modules/employees/employees.routes';
import shiftRoutes, { shiftGroupsRouter, shiftAssignmentsRouter } from '../modules/shifts/shifts.routes';
import deviceRoutes from '../modules/devices/devices.routes';
import devicePushRoutes from '../modules/devices/devicePush.routes';
import attendanceRoutes from '../modules/attendance/attendance.routes';
import { holidayCalendarsRouter, weeklyOffPoliciesRouter, attendancePoliciesRouter } from '../modules/calendars/calendars.routes';
import {
  leaveTypesRouter,
  leavePoliciesRouter,
  employeeLeaveBalancesRouter,
  leaveBalancesRouter,
  employeeLeaveApplicationsRouter,
  leaveApplicationsRouter,
} from '../modules/leave/leave.routes';
import overtimeRoutes from '../modules/overtime/overtime.routes';
import {
  payrollGroupsRouter,
  salaryComponentsRouter,
  salaryStructuresRouter,
  payrollPeriodsRouter,
  payrollRunsRouter,
  payslipsRouter,
  employeePayslipsRouter,
  payrollJobsRouter,
} from '../modules/payroll/payroll.routes';
import { loanTypesRouter, loansRouter, salaryAdvancesRouter, bonusesRouter } from '../modules/payroll/loans.routes';
import reportsRoutes from '../modules/reports/reports.routes';
import dashboardRoutes from '../modules/dashboard/dashboard.routes';
import notificationsRoutes, { notificationTemplatesRouter } from '../modules/notifications/notifications.routes';
import auditRoutes from '../modules/audit/audit.routes';

const router = Router();

// Phase 1 — Foundation (see backend/PHASES.md)
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/roles', roleRoutes);
router.use('/permissions', permissionRoutes);
router.use('/companies', companyRoutes);
router.use('/branches', branchRoutes);
router.use('/departments', departmentRoutes);
router.use('/designations', designationRoutes);
router.use('/employee-types', employeeTypeRoutes);

// Phase 2 — Employee
router.use('/employees', employeeRoutes);
router.use('/employees/:id/shift-assignments', shiftAssignmentsRouter);

// Phase 3 — Attendance
router.use('/shifts', shiftRoutes);
router.use('/shift-groups', shiftGroupsRouter);
router.use('/devices', deviceRoutes);
router.use('/integrations/devices', devicePushRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/holiday-calendars', holidayCalendarsRouter);
router.use('/weekly-off-policies', weeklyOffPoliciesRouter);
router.use('/attendance-policies', attendancePoliciesRouter);

// Phase 4 — Leave
router.use('/leave-types', leaveTypesRouter);
router.use('/leave-policies', leavePoliciesRouter);
router.use('/employees/:id/leave-balances', employeeLeaveBalancesRouter);
router.use('/leave-balances', leaveBalancesRouter);
router.use('/employees/:id/leave-applications', employeeLeaveApplicationsRouter);
router.use('/leave-applications', leaveApplicationsRouter);

// Phase 5 — Overtime
router.use('/overtime', overtimeRoutes);

// Phase 6 — Payroll
router.use('/payroll/groups', payrollGroupsRouter);
router.use('/salary-components', salaryComponentsRouter);
router.use('/employees/:id/salary-structures', salaryStructuresRouter);
router.use('/payroll/periods', payrollPeriodsRouter);
router.use('/payroll/runs', payrollRunsRouter);
router.use('/payroll/runs/jobs', payrollJobsRouter);
router.use('/payroll/payslips', payslipsRouter);
router.use('/employees/:id/payslips', employeePayslipsRouter);
router.use('/loan-types', loanTypesRouter);
router.use('/loans', loansRouter);
router.use('/salary-advances', salaryAdvancesRouter);
router.use('/bonuses', bonusesRouter);

// Phase 7 — Reports & Dashboards
router.use('/reports', reportsRoutes);
router.use('/dashboard', dashboardRoutes);

// Phase 8 — Notifications, Audit
router.use('/notifications', notificationsRoutes);
router.use('/notification-templates', notificationTemplatesRouter);
router.use('/audit-logs', auditRoutes);

// Phase 2+ modules (leave, OT, payroll, reports, dashboards, notifications,
// audit) are added here as they're built.

export default router;
