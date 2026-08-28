import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission } from '../../middleware/auth';
import { ok, accepted } from '../../utils/response';
import { createJob, serializeJob } from '../../utils/asyncJob';
import { reportExportQueue } from '../../queue/queues';
import { readFile, verifyDownloadToken } from '../../utils/documentStorage';
import {
  getEmployeeReport,
  getAttendanceReport,
  getLeaveReport,
  getOvertimeReport,
  getPayrollReport,
  type ReportFilters,
} from './reports.service';

const router = Router();
router.use(authenticate);

const filterQuerySchema = z.object({
  branch_id: z.string().optional(),
  department_id: z.string().optional(),
  employee_type_id: z.string().optional(),
  employee_id: z.string().optional(),
  status: z.string().optional(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
});

function buildFilters(req: any): ReportFilters {
  const q = filterQuerySchema.parse(req.query);
  const allowedBranchIds: bigint[] | 'ALL' = req.auth.branchIds.includes('*') ? 'ALL' : req.auth.branchIds.map((b: string) => BigInt(b));

  return {
    branchId: q.branch_id ? BigInt(q.branch_id) : undefined,
    departmentId: q.department_id ? BigInt(q.department_id) : undefined,
    employeeTypeId: q.employee_type_id ? BigInt(q.employee_type_id) : undefined,
    employeeId: q.employee_id ? BigInt(q.employee_id) : undefined,
    status: q.status,
    startDate: q.start_date ? new Date(q.start_date) : undefined,
    endDate: q.end_date ? new Date(q.end_date) : undefined,
    allowedBranchIds,
  };
}

router.get('/employees', requirePermission('reports.view'), asyncHandler(async (req, res) => ok(res, await getEmployeeReport(buildFilters(req)))));
router.get('/attendance', requirePermission('reports.view'), asyncHandler(async (req, res) => ok(res, await getAttendanceReport(buildFilters(req)))));
router.get('/leave', requirePermission('reports.view'), asyncHandler(async (req, res) => ok(res, await getLeaveReport(buildFilters(req)))));
router.get('/overtime', requirePermission('reports.view'), asyncHandler(async (req, res) => ok(res, await getOvertimeReport(buildFilters(req)))));
router.get('/payroll', requirePermission('reports.view'), asyncHandler(async (req, res) => ok(res, await getPayrollReport(buildFilters(req)))));

const exportSchema = z.object({
  report_type: z.enum(['employees', 'attendance', 'leave', 'overtime', 'payroll']),
  format: z.enum(['csv', 'pdf']).default('csv'),
  filters: filterQuerySchema.default({}),
});

router.post(
  '/exports',
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    const input = exportSchema.parse(req.body);
    const allowedBranchIds = req.auth!.branchIds.includes('*') ? 'ALL' : req.auth!.branchIds;

    const job = await createJob({
      jobType: 'report_export',
      requestedBy: req.auth ? BigInt(req.auth.sub) : undefined,
      paramsJson: input,
    });

    await reportExportQueue.add('export', {
      asyncJobId: String(job.id),
      reportType: input.report_type,
      format: input.format,
      filters: { ...input.filters, allowedBranchIds },
    });

    return accepted(res, { job_id: String(job.id) }, 'Export queued');
  })
);

router.get(
  '/exports/:job_id',
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    const job = await prisma.asyncJob.findUnique({ where: { id: BigInt(req.params.job_id) } });
    if (!job) throw Errors.notFound('Job not found');
    return ok(res, serializeJob(job));
  })
);

router.get(
  '/exports/:job_id/download',
  asyncHandler(async (req, res) => {
    const token = String(req.query.token ?? '');
    let payload: { storageKey: string; documentId: string };
    try {
      payload = verifyDownloadToken(token);
    } catch {
      throw Errors.unauthenticated('Invalid or expired download link');
    }
    if (payload.documentId !== req.params.job_id) throw Errors.forbidden('Token does not match this export');

    const buffer = readFile(payload.storageKey);
    const isPdf = payload.storageKey.endsWith('.pdf');
    res.setHeader('Content-Type', isPdf ? 'application/pdf' : 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="export-${req.params.job_id}.${isPdf ? 'pdf' : 'csv'}"`);
    return res.send(buffer);
  })
);

export default router;
