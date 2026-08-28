import { Router } from 'express';
import { z } from 'zod';
import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../../config/prisma';
import { buildCrudRouter } from '../../utils/crudFactory';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission } from '../../middleware/auth';
import { ok, created } from '../../utils/response';

function serialize(record: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(record)) {
    if (typeof v === 'bigint') out[k] = String(v);
    else if (v instanceof Decimal) out[k] = v.toString();
    else out[k] = v;
  }
  return out;
}

const loanTypeSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  interest_method: z.string().max(30).optional(),
  default_interest_rate: z.number().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const loanTypesRouter: Router = buildCrudRouter({
  model: prisma.loanType,
  permissionModule: 'payroll',
  createSchema: loanTypeSchema,
  updateSchema: loanTypeSchema.partial(),
  branchScoped: false,
  filterFields: ['company_id'],
});

export const loansRouter: Router = Router();
loansRouter.use(authenticate);

const loanSchema = z.object({
  employee_id: z.string().transform((v) => BigInt(v)),
  loan_type_id: z.string().transform((v) => BigInt(v)),
  principal_amount: z.number(),
  interest_amount: z.number().default(0),
  installments: z.number().int().min(1),
  payroll_period_ids: z.array(z.string()).min(1),
});

loansRouter.post(
  '/',
  requirePermission('payroll.create'),
  asyncHandler(async (req, res) => {
    const input = loanSchema.parse(req.body);
    if (input.payroll_period_ids.length !== input.installments) {
      throw Errors.badRequest('payroll_period_ids length must match installments count');
    }

    const totalAmount = new Decimal(input.principal_amount).plus(input.interest_amount);
    const installmentAmount = totalAmount.dividedBy(input.installments);

    const loan = await prisma.$transaction(async (tx) => {
      const createdLoan = await tx.employeeLoan.create({
        data: {
          employeeId: input.employee_id,
          loanTypeId: input.loan_type_id,
          principalAmount: new Decimal(input.principal_amount),
          interestAmount: new Decimal(input.interest_amount),
          totalAmount,
          installmentAmount,
          outstandingAmount: totalAmount,
          status: 'PENDING',
        },
      });

      for (const periodId of input.payroll_period_ids) {
        await tx.loanInstallment.create({
          data: { employeeLoanId: createdLoan.id, payrollPeriodId: BigInt(periodId), dueAmount: installmentAmount },
        });
      }

      return createdLoan;
    });

    return created(res, serialize(loan));
  })
);

loansRouter.get(
  '/',
  requirePermission('payroll.view'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.employee_id) where.employeeId = BigInt(String(req.query.employee_id));
    if (req.query.status) where.status = String(req.query.status);
    const loans = await prisma.employeeLoan.findMany({ where, include: { loanType: true }, orderBy: { id: 'desc' } });
    return ok(res, loans.map(serialize));
  })
);

loansRouter.post(
  '/:id/approve',
  requirePermission('payroll.approve'),
  asyncHandler(async (req, res) => {
    const loan = await prisma.employeeLoan.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!loan) throw Errors.notFound('Loan not found');
    if (loan.status !== 'PENDING') throw Errors.conflict('Only pending loans can be approved');

    const updated = await prisma.employeeLoan.update({
      where: { id: loan.id },
      data: { status: 'ACTIVE', approvedBy: req.auth ? BigInt(req.auth.sub) : undefined },
    });
    return ok(res, serialize(updated), 'Loan approved');
  })
);

loansRouter.get(
  '/:id/schedule',
  requirePermission('payroll.view'),
  asyncHandler(async (req, res) => {
    const installments = await prisma.loanInstallment.findMany({ where: { employeeLoanId: BigInt(req.params.id) }, orderBy: { id: 'asc' } });
    return ok(res, installments.map(serialize));
  })
);

export const salaryAdvancesRouter: Router = Router();
salaryAdvancesRouter.use(authenticate);

const advanceSchema = z.object({
  employee_id: z.string().transform((v) => BigInt(v)),
  amount: z.number(),
  recovery_month: z.string(),
  reason: z.string().optional(),
});

salaryAdvancesRouter.post(
  '/',
  requirePermission('payroll.create'),
  asyncHandler(async (req, res) => {
    const input = advanceSchema.parse(req.body);
    const advance = await prisma.salaryAdvance.create({
      data: {
        employeeId: input.employee_id,
        amount: new Decimal(input.amount),
        recoveryMonth: new Date(input.recovery_month),
        reason: input.reason,
      },
    });
    return created(res, serialize(advance));
  })
);

salaryAdvancesRouter.get(
  '/',
  requirePermission('payroll.view'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.employee_id) where.employeeId = BigInt(String(req.query.employee_id));
    if (req.query.status) where.status = String(req.query.status);
    const advances = await prisma.salaryAdvance.findMany({ where, orderBy: { id: 'desc' } });
    return ok(res, advances.map(serialize));
  })
);

salaryAdvancesRouter.post(
  '/:id/approve',
  requirePermission('payroll.approve'),
  asyncHandler(async (req, res) => {
    const advance = await prisma.salaryAdvance.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!advance) throw Errors.notFound('Salary advance not found');
    if (advance.status !== 'PENDING') throw Errors.conflict('Only pending advances can be approved');

    const updated = await prisma.salaryAdvance.update({
      where: { id: advance.id },
      data: { status: 'APPROVED', approvedBy: req.auth ? BigInt(req.auth.sub) : undefined },
    });
    return ok(res, serialize(updated), 'Salary advance approved');
  })
);

export const bonusesRouter: Router = Router();
bonusesRouter.use(authenticate);

const bonusSchema = z.object({
  branch_id: z.string().transform((v) => BigInt(v)).optional(),
  name: z.string().min(1).max(255),
  bonus_type: z.string().max(50).optional(),
  calculation_method: z.string().max(50).optional(),
  effective_from: z.string(),
  effective_to: z.string().optional(),
});

bonusesRouter.post(
  '/',
  requirePermission('payroll.create'),
  asyncHandler(async (req, res) => {
    const input = bonusSchema.parse(req.body);
    const bonus = await prisma.bonus.create({
      data: {
        branchId: input.branch_id,
        name: input.name,
        bonusType: input.bonus_type,
        calculationMethod: input.calculation_method,
        effectiveFrom: new Date(input.effective_from),
        effectiveTo: input.effective_to ? new Date(input.effective_to) : undefined,
      },
    });
    return created(res, serialize(bonus));
  })
);

bonusesRouter.get(
  '/',
  requirePermission('payroll.view'),
  asyncHandler(async (req, res) => {
    const bonuses = await prisma.bonus.findMany({ orderBy: { id: 'desc' } });
    return ok(res, bonuses.map(serialize));
  })
);

const assignBonusSchema = z.object({
  employee_id: z.string().transform((v) => BigInt(v)),
  payroll_period_id: z.string().transform((v) => BigInt(v)).optional(),
  amount: z.number(),
});

bonusesRouter.post(
  '/:id/assign',
  requirePermission('payroll.assign'),
  asyncHandler(async (req, res) => {
    const input = assignBonusSchema.parse(req.body);
    const employeeBonus = await prisma.employeeBonus.create({
      data: {
        employeeId: input.employee_id,
        bonusId: BigInt(req.params.id),
        payrollPeriodId: input.payroll_period_id,
        amount: new Decimal(input.amount),
        status: 'APPROVED',
      },
    });
    return created(res, serialize(employeeBonus));
  })
);
