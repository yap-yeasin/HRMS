import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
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
  asyncHandler(async (req, res) => {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.page_size ?? '20'), 10)));
    const where: any = { userId: BigInt(req.auth!.sub) };
    if (req.query.unread_only === 'true') where.readAt = null;

    const [items, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({ where, skip: (page - 1) * pageSize, take: pageSize, orderBy: { createdAt: 'desc' } }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId: BigInt(req.auth!.sub), readAt: null } }),
    ]);
    return ok(res, items.map(serialize), 'OK', { page, page_size: pageSize, total, unread_count: unreadCount });
  })
);

router.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const notification = await prisma.notification.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!notification) throw Errors.notFound('Notification not found');
    if (notification.userId !== BigInt(req.auth!.sub)) throw Errors.forbidden('This notification belongs to another user');

    const updated = await prisma.notification.update({ where: { id: notification.id }, data: { readAt: new Date() } });
    return ok(res, serialize(updated), 'Marked as read');
  })
);

router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    const result = await prisma.notification.updateMany({
      where: { userId: BigInt(req.auth!.sub), readAt: null },
      data: { readAt: new Date() },
    });
    return ok(res, { updated: result.count }, 'All notifications marked as read');
  })
);

export default router;

export const notificationTemplatesRouter: Router = Router();
notificationTemplatesRouter.use(authenticate);

notificationTemplatesRouter.get(
  '/',
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    const templates = await prisma.notificationTemplate.findMany({ orderBy: { code: 'asc' } });
    return ok(res, templates.map(serialize));
  })
);

const templateUpdateSchema = z.object({
  subject: z.string().max(255).optional(),
  body: z.string().min(1).optional(),
  channel: z.string().max(30).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

notificationTemplatesRouter.put(
  '/:id',
  requirePermission('notifications.configure'),
  asyncHandler(async (req, res) => {
    const input = templateUpdateSchema.parse(req.body);
    const template = await prisma.notificationTemplate.update({ where: { id: BigInt(req.params.id) }, data: input });
    return ok(res, serialize(template), 'Updated');
  })
);
