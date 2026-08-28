import { Router } from 'express';
import crypto from 'crypto';
import argon2 from 'argon2';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { accepted, fail } from '../../utils/response';

// This route is intentionally NOT behind the `authenticate` (user JWT)
// middleware — devices aren't users. Instead each device carries its own
// secret (set at device-creation time in devices.routes.ts), sent as
// `X-Device-Secret` header, checked against device_secret_hash.
//
// Responsibilities per API spec §10, in order: authenticate device, validate
// payload, store immutable raw log, deduplicate, queue processing, return
// quickly. We deliberately do NOT run attendance calculation synchronously
// here — that stays on POST /attendance/process, run as a batch job.

const router = Router();

const pushSchema = z.object({
  device_user_id: z.string().min(1),
  punch_datetime: z.string(),
  verification_type: z.string().optional(),
  serial_number: z.string().optional(),
  punch_type: z.string().optional(),
});

router.post(
  '/:device_code/attendance',
  asyncHandler(async (req, res) => {
    const device = await prisma.device.findFirst({ where: { code: req.params.device_code } });
    if (!device || device.status !== 'ACTIVE') return fail(res, 401, 'Unknown or inactive device');

    const secret = req.header('X-Device-Secret');
    if (!device.deviceSecretHash || !secret) return fail(res, 401, 'Device authentication required');
    const validSecret = await argon2.verify(device.deviceSecretHash, secret);
    if (!validSecret) return fail(res, 401, 'Invalid device credentials');

    const payload = pushSchema.parse(req.body);
    const punchDatetime = new Date(payload.punch_datetime);
    if (isNaN(punchDatetime.getTime())) throw Errors.badRequest('punch_datetime is not a valid ISO 8601 datetime');

    const duplicateHash = crypto
      .createHash('sha256')
      .update(`${device.id}|${payload.device_user_id}|${punchDatetime.toISOString()}|${payload.verification_type ?? ''}`)
      .digest('hex');

    const existing = await prisma.attendanceRawLog.findUnique({
      where: { deviceId_duplicateHash: { deviceId: device.id, duplicateHash } },
    });
    if (existing) {
      return accepted(res, { raw_log_id: String(existing.id), duplicate: true }, 'Already recorded');
    }

    const employeeDeviceInfo = await prisma.employeeDeviceInfo.findUnique({
      where: { deviceId_deviceUserId: { deviceId: device.id, deviceUserId: payload.device_user_id } },
    });

    const rawLog = await prisma.attendanceRawLog.create({
      data: {
        branchId: device.branchId,
        deviceId: device.id,
        employeeId: employeeDeviceInfo?.employeeId,
        deviceUserId: payload.device_user_id,
        punchDatetime,
        punchType: payload.punch_type,
        verificationType: payload.verification_type,
        source: 'DEVICE',
        duplicateHash,
        rawPayload: payload as any,
      },
    });

    await prisma.device.update({ where: { id: device.id }, data: { lastHeartbeatAt: new Date() } });

    return accepted(res, { raw_log_id: String(rawLog.id), duplicate: false }, 'Recorded');
  })
);

export default router;
