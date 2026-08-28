import { Router } from 'express';
import { z } from 'zod';
import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../../config/prisma';
import { buildCrudRouter } from '../../utils/crudFactory';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission, requireBranchAccess, restrictToSelf } from '../../middleware/auth';
import { ok, created, accepted } from '../../utils/response';
import { createJob, serializeJob } from '../../utils/asyncJob';
import { payrollRunQueue } from '../../queue/queues';
import { saveFile, signDownloadToken, readFile, verifyDownloadToken } from '../../utils/documentStorage';
import { notifyUser, findUserIdForEmployee } from '../notifications/notify';

function serialize(record: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(record)) {
    if (typeof v === 'bigint') out[k] = String(v);
    else if (v instanceof Decimal) out[k] = v.toString();
    else out[k] = v;
  }
  return out;
}

const payrollGroupSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  branch_id: z.string().transform((v) => BigInt(v)).optional(),
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  frequency: z.string().default('MONTHLY'),
  cutoff_day: z.number().int().optional(),
  pay_date_rule: z.string().max(50).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const payrollGroupsRouter: Router = buildCrudRouter({
  model: prisma.payrollGroup,
  permissionModule: 'payroll',
  createSchema: payrollGroupSchema,
  updateSchema: payrollGroupSchema.partial(),
  branchScoped: true,
  filterFields: ['company_id', 'branch_id'],
});

const componentSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  component_type: z.enum(['EARNING', 'DEDUCTION']),
  calculation_type: z.enum(['FIXED', 'PERCENTAGE', 'FORMULA']).default('FIXED'),
  taxable: z.boolean().default(true),
  pf_applicable: z.boolean().default(false),
  ot_base: z.boolean().default(false),
  attendance_affected: z.boolean().default(false),
  proration_allowed: z.boolean().default(true),
  formula: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const salaryComponentsRouter: Router = buildCrudRouter({
  model: prisma.salaryComponent,
  permissionModule: 'payroll',
  createSchema: componentSchema,
  updateSchema: componentSchema.partial(),
  branchScoped: false,
  filterFields: ['company_id'],
});

export const salaryStructuresRouter: Router = Router({ mergeParams: true });
salaryStructuresRouter.use(authenticate);

const structureSchema = z.object({
  effective_from: z.string(),
  effective_to: z.string().optional(),
  currency_code: z.string().default('BDT'),
  gross_salary: z.number(),
  details: z
    .array(
      z.object({
        salary_component_id: z.string().transform((v) => BigInt(v)),
        amount: z.number().optional(),
        percentage: z.number().optional(),
      })
    )
    .default([]),
});

salaryStructuresRouter.post(
  '/',
  requirePermission('payroll.create'),
  asyncHandler(async (req, res) => {
    const input = structureSchema.parse(req.body);
    const employeeId = BigInt(req.params.id);

    const previous = await prisma.salaryStructure.findFirst({ where: { employeeId, status: 'ACTIVE' }, orderBy: { versionNo: 'desc' } });

    const structure = await prisma.$transaction(async (tx) => {
      if (previous && !previous.effectiveTo) {
        await tx.salaryStructure.update({
          where: { id: previous.id },
          data: { effectiveTo: new Date(new Date(input.effective_from).getTime() - 24 * 60 * 60 * 1000) },
        });
      }

      const createdStructure = await tx.salaryStructure.create({
        data: {
          employeeId,
          effectiveFrom: new Date(input.effective_from),
          effectiveTo: input.effective_to ? new Date(input.effective_to) : undefined,
          currencyCode: input.currency_code,
          grossSalary: new Decimal(input.gross_salary),
          versionNo: (previous?.versionNo ?? 0) + 1,
        },
      });

      for (const detail of input.details) {
        await tx.salaryStructureDetail.create({
          data: {
            salaryStructureId: createdStructure.id,
            salaryComponentId: detail.salary_component_id,
            amount: detail.amount !== undefined ? new Decimal(detail.amount) : undefined,
            percentage: detail.percentage !== undefined ? new Decimal(detail.percentage) : undefined,
          },
        });
      }

      return createdStructure;
    });

    return created(res, serialize(structure));
  })
);

salaryStructuresRouter.get(
  '/',
  requirePermission('payroll.view'),
  asyncHandler(async (req, res) => {
    const structures = await prisma.salaryStructure.findMany({
      where: { employeeId: BigInt(req.params.id) },
      include: { details: { include: { salaryComponent: true } } },
      orderBy: { effectiveFrom: 'desc' },
    });
    return ok(res, structures.map(serialize));
  })
);

export const payrollPeriodsRouter: Router = Router();
payrollPeriodsRouter.use(authenticate);

const periodSchema = z.object({
  payroll_group_id: z.string().transform((v) => BigInt(v)),
  period_start: z.string(),
  period_end: z.string(),
  pay_date: z.string().optional(),
});

payrollPeriodsRouter.post(
  '/',
  requirePermission('payroll.create'),
  asyncHandler(async (req, res) => {
    const input = periodSchema.parse(req.body);
    const period = await prisma.payrollPeriod.create({
      data: {
        payrollGroupId: input.payroll_group_id,
        periodStart: new Date(input.period_start),
        periodEnd: new Date(input.period_end),
        payDate: input.pay_date ? new Date(input.pay_date) : undefined,
      },
    });
    return created(res, serialize(period));
  })
);

payrollPeriodsRouter.get(
  '/',
  requirePermission('payroll.view'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.payroll_group_id) where.payrollGroupId = BigInt(String(req.query.payroll_group_id));
    const periods = await prisma.payrollPeriod.findMany({ where, orderBy: { periodStart: 'desc' } });
    return ok(res, periods.map(serialize));
  })
);

export const payrollRunsRouter: Router = Router();
payrollRunsRouter.use(authenticate);

const runSchema = z.object({
  payroll_period_id: z.string(),
  branch_id: z.string().optional(),
});

payrollRunsRouter.post(
  '/',
  requirePermission('payroll.process'),
  asyncHandler(async (req, res) => {
    const input = runSchema.parse(req.body);
    const run = await prisma.payrollRun.create({
      data: { payrollPeriodId: BigInt(input.payroll_period_id), branchId: input.branch_id ? BigInt(input.branch_id) : undefined, startedAt: new Date() },
    });

    const job = await createJob({
      jobType: 'payroll_run',
      requestedBy: req.auth ? BigInt(req.auth.sub) : undefined,
      branchId: input.branch_id ? BigInt(input.branch_id) : undefined,
      paramsJson: { payrollRunId: String(run.id) },
    });

    await payrollRunQueue.add('run', { asyncJobId: String(job.id), payrollRunId: String(run.id) });

    return accepted(res, { run_id: String(run.id), job_id: String(job.id) }, 'Payroll run queued');
  })
);

payrollRunsRouter.get(
  '/:id',
  requirePermission('payroll.view'),
  asyncHandler(async (req, res) => {
    const run = await prisma.payrollRun.findUnique({ where: { id: BigInt(req.params.id) }, include: { payrollPeriod: true } });
    if (!run) throw Errors.notFound('Payroll run not found');
    return ok(res, serialize(run));
  })
);

payrollRunsRouter.get(
  '/:id/employees',
  requirePermission('payroll.view'),
  requireBranchAccess('branch_id'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10));
    const pageSize = Math.min(200, Math.max(1, parseInt(String(req.query.page_size ?? '50'), 10)));

    const where: any = { payrollRunId: BigInt(req.params.id) };
    if (!req.auth!.branchIds.includes('*')) where.branchId = { in: req.auth!.branchIds.map((b) => BigInt(b)) };

    const [items, total] = await Promise.all([
      prisma.payrollEmployeeResult.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { employee: { select: { fullName: true, employeeNo: true } } },
      }),
      prisma.payrollEmployeeResult.count({ where }),
    ]);
    return ok(res, items.map(serialize), 'OK', { page, page_size: pageSize, total });
  })
);

payrollRunsRouter.get(
  '/:id/employees/:employeeId',
  requirePermission('payroll.view'),
  asyncHandler(async (req, res) => {
    const result = await prisma.payrollEmployeeResult.findFirst({
      where: { payrollRunId: BigInt(req.params.id), employeeId: BigInt(req.params.employeeId) },
      include: { componentResults: { include: { salaryComponent: true } }, employee: { select: { fullName: true, employeeNo: true } } },
    });
    if (!result) throw Errors.notFound('Payroll result not found for this employee in this run');
    return ok(res, serialize(result));
  })
);

payrollRunsRouter.post(
  '/:id/validate',
  requirePermission('payroll.validate'),
  asyncHandler(async (req, res) => {
    const run = await prisma.payrollRun.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!run) throw Errors.notFound('Payroll run not found');
    if (run.status !== 'DRAFT') throw Errors.conflict('Only draft runs can be validated');

    const negativeResults = await prisma.payrollEmployeeResult.findMany({
      where: { payrollRunId: run.id, netSalary: { lt: 0 } },
      select: { id: true, employeeId: true, netSalary: true },
    });

    const updated = await prisma.payrollRun.update({ where: { id: run.id }, data: { status: 'VALIDATED' } });
    return ok(res, {
      run: serialize(updated),
      warnings: negativeResults.length > 0 ? [`${negativeResults.length} employee(s) have a negative net salary — review before approving`] : [],
    });
  })
);

payrollRunsRouter.post(
  '/:id/approve',
  requirePermission('payroll.approve'),
  asyncHandler(async (req, res) => {
    const run = await prisma.payrollRun.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!run) throw Errors.notFound('Payroll run not found');
    if (run.status !== 'VALIDATED') throw Errors.conflict('Only validated runs can be approved');

    const updated = await prisma.payrollRun.update({
      where: { id: run.id },
      data: { status: 'APPROVED', approvedBy: req.auth ? BigInt(req.auth.sub) : undefined, approvedAt: new Date() },
    });
    return ok(res, serialize(updated), 'Payroll run approved');
  })
);

payrollRunsRouter.post(
  '/:id/lock',
  requirePermission('payroll.lock'),
  asyncHandler(async (req, res) => {
    const run = await prisma.payrollRun.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!run) throw Errors.notFound('Payroll run not found');
    if (run.status !== 'APPROVED') throw Errors.conflict('Only approved runs can be locked');

    const updated = await prisma.$transaction(async (tx) => {
      const locked = await tx.payrollRun.update({
        where: { id: run.id },
        data: { status: 'LOCKED', lockedBy: req.auth ? BigInt(req.auth.sub) : undefined, lockedAt: new Date() },
      });
      await tx.payrollPeriod.update({ where: { id: run.payrollPeriodId }, data: { status: 'LOCKED', lockedAt: new Date(), lockedBy: req.auth ? BigInt(req.auth.sub) : undefined } });
      return locked;
    });
    return ok(res, serialize(updated), 'Payroll run locked');
  })
);

const reopenSchema = z.object({ reason: z.string().min(10, 'A detailed reason (10+ characters) is required to reopen a locked payroll run') });

payrollRunsRouter.post(
  '/:id/reopen',
  requirePermission('payroll.reopen'),
  asyncHandler(async (req, res) => {
    const input = reopenSchema.parse(req.body);
    const run = await prisma.payrollRun.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!run) throw Errors.notFound('Payroll run not found');
    if (run.status !== 'LOCKED') throw Errors.conflict('Only locked runs can be reopened');

    const updated = await prisma.$transaction(async (tx) => {
      const reopened = await tx.payrollRun.update({ where: { id: run.id }, data: { status: 'APPROVED', lockedAt: null, lockedBy: null } });
      await tx.payrollPeriod.update({ where: { id: run.payrollPeriodId }, data: { status: 'OPEN', lockedAt: null, lockedBy: null } });
      await tx.auditLog.create({
        data: {
          userId: req.auth ? BigInt(req.auth.sub) : undefined,
          moduleCode: 'payroll',
          actionCode: 'reopen',
          entityType: 'payroll_run',
          entityId: run.id,
          newValues: { reason: input.reason } as any,
        },
      });
      return reopened;
    });
    return ok(res, serialize(updated), 'Payroll run reopened — audit entry recorded');
  })
);

export const payslipsRouter: Router = Router();
payslipsRouter.use(authenticate);

payslipsRouter.post(
  '/generate/:resultId',
  requirePermission('payroll.process'),
  asyncHandler(async (req, res) => {
    const result = await prisma.payrollEmployeeResult.findUnique({
      where: { id: BigInt(req.params.resultId) },
      include: { employee: true, componentResults: { include: { salaryComponent: true } }, payrollRun: { include: { payrollPeriod: true } } },
    });
    if (!result) throw Errors.notFound('Payroll result not found');

    const lines = [
      `Payslip — ${result.employee.fullName} (${result.employee.employeeNo})`,
      `Period: ${result.payrollRun.payrollPeriod.periodStart.toISOString().slice(0, 10)} to ${result.payrollRun.payrollPeriod.periodEnd.toISOString().slice(0, 10)}`,
      '',
      ...result.componentResults.map((c) => `${c.salaryComponent.name}: ${c.amount.toString()}`),
      '',
      `Gross earnings: ${result.grossEarnings.toString()}`,
      `Overtime: ${result.totalOt.toString()}`,
      `Bonus: ${result.totalBonus.toString()}`,
      `Total deductions: ${result.totalDeduction.toString()}`,
      `Net salary: ${result.netSalary.toString()}`,
    ];
    const content = Buffer.from(lines.join('\n'), 'utf-8');
    const storageKey = `payslips/${result.employeeId}/${result.id}.txt`;
    saveFile(storageKey, content);

    const payslipNo = `PS-${result.payrollRun.payrollPeriodId}-${result.employeeId}`;
    const payslip = await prisma.payslip.upsert({
      where: { payrollEmployeeResultId: result.id },
      update: { storageKey, generatedAt: new Date() },
      create: { payrollEmployeeResultId: result.id, payslipNo, storageKey },
    });

    const notifyUserId = await findUserIdForEmployee(result.employeeId);
    if (notifyUserId) {
      await notifyUser({
        userId: notifyUserId,
        type: 'payslip.generated',
        title: 'Payslip available',
        message: `Your payslip for ${result.payrollRun.payrollPeriod.periodStart.toISOString().slice(0, 10)} to ${result.payrollRun.payrollPeriod.periodEnd.toISOString().slice(0, 10)} is ready.`,
        referenceType: 'payslip',
        referenceId: payslip.id,
      });
    }

    return created(res, serialize(payslip));
  })
);

payslipsRouter.get(
  '/:id',
  requirePermission('payroll.view'),
  asyncHandler(async (req, res) => {
    const payslip = await prisma.payslip.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!payslip) throw Errors.notFound('Payslip not found');
    return ok(res, {
      ...serialize(payslip),
      downloadUrl: `/api/v1/payroll/payslips/${payslip.id}/download?token=${signDownloadToken(payslip.storageKey, String(payslip.id))}`,
    });
  })
);

payslipsRouter.get(
  '/:id/download',
  asyncHandler(async (req, res) => {
    const token = String(req.query.token ?? '');
    let payload: { storageKey: string; documentId: string };
    try {
      payload = verifyDownloadToken(token);
    } catch {
      throw Errors.unauthenticated('Invalid or expired download link');
    }
    if (payload.documentId !== req.params.id) throw Errors.forbidden('Token does not match payslip');

    const payslip = await prisma.payslip.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!payslip) throw Errors.notFound('Payslip not found');

    const buffer = readFile(payslip.storageKey);
    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Content-Disposition', `attachment; filename="${payslip.payslipNo}.txt"`);
    await prisma.payslip.update({ where: { id: payslip.id }, data: { downloadedAt: new Date() } });
    return res.send(buffer);
  })
);

export const employeePayslipsRouter: Router = Router({ mergeParams: true });
employeePayslipsRouter.use(authenticate);

employeePayslipsRouter.get(
  '/',
  requirePermission('payroll.view'),
  restrictToSelf('id'),
  asyncHandler(async (req, res) => {
    const payslips = await prisma.payslip.findMany({
      where: { payrollEmployeeResult: { employeeId: BigInt(req.params.id) } },
      orderBy: { generatedAt: 'desc' },
    });
    return ok(res, payslips.map(serialize));
  })
);

export const payrollJobsRouter: Router = Router();
payrollJobsRouter.use(authenticate);
payrollJobsRouter.get(
  '/:job_id',
  requirePermission('payroll.view'),
  asyncHandler(async (req, res) => {
    const job = await prisma.asyncJob.findUnique({ where: { id: BigInt(req.params.job_id) } });
    if (!job) throw Errors.notFound('Job not found');
    return ok(res, serializeJob(job));
  })
);
