import { Router } from 'express';
import { prisma } from '../../config/prisma';
import { asyncHandler } from '../../middleware/errorHandler';
import { authenticate, requirePermission } from '../../middleware/auth';
import { ok } from '../../utils/response';

const router = Router();
router.use(authenticate);

function serialize(record: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(record)) out[k] = typeof v === 'bigint' ? String(v) : v;
  return out;
}

router.get(
  '/',
  requirePermission('audit.view'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.user_id) where.userId = BigInt(String(req.query.user_id));
    if (req.query.branch_id) where.branchId = BigInt(String(req.query.branch_id));
    if (req.query.module_code) where.moduleCode = String(req.query.module_code);
    if (req.query.action_code) where.actionCode = String(req.query.action_code);
    if (req.query.entity_type) where.entityType = String(req.query.entity_type);
    if (req.query.start_date || req.query.end_date) {
      where.createdAt = {};
      if (req.query.start_date) where.createdAt.gte = new Date(String(req.query.start_date));
      if (req.query.end_date) where.createdAt.lte = new Date(String(req.query.end_date));
    }

    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10));
    const pageSize = Math.min(200, Math.max(1, parseInt(String(req.query.page_size ?? '50'), 10)));

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({ where, skip: (page - 1) * pageSize, take: pageSize, orderBy: { createdAt: 'desc' } }),
      prisma.auditLog.count({ where }),
    ]);
    return ok(res, items.map(serialize), 'OK', { page, page_size: pageSize, total });
  })
);

export default router;
