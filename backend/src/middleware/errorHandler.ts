import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { fail, validationError } from '../utils/response';

export class AppError extends Error {
  status: number;
  errors?: Record<string, string[]>;

  constructor(status: number, message: string, errors?: Record<string, string[]>) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

// Convenience constructors for the common cases in the API spec's HTTP code list.
export const Errors = {
  badRequest: (msg = 'Bad Request') => new AppError(400, msg),
  unauthenticated: (msg = 'Unauthenticated') => new AppError(401, msg),
  forbidden: (msg = 'Forbidden') => new AppError(403, msg),
  notFound: (msg = 'Not Found') => new AppError(404, msg),
  conflict: (msg = 'Conflict') => new AppError(409, msg),
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (err instanceof ZodError) {
    const errors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || '_';
      errors[key] = errors[key] ?? [];
      errors[key].push(issue.message);
    }
    return validationError(res, errors);
  }

  if (err instanceof AppError) {
    return fail(res, err.status, err.message, err.errors);
  }

  // Prisma unique-constraint violation -> 409 Conflict
  if (typeof err === 'object' && err !== null && 'code' in err && (err as any).code === 'P2002') {
    return fail(res, 409, 'A record with this value already exists');
  }

  console.error(err);
  return fail(res, 500, 'Internal Error');
}

export function notFoundHandler(req: Request, res: Response) {
  return fail(res, 404, `Route not found: ${req.method} ${req.originalUrl}`);
}

// Wraps an async route handler so thrown/rejected errors reach errorHandler
// without try/catch boilerplate in every controller.
//
// The previous signature (`<T extends (...args: any[]) => Promise<any>>(fn: T)`)
// let TypeScript contextually type every wrapped handler's `req`/`res` as `any`
// instead of `Request`/`Response` — silently, since backend `tsc` never ran to
// completion against a generated Prisma client before this was caught (see
// docs/HANDOFF.md §7). Typing `fn` directly restores real checking everywhere
// asyncHandler is used.
export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
