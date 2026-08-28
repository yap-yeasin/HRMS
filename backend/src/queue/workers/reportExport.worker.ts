import { Worker, Job } from 'bullmq';
import { redisConnection } from '../connection';
import { markRunning, markCompleted, markFailed } from '../../utils/asyncJob';
import { toCsv } from '../../utils/csv';
import { renderTablePdf } from '../../utils/pdfTable';
import { saveFile, signDownloadToken } from '../../utils/documentStorage';
import {
  getEmployeeReport,
  getAttendanceReport,
  getLeaveReport,
  getOvertimeReport,
  getPayrollReport,
  type ReportFilters,
} from '../../modules/reports/reports.service';

export interface ReportExportJobData {
  asyncJobId: string;
  reportType: 'employees' | 'attendance' | 'leave' | 'overtime' | 'payroll';
  format: 'csv' | 'pdf';
  filters: {
    branchId?: string;
    departmentId?: string;
    employeeTypeId?: string;
    employeeId?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    allowedBranchIds?: string[] | 'ALL';
  };
}

const REPORT_FNS = {
  employees: getEmployeeReport,
  attendance: getAttendanceReport,
  leave: getLeaveReport,
  overtime: getOvertimeReport,
  payroll: getPayrollReport,
};

const REPORT_TITLES: Record<ReportExportJobData['reportType'], string> = {
  employees: 'Employee Report',
  attendance: 'Attendance Report',
  leave: 'Leave Report',
  overtime: 'Overtime Report',
  payroll: 'Payroll Report',
};

function toReportFilters(f: ReportExportJobData['filters']): ReportFilters {
  return {
    branchId: f.branchId ? BigInt(f.branchId) : undefined,
    departmentId: f.departmentId ? BigInt(f.departmentId) : undefined,
    employeeTypeId: f.employeeTypeId ? BigInt(f.employeeTypeId) : undefined,
    employeeId: f.employeeId ? BigInt(f.employeeId) : undefined,
    status: f.status,
    startDate: f.startDate ? new Date(f.startDate) : undefined,
    endDate: f.endDate ? new Date(f.endDate) : undefined,
    allowedBranchIds: f.allowedBranchIds === 'ALL' ? 'ALL' : f.allowedBranchIds?.map((b) => BigInt(b)),
  };
}

export const reportExportWorker = new Worker<ReportExportJobData>(
  'report-export',
  async (job: Job<ReportExportJobData>) => {
    const asyncJobId = BigInt(job.data.asyncJobId);
    await markRunning(asyncJobId);

    try {
      const rows = await REPORT_FNS[job.data.reportType](toReportFilters(job.data.filters));
      const format = job.data.format ?? 'csv';

      let buffer: Buffer;
      let extension: string;
      if (format === 'pdf') {
        buffer = await renderTablePdf(REPORT_TITLES[job.data.reportType], rows as Record<string, unknown>[]);
        extension = 'pdf';
      } else {
        buffer = Buffer.from(toCsv(rows as Record<string, unknown>[]), 'utf-8');
        extension = 'csv';
      }

      const storageKey = `exports/${job.data.reportType}-${job.data.asyncJobId}.${extension}`;
      saveFile(storageKey, buffer);

      const downloadToken = signDownloadToken(storageKey, job.data.asyncJobId);
      const result = {
        rowCount: rows.length,
        format,
        storageKey,
        downloadUrl: `/api/v1/reports/exports/${job.data.asyncJobId}/download?token=${downloadToken}`,
      };
      await markCompleted(asyncJobId, result);
      return result;
    } catch (err: any) {
      await markFailed(asyncJobId, err.message ?? 'Unknown error');
      throw err;
    }
  },
  { connection: redisConnection, concurrency: 2 }
);

reportExportWorker.on('failed', (job, err) => {
  console.error(`report-export job ${job?.id} failed:`, err.message);
});
