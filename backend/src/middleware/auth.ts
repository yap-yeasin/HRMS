import { NextFunction, Request, Response } from 'express';
import { verifyAccessToken, AccessTokenPayload } from '../utils/jwt';
import { Errors } from './errorHandler';

// Extend Express Request with the authenticated principal.
// This is the single source of truth every downstream handler/service reads
// for "who is calling and what can they touch" — never re-derive from the DB
// per-request for authorization, only for data lookups.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AccessTokenPayload;
    }
  }
}

// Layer 1 of defense-in-depth (API spec §6.6): every non-public route must
// pass through this before any handler logic runs.
export function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(Errors.unauthenticated('Missing or malformed Authorization header'));
  }
  const token = header.slice('Bearer '.length);
  try {
    req.auth = verifyAccessToken(token);
    return next();
  } catch {
    return next(Errors.unauthenticated('Invalid or expired token'));
  }
}

// Layer 2: permission gate. Permission codes look like "employees.create",
// "payroll.lock" — module_code.action_code per API spec §6.3/DB spec §5 permissions.
export function requirePermission(...permissionCodes: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) return next(Errors.unauthenticated());
    const has = permissionCodes.some((code) => req.auth!.permissions.includes(code));
    if (!has) return next(Errors.forbidden(`Missing permission: ${permissionCodes.join(' or ')}`));
    return next();
  };
}

// Layer 3: branch/data-scope gate for routes that carry a :branchId param or
// a branch_id query/body field. ALL_COMPANY-scoped users (branchIds empty
// sentinel handled at token-issue time — see auth.service) bypass this.
export function requireBranchAccess(paramOrField = 'branch_id') {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) return next(Errors.unauthenticated());
    const requestedBranchId =
      (req.params as any)[paramOrField] ?? (req.body as any)?.[paramOrField] ?? (req.query as any)?.[paramOrField];

    if (!requestedBranchId) return next(); // no branch specified — handler/service must scope the query itself

    const allBranches = req.auth.branchIds.includes('*');
    if (allBranches || req.auth.branchIds.includes(String(requestedBranchId))) {
      return next();
    }
    return next(Errors.forbidden('No access to this branch'));
  };
}

/**
 * Layer 4 (ESS): when a user's ONLY data scope is SELF_ONLY, forces the
 * given employee-id field (query/params/body) to their own employee ID —
 * enforced here, server-side, not just left to the frontend to "only show
 * my own data." A SELF_ONLY user who tries to request someone else's
 * employee_id gets 403, not silently-filtered results, so the mismatch is
 * visible rather than looking like an empty result set.
 */
export function restrictToSelf(field = 'employee_id') {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) return next(Errors.unauthenticated());
    if (!req.auth.isSelfOnly) return next();

    if (!req.auth.employeeId) {
      return next(Errors.forbidden('This account has self-only access but is not linked to an employee record'));
    }

    const requested = (req.params as any)[field] ?? (req.query as any)?.[field] ?? (req.body as any)?.[field];
    if (requested && String(requested) !== req.auth.employeeId) {
      return next(Errors.forbidden('This account can only access its own records'));
    }

    // Force the filter even if the caller didn't specify one, so a
    // SELF_ONLY user hitting a list endpoint with no employee_id filter
    // gets only their own rows, not an unfiltered list.
    if ((req.query as any) && field in req.query === false) {
      (req.query as any)[field] = req.auth.employeeId;
    }
    return next();
  };
}
