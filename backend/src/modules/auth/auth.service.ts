import argon2 from 'argon2';
import crypto from 'crypto';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt';
import { Errors } from '../../middleware/errorHandler';

async function resolvePermissionsAndBranches(userId: bigint) {
  const roles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
  });

  const permissionSet = new Set<string>();
  const roleCodes: string[] = [];
  for (const ur of roles) {
    roleCodes.push(ur.role.code);
    for (const rp of ur.role.rolePermissions) permissionSet.add(rp.permission.code);
  }

  const dataScopes = await prisma.userDataScope.findMany({ where: { userId } });
  const isAllCompany = dataScopes.some((s) => s.scopeType === 'ALL_COMPANY');
  // Self-only enforcement: ONLY true when every configured scope row is
  // SELF_ONLY (an admin who also has a SELF_ONLY row for their own ESS
  // access should NOT be restricted — the broader scope wins). This is
  // resolved once here and baked into the token, not re-derived per
  // request, so it can't be tampered with client-side.
  const isSelfOnly = dataScopes.length > 0 && dataScopes.every((s) => s.scopeType === 'SELF_ONLY');

  let branchIds: string[] = [];
  if (isAllCompany) {
    branchIds = ['*'];
  } else {
    const access = await prisma.userBranchAccess.findMany({
      where: { userId, OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }] },
    });
    branchIds = access.map((a) => String(a.branchId));
  }

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { employeeId: true } });

  return { roles: roleCodes, permissions: Array.from(permissionSet), branchIds, employeeId: user?.employeeId ? String(user.employeeId) : null, isSelfOnly };
}

export async function login(username: string, password: string) {
  const user = await prisma.user.findFirst({
    where: { OR: [{ username }, { email: username }], status: 'ACTIVE' },
  });
  if (!user) throw Errors.unauthenticated('Invalid credentials');

  const valid = await argon2.verify(user.passwordHash, password);
  if (!valid) throw Errors.unauthenticated('Invalid credentials');

  const { roles, permissions, branchIds, employeeId, isSelfOnly } = await resolvePermissionsAndBranches(user.id);

  const accessToken = signAccessToken({ sub: String(user.id), roles, permissions, branchIds, employeeId, isSelfOnly });
  const refreshToken = signRefreshToken(String(user.id));

  const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  return {
    accessToken,
    refreshToken,
    user: { id: String(user.id), username: user.username, email: user.email },
    roles,
    permissions,
    branchScope: branchIds,
  };
}

export async function refresh(refreshToken: string) {
  let decoded: { sub: string };
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    throw Errors.unauthenticated('Invalid or expired refresh token');
  }

  const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const stored = await prisma.refreshToken.findFirst({
    where: { userId: BigInt(decoded.sub), tokenHash, revokedAt: null },
  });
  if (!stored || stored.expiresAt < new Date()) throw Errors.unauthenticated('Refresh token not recognized');

  const { roles, permissions, branchIds, employeeId, isSelfOnly } = await resolvePermissionsAndBranches(BigInt(decoded.sub));
  const accessToken = signAccessToken({ sub: decoded.sub, roles, permissions, branchIds, employeeId, isSelfOnly });
  return { accessToken };
}

export async function logout(refreshToken: string) {
  const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function me(userId: bigint) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw Errors.notFound('User not found');
  const { roles, permissions, branchIds, employeeId, isSelfOnly } = await resolvePermissionsAndBranches(userId);
  return {
    id: String(user.id),
    username: user.username,
    email: user.email,
    mobile: user.mobile,
    roles,
    permissions,
    branchScope: branchIds,
    employeeId,
    isSelfOnly,
  };
}

export async function changePassword(userId: bigint, oldPassword: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw Errors.notFound('User not found');
  const valid = await argon2.verify(user.passwordHash, oldPassword);
  if (!valid) throw Errors.badRequest('Current password is incorrect');

  const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash, passwordChangedAt: new Date() },
  });
}
