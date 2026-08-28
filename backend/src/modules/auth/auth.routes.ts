import { Router } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { authenticate } from '../../middleware/auth';
import { ok } from '../../utils/response';
import { loginSchema, refreshSchema, changePasswordSchema } from './auth.schema';
import * as authService from './auth.service';

const router = Router();

// POST /auth/login
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { username, password } = loginSchema.parse(req.body);
    const result = await authService.login(username, password);
    return ok(res, result, 'Login successful');
  })
);

// POST /auth/refresh
router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const { refresh_token } = refreshSchema.parse(req.body);
    const result = await authService.refresh(refresh_token);
    return ok(res, result, 'Token refreshed');
  })
);

// POST /auth/logout
router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const { refresh_token } = refreshSchema.parse(req.body);
    await authService.logout(refresh_token);
    return ok(res, {}, 'Logged out');
  })
);

// GET /auth/me
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await authService.me(BigInt(req.auth!.sub));
    return ok(res, result);
  })
);

// POST /auth/change-password
router.post(
  '/change-password',
  authenticate,
  asyncHandler(async (req, res) => {
    const { old_password, new_password } = changePasswordSchema.parse(req.body);
    await authService.changePassword(BigInt(req.auth!.sub), old_password, new_password);
    return ok(res, {}, 'Password changed');
  })
);

export default router;
