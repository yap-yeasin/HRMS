import { Queue } from 'bullmq';
import { redisConnection } from './connection';

// One queue per job family, per API spec §21 list (device sync, bulk imports,
// attendance processing, monthly finalization, payroll generation, report
// exports, payslip generation, notifications). Only employee-import is wired
// in Phase 2 — the rest are added as their phases land.
export const employeeImportQueue = new Queue('employee-import', { connection: redisConnection });
export const attendanceProcessingQueue = new Queue('attendance-processing', { connection: redisConnection });
export const payrollRunQueue = new Queue('payroll-run', { connection: redisConnection });
export const reportExportQueue = new Queue('report-export', { connection: redisConnection });

export const QUEUE_NAMES = {
  EMPLOYEE_IMPORT: 'employee-import',
  ATTENDANCE_PROCESSING: 'attendance-processing',
  PAYROLL_RUN: 'payroll-run',
  REPORT_EXPORT: 'report-export',
} as const;
