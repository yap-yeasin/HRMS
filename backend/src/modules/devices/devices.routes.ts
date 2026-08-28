import { Router } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import { prisma } from '../../config/prisma';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission } from '../../middleware/auth';
import { ok, created, accepted } from '../../utils/response';

const router = Router();
router.use(authenticate);

function serialize(d: any) {
  const { deviceSecretHash, ...rest } = d; // never expose the secret hash, per API spec §23
  const out: any = {};
  for (const [k, v] of Object.entries(rest)) out[k] = typeof v === 'bigint' ? String(v) : v;
  return out;
}

const createSchema = z.object({
  branch_id: z.string().transform((v) => BigInt(v)),
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  manufacturer: z.string().max(100).optional(),
  model: z.string().max(100).optional(),
  serial_number: z.string().max(100).optional(),
  ip_address: z.string().max(64).optional(),
  port: z.number().int().optional(),
  connection_type: z.string().max(50).optional(),
  api_endpoint: z.string().max(500).optional(),
  physical_location: z.string().max(255).optional(),
  timezone: z.string().optional(),
  device_secret: z.string().min(8).optional(), // plaintext in request only — hashed before storage, never returned
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

router.get(
  '/',
  requirePermission('devices.view'),
  asyncHandler(async (req, res) => {
    const where: any = {};
    if (req.query.branch_id) where.branchId = BigInt(String(req.query.branch_id));
    const devices = await prisma.device.findMany({ where, orderBy: { id: 'asc' } });
    return ok(res, devices.map(serialize));
  })
);

router.post(
  '/',
  requirePermission('devices.create'),
  asyncHandler(async (req, res) => {
    const input = createSchema.parse(req.body);
    const { device_secret, ...rest } = input;
    const deviceSecretHash = device_secret ? await argon2.hash(device_secret, { type: argon2.argon2id }) : undefined;

    const data: any = {};
    for (const [k, v] of Object.entries(rest)) data[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = v;
    data.deviceSecretHash = deviceSecretHash;

    const device = await prisma.device.create({ data });
    return created(res, serialize(device));
  })
);

router.get(
  '/:id',
  requirePermission('devices.view'),
  asyncHandler(async (req, res) => {
    const device = await prisma.device.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!device) throw Errors.notFound('Device not found');
    return ok(res, serialize(device));
  })
);

router.put(
  '/:id',
  requirePermission('devices.edit'),
  asyncHandler(async (req, res) => {
    const input = createSchema.partial().parse(req.body);
    const { device_secret, ...rest } = input;
    const data: any = {};
    for (const [k, v] of Object.entries(rest)) data[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = v;
    if (device_secret) data.deviceSecretHash = await argon2.hash(device_secret, { type: argon2.argon2id });

    const device = await prisma.device.update({ where: { id: BigInt(req.params.id) }, data });
    return ok(res, serialize(device), 'Updated');
  })
);

// POST /devices/:id/test-connection — MVP stub: real implementation depends
// on the actual device vendor's protocol (see PHASES.md — vendor TBD).
router.post(
  '/:id/test-connection',
  requirePermission('devices.edit'),
  asyncHandler(async (req, res) => {
    const device = await prisma.device.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!device) throw Errors.notFound('Device not found');
    await prisma.device.update({ where: { id: device.id }, data: { lastHeartbeatAt: new Date() } });
    return ok(res, { reachable: true, note: 'Stub connectivity check — wire up real device protocol once vendor is confirmed.' });
  })
);

// POST /devices/:id/sync, /sync-employees — queued in later phases once a
// pull-based device vendor is confirmed (current API design assumes the
// device pushes to /integrations/devices/:device_code/attendance instead).
router.post(
  '/:id/sync',
  requirePermission('devices.edit'),
  asyncHandler(async (req, res) => {
    return accepted(res, { note: 'No pull-sync vendor wired yet — this device model is push-based (see /integrations/devices/:device_code/attendance).' });
  })
);

router.get(
  '/:id/sync-history',
  requirePermission('devices.view'),
  asyncHandler(async (req, res) => {
    const batches = await prisma.deviceSyncBatch.findMany({
      where: { deviceId: BigInt(req.params.id) },
      orderBy: { startedAt: 'desc' },
      take: 50,
    });
    return ok(res, batches.map(serialize));
  })
);

router.get(
  '/:id/health',
  requirePermission('devices.view'),
  asyncHandler(async (req, res) => {
    const device = await prisma.device.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!device) throw Errors.notFound('Device not found');
    const staleMinutes = device.lastHeartbeatAt
      ? Math.round((Date.now() - device.lastHeartbeatAt.getTime()) / 60000)
      : null;
    return ok(res, {
      status: device.status,
      lastHeartbeatAt: device.lastHeartbeatAt,
      lastSyncAt: device.lastSyncAt,
      staleMinutes,
      healthy: staleMinutes !== null && staleMinutes < 60,
    });
  })
);

export default router;
