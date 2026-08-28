import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission } from '../../middleware/auth';
import { ok, created } from '../../utils/response';

const router = Router();
router.use(authenticate);

const upsertSchema = z.object({
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  legal_name: z.string().max(255).optional(),
  tax_id: z.string().max(100).optional(),
  registration_no: z.string().max(100).optional(),
  phone: z.string().max(50).optional(),
  email: z.string().email().optional(),
  address: z.string().optional(),
  timezone: z.string().optional(),
  currency_code: z.string().max(10).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

// GET /companies
router.get(
  '/',
  requirePermission('companies.view'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.page_size ?? '20'), 10)));

    const [items, total] = await Promise.all([
      prisma.company.findMany({ skip: (page - 1) * pageSize, take: pageSize, orderBy: { id: 'asc' } }),
      prisma.company.count(),
    ]);

    return ok(res, serializeMany(items), 'OK', { page, page_size: pageSize, total });
  })
);

// POST /companies
router.post(
  '/',
  requirePermission('companies.create'),
  asyncHandler(async (req, res) => {
    const input = upsertSchema.parse(req.body);
    const company = await prisma.company.create({ data: input as any });
    return created(res, serialize(company));
  })
);

// GET /companies/:id
router.get(
  '/:id',
  requirePermission('companies.view'),
  asyncHandler(async (req, res) => {
    const company = await prisma.company.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!company) throw Errors.notFound('Company not found');
    return ok(res, serialize(company));
  })
);

// PUT /companies/:id
router.put(
  '/:id',
  requirePermission('companies.edit'),
  asyncHandler(async (req, res) => {
    const input = upsertSchema.partial().parse(req.body);
    const company = await prisma.company.update({ where: { id: BigInt(req.params.id) }, data: input as any });
    return ok(res, serialize(company), 'Updated');
  })
);

function serialize(c: any) {
  return { ...c, id: String(c.id) };
}
function serializeMany(list: any[]) {
  return list.map(serialize);
}

export default router;
