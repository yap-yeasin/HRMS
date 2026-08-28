import { prisma } from '../../config/prisma';

/**
 * Creates an in-app notification for a user. Intentionally simple — this is
 * NOT a full notification-template/channel dispatch system (that's the
 * notification_templates/notification_logs tables, wired for email/SMS
 * providers), just the in-app row every other channel would reference.
 *
 * Wired in so far: leave approve/reject, overtime approve/reject, payslip
 * generation. NOT wired: attendance correction, expiring documents, device
 * failures — those need a scheduled job (cron) to detect the trigger
 * condition, which is genuinely different infrastructure from "fire on this
 * existing API call," so they're flagged as unimplemented rather than
 * silently skipped. See PHASES.md.
 */
export async function notifyUser(params: {
  userId: bigint;
  type: string;
  title: string;
  message: string;
  referenceType?: string;
  referenceId?: bigint;
}) {
  return prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
    },
  });
}

/** Looks up the user account linked to an employee, if any (not every employee has a login). */
export async function findUserIdForEmployee(employeeId: bigint): Promise<bigint | null> {
  const user = await prisma.user.findUnique({ where: { employeeId }, select: { id: true } });
  return user?.id ?? null;
}
