import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { buildCrudRouter } from '../../utils/crudFactory';
import { Router } from 'express';
import { authenticate, requirePermission } from '../../middleware/auth';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { ok } from '../../utils/response';

const createSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  branch_type: z.string().max(50).optional(),
  address: z.string().optional(),
  city: z.string().max(100).optional(),
  state_province: z.string().max(100).optional(),
  country: z.string().max(100).optional(),
  postal_code: z.string().max(20).optional(),
  phone: z.string().max(50).optional(),
  email: z.string().email().optional(),
  timezone: z.string().optional(),
  opening_date: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

const router: Router = buildCrudRouter({
  model: prisma.branch,
  permissionModule: 'branches',
  createSchema,
  updateSchema: createSchema.partial(),
  isBranchEntity: true, // branches themselves aren't scoped to a branch — they ARE the scope unit
  filterFields: ['company_id'],
});

// GET /branches/:id/dependencies — per API spec §5: departments, designations,
// employee types, shifts, calendars, policies, devices, payroll groups for this branch.
router.get(
  '/:id/dependencies',
  authenticate,
  requirePermission('branches.view'),
  asyncHandler(async (req, res) => {
    const branchId = BigInt(req.params.id);
    const branch = await prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw Errors.notFound('Branch not found');

    const [departments, designations] = await Promise.all([
      prisma.department.findMany({ where: { OR: [{ branchId }, { branchId: null }] } }),
      prisma.designation.findMany({ where: { OR: [{ branchId }, { branchId: null }] } }),
    ]);

    // NOTE: shifts, holiday_calendars, attendance/leave/payroll policies, devices,
    // and payroll_groups will be added here once their Phase 3/4/6 modules exist.
    return ok(res, {
      departments: departments.map((d) => ({ ...d, id: String(d.id) })),
      designations: designations.map((d) => ({ ...d, id: String(d.id) })),
    });
  })
);

export default router;
