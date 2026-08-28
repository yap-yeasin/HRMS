import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission, requireBranchAccess } from '../../middleware/auth';
import { ok, accepted } from '../../utils/response';
import { createJob, serializeJob } from '../../utils/asyncJob';
import { attendanceProcessingQueue } from '../../queue/queues';

const router = Router();
router.use(authenticate);

function serialize(record: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(record)) out[k] = typeof v === 'bigint' ? String(v) : v;
  return out;
}

// GET /attendance/raw-logs
router.get(
  '/raw-logs',
  requirePermission('attendance.view'),
  requireBranchAccess('branch_id'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.branch_id) where.branchId = BigInt(String(req.query.branch_id));
    if (req.query.employee_id) where.employeeId = BigInt(String(req.query.employee_id));
    if (req.query.start_date || req.query.end_date) {
      where.punchDatetime = {};
      if (req.query.start_date) where.punchDatetime.gte = new Date(String(req.query.start_date));
      if (req.query.end_date) where.punchDatetime.lte = new Date(String(req.query.end_date));
    }
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10));
    const pageSize = Math.min(200, Math.max(1, parseInt(String(req.query.page_size ?? '50'), 10)));

    const [items, total] = await Promise.all([
      prisma.attendanceRawLog.findMany({ where, skip: (page - 1) * pageSize, take: pageSize, orderBy: { punchDatetime: 'desc' } }),
      prisma.attendanceRawLog.count({ where }),
    ]);
    return ok(res, items.map(serialize), 'OK', { page, page_size: pageSize, total });
  })
);

// GET /attendance/daily
router.get(
  '/daily',
  requirePermission('attendance.view'),
  requireBranchAccess('branch_id'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.branch_id) where.branchId = BigInt(String(req.query.branch_id));
    if (req.query.employee_id) where.employeeId = BigInt(String(req.query.employee_id));
    if (req.query.status) where.status = String(req.query.status);
    if (req.query.start_date || req.query.end_date) {
      where.attendanceDate = {};
      if (req.query.start_date) where.attendanceDate.gte = new Date(String(req.query.start_date));
      if (req.query.end_date) where.attendanceDate.lte = new Date(String(req.query.end_date));
    }
    if (!req.auth!.branchIds.includes('*') && !where.branchId) {
      where.branchId = { in: req.auth!.branchIds.map((b) => BigInt(b)) };
    }

    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10));
    const pageSize = Math.min(200, Math.max(1, parseInt(String(req.query.page_size ?? '50'), 10)));

    const [items, total] = await Promise.all([
      prisma.attendanceDaily.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ attendanceDate: 'desc' }, { employeeId: 'asc' }],
        include: { employee: { select: { fullName: true, employeeNo: true } }, shift: { select: { name: true, code: true } } },
      }),
      prisma.attendanceDaily.count({ where }),
    ]);
    return ok(res, items.map(serialize), 'OK', { page, page_size: pageSize, total });
  })
);

// POST /attendance/process — queues a batch calculation job for a branch + date range
const processSchema = z.object({
  branch_id: z.string(),
  start_date: z.string(),
  end_date: z.string(),
});

router.post(
  '/process',
  requirePermission('attendance.process'),
  requireBranchAccess('branch_id'),
  asyncHandler(async (req, res) => {
    const input = processSchema.parse(req.body);
    const job = await createJob({
      jobType: 'attendance_processing',
      requestedBy: req.auth ? BigInt(req.auth.sub) : undefined,
      branchId: BigInt(input.branch_id),
      paramsJson: input,
    });

    await attendanceProcessingQueue.add('process', {
      asyncJobId: String(job.id),
      branchId: input.branch_id,
      startDate: input.start_date,
      endDate: input.end_date,
    });

    return accepted(res, { job_id: String(job.id) }, 'Attendance processing queued');
  })
);

// GET /attendance/process/:job_id
router.get(
  '/process/:job_id',
  requirePermission('attendance.view'),
  asyncHandler(async (req, res) => {
    const job = await prisma.asyncJob.findUnique({ where: { id: BigInt(req.params.job_id) } });
    if (!job) throw Errors.notFound('Job not found');
    return ok(res, serializeJob(job));
  })
);

// GET /attendance/:employee_id/history
router.get(
  '/:employee_id/history',
  requirePermission('attendance.view'),
  asyncHandler(async (req, res) => {
    const where: any = { employeeId: BigInt(req.params.employee_id) };
    if (req.query.start_date || req.query.end_date) {
      where.attendanceDate = {};
      if (req.query.start_date) where.attendanceDate.gte = new Date(String(req.query.start_date));
      if (req.query.end_date) where.attendanceDate.lte = new Date(String(req.query.end_date));
    }
    const items = await prisma.attendanceDaily.findMany({ where, orderBy: { attendanceDate: 'desc' }, take: 100 });
    return ok(res, items.map(serialize));
  })
);

// GET /attendance/exceptions
router.get(
  '/exceptions',
  requirePermission('attendance.view'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.branch_id) {
      where.attendanceDaily = { branchId: BigInt(String(req.query.branch_id)) };
    }
    if (req.query.status) where.status = String(req.query.status);

    const exceptions = await prisma.attendanceException.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { attendanceDaily: { include: { employee: { select: { fullName: true, employeeNo: true } } } } },
    });
    return ok(res, exceptions.map(serialize));
  })
);

// ---------------------------------------------------------------------------
// Regularization
// ---------------------------------------------------------------------------

const regularizationSchema = z.object({
  requested_in: z.string().optional(),
  requested_out: z.string().optional(),
  reason: z.string().min(1),
  attachment_path: z.string().optional(),
});

router.post(
  '/:attendance_id/regularization',
  requirePermission('attendance.regularize'),
  asyncHandler(async (req, res) => {
    const input = regularizationSchema.parse(req.body);
    const attendanceDaily = await prisma.attendanceDaily.findUnique({ where: { id: BigInt(req.params.attendance_id) } });
    if (!attendanceDaily) throw Errors.notFound('Attendance record not found');

    const adjustment = await prisma.attendanceAdjustment.create({
      data: {
        attendanceDailyId: attendanceDaily.id,
        requestedBy: req.auth ? BigInt(req.auth.sub) : undefined,
        requestedIn: input.requested_in ? new Date(input.requested_in) : undefined,
        requestedOut: input.requested_out ? new Date(input.requested_out) : undefined,
        reason: input.reason,
        attachmentPath: input.attachment_path,
        status: 'PENDING',
      },
    });
    return ok(res, serialize(adjustment), 'Regularization submitted');
  })
);

router.post(
  '/regularizations/:id/approve',
  requirePermission('attendance.approve'),
  asyncHandler(async (req, res) => {
    const adjustment = await prisma.attendanceAdjustment.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!adjustment) throw Errors.notFound('Regularization request not found');
    if (adjustment.status !== 'PENDING') throw Errors.conflict('Only pending requests can be approved');

    const result = await prisma.$transaction(async (tx) => {
      const updatedAdjustment = await tx.attendanceAdjustment.update({
        where: { id: adjustment.id },
        data: {
          status: 'APPROVED',
          approvedBy: req.auth ? BigInt(req.auth.sub) : undefined,
          approvedAt: new Date(),
          appliedAt: new Date(),
        },
      });

      const attendanceUpdate: any = {};
      if (adjustment.requestedIn) attendanceUpdate.firstIn = adjustment.requestedIn;
      if (adjustment.requestedOut) attendanceUpdate.lastOut = adjustment.requestedOut;
      attendanceUpdate.exceptionStatus = 'NONE';

      const updatedDaily = await tx.attendanceDaily.update({
        where: { id: adjustment.attendanceDailyId },
        data: attendanceUpdate,
      });

      return { adjustment: updatedAdjustment, attendanceDaily: updatedDaily };
    });

    return ok(res, { adjustment: serialize(result.adjustment), attendance: serialize(result.attendanceDaily) }, 'Regularization approved');
  })
);

router.post(
  '/regularizations/:id/reject',
  requirePermission('attendance.reject'),
  asyncHandler(async (req, res) => {
    const { reason } = z.object({ reason: z.string().optional() }).parse(req.body ?? {});
    const adjustment = await prisma.attendanceAdjustment.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!adjustment) throw Errors.notFound('Regularization request not found');
    if (adjustment.status !== 'PENDING') throw Errors.conflict('Only pending requests can be rejected');

    const updated = await prisma.attendanceAdjustment.update({
      where: { id: adjustment.id },
      data: {
        status: 'REJECTED',
        approvedBy: req.auth ? BigInt(req.auth.sub) : undefined,
        approvedAt: new Date(),
        reason: reason ? `${adjustment.reason ?? ''}\n[Rejected: ${reason}]` : adjustment.reason,
      },
    });
    return ok(res, serialize(updated), 'Regularization rejected');
  })
);

// ---------------------------------------------------------------------------
// Finalize / unfinalize
// ---------------------------------------------------------------------------

const finalizeSchema = z.object({
  branch_id: z.string(),
  start_date: z.string(),
  end_date: z.string(),
});

router.post(
  '/finalize',
  requirePermission('attendance.finalize'),
  requireBranchAccess('branch_id'),
  asyncHandler(async (req, res) => {
    const input = finalizeSchema.parse(req.body);
    const result = await prisma.attendanceDaily.updateMany({
      where: {
        branchId: BigInt(input.branch_id),
        attendanceDate: { gte: new Date(input.start_date), lte: new Date(input.end_date) },
      },
      data: { finalized: true, finalizedAt: new Date(), locked: true },
    });
    return ok(res, { updated: result.count }, 'Attendance finalized and locked');
  })
);

// POST /attendance/unfinalize — elevated permission + mandatory audit reason
// per API spec §11.
const unfinalizeSchema = z.object({
  branch_id: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  reason: z.string().min(10, 'A detailed reason (10+ characters) is required to unfinalize attendance'),
});

router.post(
  '/unfinalize',
  requirePermission('attendance.configure'),
  requireBranchAccess('branch_id'),
  asyncHandler(async (req, res) => {
    const input = unfinalizeSchema.parse(req.body);

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.attendanceDaily.updateMany({
        where: {
          branchId: BigInt(input.branch_id),
          attendanceDate: { gte: new Date(input.start_date), lte: new Date(input.end_date) },
        },
        data: { finalized: false, locked: false },
      });

      await tx.auditLog.create({
        data: {
          userId: req.auth ? BigInt(req.auth.sub) : undefined,
          branchId: BigInt(input.branch_id),
          moduleCode: 'attendance',
          actionCode: 'unfinalize',
          entityType: 'attendance_daily',
          newValues: { start_date: input.start_date, end_date: input.end_date, reason: input.reason } as any,
        },
      });

      return updated;
    });

    return ok(res, { updated: result.count }, 'Attendance unfinalized — audit entry recorded');
  })
);

export default router;
