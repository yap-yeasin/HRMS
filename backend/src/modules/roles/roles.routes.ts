import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission } from '../../middleware/auth';
import { ok, created } from '../../utils/response';
import { writeAuditLog } from '../../utils/auditLog';

const router = Router();
router.use(authenticate);

const roleSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)).optional(),
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

router.get(
  '/',
  requirePermission('roles.view'),
  asyncHandler(async (req, res) => {
    const roles = await prisma.role.findMany({ include: { rolePermissions: { include: { permission: true } } } });
    return ok(
      res,
      roles.map((r) => ({
        id: String(r.id),
        code: r.code,
        name: r.name,
        description: r.description,
        isSystemRole: r.isSystemRole,
        status: r.status,
        permissions: r.rolePermissions.map((rp) => rp.permission.code),
      }))
    );
  })
);

router.post(
  '/',
  requirePermission('roles.create'),
  asyncHandler(async (req, res) => {
    const input = roleSchema.parse(req.body);
    const role = await prisma.role.create({ data: input as any });
    return created(res, { ...role, id: String(role.id) });
  })
);

router.get(
  '/:id',
  requirePermission('roles.view'),
  asyncHandler(async (req, res) => {
    const role = await prisma.role.findUnique({
      where: { id: BigInt(req.params.id) },
      include: { rolePermissions: { include: { permission: true } } },
    });
    if (!role) throw Errors.notFound('Role not found');
    return ok(res, {
      id: String(role.id),
      code: role.code,
      name: role.name,
      permissions: role.rolePermissions.map((rp) => rp.permission.code),
    });
  })
);

router.put(
  '/:id',
  requirePermission('roles.edit'),
  asyncHandler(async (req, res) => {
    const input = roleSchema.partial().parse(req.body);
    const role = await prisma.role.update({ where: { id: BigInt(req.params.id) }, data: input as any });
    return ok(res, { ...role, id: String(role.id) }, 'Updated');
  })
);

// POST /roles/:id/permissions — replace the full permission set for a role.
const setPermissionsSchema = z.object({
  permission_codes: z.array(z.string()).min(0),
});

router.post(
  '/:id/permissions',
  requirePermission('roles.configure'),
  asyncHandler(async (req, res) => {
    const roleId = BigInt(req.params.id);
    const { permission_codes } = setPermissionsSchema.parse(req.body);

    const permissions = await prisma.permission.findMany({ where: { code: { in: permission_codes } } });
    if (permissions.length !== permission_codes.length) {
      const found = new Set(permissions.map((p) => p.code));
      const missing = permission_codes.filter((c) => !found.has(c));
      throw Errors.badRequest(`Unknown permission codes: ${missing.join(', ')}`);
    }

    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId } }),
      prisma.rolePermission.createMany({
        data: permissions.map((p) => ({ roleId, permissionId: p.id })),
      }),
    ]);

    await writeAuditLog({
      userId: req.auth ? BigInt(req.auth.sub) : undefined,
      moduleCode: 'roles',
      actionCode: 'configure',
      entityType: 'role',
      entityId: roleId,
      newValues: { permission_codes },
    });

    return ok(res, { role_id: req.params.id, permission_codes }, 'Permissions updated');
  })
);

export default router;
