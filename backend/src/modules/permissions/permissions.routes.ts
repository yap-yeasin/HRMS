import { Router } from 'express';
import { prisma } from '../../config/prisma';
import { asyncHandler } from '../../middleware/errorHandler';
import { authenticate, requirePermission } from '../../middleware/auth';
import { ok } from '../../utils/response';

const router = Router();
router.use(authenticate);

// GET /permissions — permission catalog is seeded (see prisma/seed.ts), not
// created via API, since every module's checks reference fixed codes in code.
router.get(
  '/',
  requirePermission('roles.view'),
  asyncHandler(async (req, res) => {
    const permissions = await prisma.permission.findMany({ orderBy: [{ moduleCode: 'asc' }, { actionCode: 'asc' }] });
    return ok(res, permissions.map((p) => ({ ...p, id: String(p.id) })));
  })
);

export default router;
