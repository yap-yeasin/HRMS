import { Router } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import { prisma } from '../../config/prisma';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission } from '../../middleware/auth';
import { ok, created } from '../../utils/response';
import { writeAuditLog } from '../../utils/auditLog';

const router = Router();
router.use(authenticate);

const createUserSchema = z.object({
  username: z.string().min(3).max(100),
  email: z.string().email().optional(),
  mobile: z.string().max(30).optional(),
  password: z.string().min(8),
  employee_id: z.string().transform((v) => BigInt(v)).optional(),
  role_codes: z.array(z.string()).default([]),
});

function serializeUser(u: any) {
  const { passwordHash, ...rest } = u;
  return { ...rest, id: String(rest.id), employeeId: rest.employeeId ? String(rest.employeeId) : null };
}

router.get(
  '/',
  requirePermission('users.view'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.page_size ?? '20'), 10)));
    const [items, total] = await Promise.all([
      prisma.user.findMany({ skip: (page - 1) * pageSize, take: pageSize, orderBy: { id: 'asc' } }),
      prisma.user.count(),
    ]);
    return ok(res, items.map(serializeUser), 'OK', { page, page_size: pageSize, total });
  })
);

router.post(
  '/',
  requirePermission('users.create'),
  asyncHandler(async (req, res) => {
    const input = createUserSchema.parse(req.body);
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });

    const roles = await prisma.role.findMany({ where: { code: { in: input.role_codes } } });
    if (roles.length !== input.role_codes.length) throw Errors.badRequest('One or more role_codes are invalid');

    const user = await prisma.user.create({
      data: {
        username: input.username,
        email: input.email,
        mobile: input.mobile,
        passwordHash,
        employeeId: input.employee_id,
        userRoles: { create: roles.map((r) => ({ roleId: r.id })) },
      },
    });
    return created(res, serializeUser(user));
  })
);

router.get(
  '/:id',
  requirePermission('users.view'),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!user) throw Errors.notFound('User not found');
    return ok(res, serializeUser(user));
  })
);

const updateUserSchema = z.object({
  email: z.string().email().optional(),
  mobile: z.string().max(30).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

router.put(
  '/:id',
  requirePermission('users.edit'),
  asyncHandler(async (req, res) => {
    const input = updateUserSchema.parse(req.body);
    const user = await prisma.user.update({ where: { id: BigInt(req.params.id) }, data: input });
    return ok(res, serializeUser(user), 'Updated');
  })
);

router.post(
  '/:id/disable',
  requirePermission('users.edit'),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.update({ where: { id: BigInt(req.params.id) }, data: { status: 'INACTIVE' } });
    await writeAuditLog({
      userId: req.auth ? BigInt(req.auth.sub) : undefined,
      moduleCode: 'users',
      actionCode: 'disable',
      entityType: 'user',
      entityId: user.id,
      newValues: { status: 'INACTIVE' },
    });
    return ok(res, serializeUser(user), 'User disabled');
  })
);

router.post(
  '/:id/reset-password',
  requirePermission('users.edit'),
  asyncHandler(async (req, res) => {
    const { new_password } = z.object({ new_password: z.string().min(8) }).parse(req.body);
    const passwordHash = await argon2.hash(new_password, { type: argon2.argon2id });
    await prisma.user.update({
      where: { id: BigInt(req.params.id) },
      data: { passwordHash, passwordChangedAt: new Date() },
    });
    // Revoke all existing refresh tokens on password reset.
    await prisma.refreshToken.updateMany({
      where: { userId: BigInt(req.params.id), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await writeAuditLog({
      userId: req.auth ? BigInt(req.auth.sub) : undefined,
      moduleCode: 'users',
      actionCode: 'reset_password',
      entityType: 'user',
      entityId: BigInt(req.params.id),
    });
    return ok(res, {}, 'Password reset');
  })
);

const branchAccessSchema = z.object({
  branch_id: z.string().transform((v) => BigInt(v)),
  access_level: z.enum(['VIEW', 'MANAGE', 'FULL']).default('VIEW'),
  effective_from: z.string().optional(),
  effective_to: z.string().optional(),
});

router.post(
  '/:id/branch-access',
  requirePermission('users.configure'),
  asyncHandler(async (req, res) => {
    const input = branchAccessSchema.parse(req.body);
    const access = await prisma.userBranchAccess.create({
      data: {
        userId: BigInt(req.params.id),
        branchId: input.branch_id,
        accessLevel: input.access_level,
        effectiveFrom: input.effective_from ? new Date(input.effective_from) : new Date(),
        effectiveTo: input.effective_to ? new Date(input.effective_to) : null,
      },
    });
    return created(res, { ...access, id: String(access.id), userId: String(access.userId), branchId: String(access.branchId) });
  })
);

router.delete(
  '/:id/branch-access/:branchId',
  requirePermission('users.configure'),
  asyncHandler(async (req, res) => {
    await prisma.userBranchAccess.deleteMany({
      where: { userId: BigInt(req.params.id), branchId: BigInt(req.params.branchId) },
    });
    return ok(res, {}, 'Branch access removed');
  })
);

export default router;
