import { Response } from 'express';

// Matches HRMS_API_Specification_v1.0.md §2 response conventions exactly.

export function ok(res: Response, data: unknown = {}, message = 'OK', meta: unknown = {}, status = 200) {
  return res.status(status).json({ success: true, message, data, meta });
}

export function created(res: Response, data: unknown = {}, message = 'Created') {
  return ok(res, data, message, {}, 201);
}

export function accepted(res: Response, data: unknown, message = 'Accepted') {
  return ok(res, data, message, {}, 202);
}

export function noContent(res: Response) {
  return res.status(204).send();
}

export function validationError(res: Response, errors: Record<string, string[]>, message = 'Validation failed') {
  return res.status(422).json({ success: false, message, errors });
}

export function fail(res: Response, status: number, message: string, errors?: Record<string, string[]>) {
  return res.status(status).json({ success: false, message, ...(errors ? { errors } : {}) });
}
