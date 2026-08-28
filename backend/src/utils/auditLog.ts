import { prisma } from '../config/prisma';

export async function writeAuditLog(params: {
  userId?: bigint;
  branchId?: bigint;
  moduleCode: string;
  actionCode: string;
  entityType: string;
  entityId?: bigint;
  oldValues?: unknown;
  newValues?: unknown;
  ipAddress?: string;
  userAgent?: string;
}) {
  return prisma.auditLog.create({
    data: {
      userId: params.userId,
      branchId: params.branchId,
      moduleCode: params.moduleCode,
      actionCode: params.actionCode,
      entityType: params.entityType,
      entityId: params.entityId,
      oldValues: params.oldValues as any,
      newValues: params.newValues as any,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    },
  });
}
