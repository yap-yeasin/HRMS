import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, Errors } from '../../middleware/errorHandler';
import { authenticate, requirePermission, requireBranchAccess, restrictToSelf } from '../../middleware/auth';
import { ok, created, noContent, accepted } from '../../utils/response';
import {
  createEmployeeSchema,
  updateEmployeeSchema,
  listEmployeeQuerySchema,
  bankAccountSchema,
  dependentSchema,
  educationSchema,
  transferSchema,
  statusChangeSchema,
  documentUploadMetaSchema,
} from './employees.schema';
import { serializeEmployee, transferEmployee, changeEmployeeStatus, getEmployeeHistory } from './employees.service';
import { buildStorageKey, saveFile, readFile, deleteFile, signDownloadToken, verifyDownloadToken } from '../../utils/documentStorage';
import { createJob, serializeJob } from '../../utils/asyncJob';
import { employeeImportQueue } from '../../queue/queues';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

router.use(authenticate);

function toDataKeys(input: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) out[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = v;
  return out;
}

// ---------------------------------------------------------------------------
// Core CRUD
// ---------------------------------------------------------------------------

// GET /employees
router.get(
  '/',
  requirePermission('employees.view'),
  asyncHandler(async (req, res) => {
    const q = listEmployeeQuerySchema.parse(req.query);
    const where: any = {
      ...(q.branch_id ? { currentBranchId: q.branch_id } : {}),
      ...(q.department_id ? { currentDepartmentId: q.department_id } : {}),
      ...(q.designation_id ? { currentDesignationId: q.designation_id } : {}),
      ...(q.employee_type_id ? { currentEmployeeTypeId: q.employee_type_id } : {}),
      ...(q.status ? { employmentStatus: q.status } : {}),
      ...(q.search
        ? {
            OR: [
              { fullName: { contains: q.search } },
              { employeeNo: { contains: q.search } },
              { personalEmail: { contains: q.search } },
            ],
          }
        : {}),
      deletedAt: null,
    };

    if (!req.auth!.branchIds.includes('*')) {
      where.currentBranchId = { in: req.auth!.branchIds.map((b) => BigInt(b)) };
    }
    // ESS enforcement: a SELF_ONLY user listing employees only ever sees
    // their own record — never the whole branch's roster, even though
    // employees.view is required to reach this endpoint at all.
    if (req.auth!.isSelfOnly) {
      if (!req.auth!.employeeId) throw Errors.forbidden('This account has self-only access but is not linked to an employee record');
      where.id = BigInt(req.auth!.employeeId);
    }

    const [items, total] = await Promise.all([
      prisma.employee.findMany({ where, skip: (q.page - 1) * q.page_size, take: q.page_size, orderBy: { id: 'asc' } }),
      prisma.employee.count({ where }),
    ]);

    return ok(res, items.map(serializeEmployee), 'OK', { page: q.page, page_size: q.page_size, total });
  })
);

// POST /employees
router.post(
  '/',
  requirePermission('employees.create'),
  requireBranchAccess('current_branch_id'),
  asyncHandler(async (req, res) => {
    const input = createEmployeeSchema.parse(req.body);
    const fullName = [input.first_name, input.middle_name, input.last_name].filter(Boolean).join(' ');
    const data = toDataKeys(input) as any;
    data.fullName = fullName;
    data.joiningDate = new Date(input.joining_date);
    if (input.dob) data.dob = new Date(input.dob);
    if (input.confirmation_date) data.confirmationDate = new Date(input.confirmation_date);
    if (input.probation_end_date) data.probationEndDate = new Date(input.probation_end_date);

    const employee = await prisma.employee.create({ data });
    return created(res, serializeEmployee(employee));
  })
);

// GET /employees/:id
router.get(
  '/:id',
  requirePermission('employees.view'),
  restrictToSelf('id'),
  asyncHandler(async (req, res) => {
    const employee = await prisma.employee.findUnique({ where: { id: BigInt(req.params.id) } });
    if (!employee || employee.deletedAt) throw Errors.notFound('Employee not found');
    if (!req.auth!.branchIds.includes('*') && employee.currentBranchId) {
      if (!req.auth!.branchIds.includes(String(employee.currentBranchId))) throw Errors.forbidden('No access to this branch');
    }
    return ok(res, serializeEmployee(employee));
  })
);

// PUT /employees/:id
router.put(
  '/:id',
  requirePermission('employees.edit'),
  asyncHandler(async (req, res) => {
    const input = updateEmployeeSchema.parse(req.body);
    const data = toDataKeys(input) as any;
    if (input.dob) data.dob = new Date(input.dob);
    if (input.confirmation_date) data.confirmationDate = new Date(input.confirmation_date);
    if (input.probation_end_date) data.probationEndDate = new Date(input.probation_end_date);
    if (input.joining_date) data.joiningDate = new Date(input.joining_date);

    const employee = await prisma.employee.update({ where: { id: BigInt(req.params.id) }, data });
    return ok(res, serializeEmployee(employee), 'Updated');
  })
);

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

// POST /employees/:id/documents  (multipart: file + document_type, document_name, ...)
router.post(
  '/:id/documents',
  requirePermission('employees.edit'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw Errors.badRequest('file is required');
    const meta = documentUploadMetaSchema.parse(req.body);
    const employeeId = req.params.id;

    const storageKey = buildStorageKey(employeeId, req.file.originalname);
    const { fileHash } = saveFile(storageKey, req.file.buffer);

    const doc = await prisma.employeeDocument.create({
      data: {
        employeeId: BigInt(employeeId),
        documentType: meta.document_type,
        documentName: meta.document_name,
        storageKey,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        fileHash,
        issueDate: meta.issue_date ? new Date(meta.issue_date) : undefined,
        expiryDate: meta.expiry_date ? new Date(meta.expiry_date) : undefined,
        uploadedBy: req.auth ? BigInt(req.auth.sub) : undefined,
      },
    });

    return created(res, serializeEmployee(doc));
  })
);

// GET /employees/:id/documents
router.get(
  '/:id/documents',
  requirePermission('employees.view'),
  asyncHandler(async (req, res) => {
    const docs = await prisma.employeeDocument.findMany({ where: { employeeId: BigInt(req.params.id) } });
    // Each document gets a fresh short-lived signed download URL rather than
    // exposing storageKey directly (API spec §23 — signed document URLs).
    const withUrls = docs.map((d) => ({
      ...serializeEmployee(d),
      downloadUrl: `/api/v1/employees/${req.params.id}/documents/${d.id}/download?token=${signDownloadToken(d.storageKey, String(d.id))}`,
    }));
    return ok(res, withUrls);
  })
);

// GET /employees/:id/documents/:documentId/download?token=...
router.get(
  '/:id/documents/:documentId/download',
  asyncHandler(async (req, res) => {
    const token = String(req.query.token ?? '');
    let payload: { storageKey: string; documentId: string };
    try {
      payload = verifyDownloadToken(token);
    } catch {
      throw Errors.unauthenticated('Invalid or expired download link');
    }
    if (payload.documentId !== req.params.documentId) throw Errors.forbidden('Token does not match document');

    const doc = await prisma.employeeDocument.findUnique({ where: { id: BigInt(req.params.documentId) } });
    if (!doc) throw Errors.notFound('Document not found');

    const buffer = readFile(doc.storageKey);
    res.setHeader('Content-Type', doc.mimeType ?? 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${doc.documentName}"`);
    return res.send(buffer);
  })
);

// DELETE /employees/:id/documents/:documentId
router.delete(
  '/:id/documents/:documentId',
  requirePermission('employees.edit'),
  asyncHandler(async (req, res) => {
    const doc = await prisma.employeeDocument.findUnique({ where: { id: BigInt(req.params.documentId) } });
    if (!doc) throw Errors.notFound('Document not found');
    await prisma.employeeDocument.delete({ where: { id: doc.id } });
    deleteFile(doc.storageKey);
    return noContent(res);
  })
);

// ---------------------------------------------------------------------------
// Bank accounts / dependents / education
// ---------------------------------------------------------------------------

router.post(
  '/:id/bank-accounts',
  requirePermission('employees.edit'),
  asyncHandler(async (req, res) => {
    const input = bankAccountSchema.parse(req.body);
    const employeeId = BigInt(req.params.id);

    if (input.is_primary) {
      await prisma.employeeBankAccount.updateMany({ where: { employeeId, isPrimary: true }, data: { isPrimary: false } });
    }
    const account = await prisma.employeeBankAccount.create({ data: { employeeId, ...toDataKeys(input) } as any });
    return created(res, serializeEmployee(account));
  })
);

router.get(
  '/:id/bank-accounts',
  requirePermission('employees.view'),
  asyncHandler(async (req, res) => {
    const accounts = await prisma.employeeBankAccount.findMany({ where: { employeeId: BigInt(req.params.id) } });
    return ok(res, accounts.map(serializeEmployee));
  })
);

router.post(
  '/:id/dependents',
  requirePermission('employees.edit'),
  asyncHandler(async (req, res) => {
    const input = dependentSchema.parse(req.body);
    const data = toDataKeys(input) as any;
    if (input.dob) data.dob = new Date(input.dob);
    const dependent = await prisma.employeeDependent.create({ data: { employeeId: BigInt(req.params.id), ...data } });
    return created(res, serializeEmployee(dependent));
  })
);

router.post(
  '/:id/education',
  requirePermission('employees.edit'),
  asyncHandler(async (req, res) => {
    const input = educationSchema.parse(req.body);
    const education = await prisma.employeeEducation.create({
      data: { employeeId: BigInt(req.params.id), ...toDataKeys(input) } as any,
    });
    return created(res, serializeEmployee(education));
  })
);

// ---------------------------------------------------------------------------
// History, transfer, status
// ---------------------------------------------------------------------------

router.get(
  '/:id/history',
  requirePermission('employees.view'),
  asyncHandler(async (req, res) => {
    const history = await getEmployeeHistory(BigInt(req.params.id));
    return ok(res, history);
  })
);

router.post(
  '/:id/transfer',
  requirePermission('employees.transfer'),
  asyncHandler(async (req, res) => {
    const input = transferSchema.parse(req.body);
    const result = await transferEmployee(BigInt(req.params.id), {
      toBranchId: input.to_branch_id,
      toDepartmentId: input.to_department_id,
      toDesignationId: input.to_designation_id,
      toEmployeeTypeId: input.to_employee_type_id,
      effectiveFrom: new Date(input.effective_from),
      reason: input.reason,
      approvedBy: req.auth ? BigInt(req.auth.sub) : undefined,
    });
    return ok(res, { employee: serializeEmployee(result.employee), history: serializeEmployee(result.history) }, 'Employee transferred');
  })
);

router.post(
  '/:id/status',
  requirePermission('employees.edit'),
  asyncHandler(async (req, res) => {
    const input = statusChangeSchema.parse(req.body);
    const result = await changeEmployeeStatus(BigInt(req.params.id), {
      status: input.status,
      effectiveFrom: new Date(input.effective_from),
      reason: input.reason,
      lastWorkingDate: input.last_working_date ? new Date(input.last_working_date) : undefined,
      changedBy: req.auth ? BigInt(req.auth.sub) : undefined,
    });
    return ok(res, { employee: serializeEmployee(result.employee) }, 'Status updated');
  })
);

// ---------------------------------------------------------------------------
// Bulk import (async)
// ---------------------------------------------------------------------------

const importUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// POST /employees/import  (multipart: file=<csv>, company_id)
router.post(
  '/import',
  requirePermission('employees.create'),
  importUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw Errors.badRequest('file is required');
    const { company_id } = z.object({ company_id: z.string() }).parse(req.body);

    const storageKey = buildStorageKey('_imports', req.file.originalname);
    saveFile(storageKey, req.file.buffer);

    const job = await createJob({
      jobType: 'employee_import',
      requestedBy: req.auth ? BigInt(req.auth.sub) : undefined,
      paramsJson: { storageKey, companyId: company_id },
    });

    await employeeImportQueue.add('import', {
      asyncJobId: String(job.id),
      storageKey,
      companyId: company_id,
    });

    return accepted(res, { job_id: String(job.id) }, 'Import queued');
  })
);

// GET /employees/import/:job_id  (also usable as generic async job status lookup)
router.get(
  '/import/:job_id',
  requirePermission('employees.view'),
  asyncHandler(async (req, res) => {
    const job = await prisma.asyncJob.findUnique({ where: { id: BigInt(req.params.job_id) } });
    if (!job) throw Errors.notFound('Job not found');
    return ok(res, serializeJob(job));
  })
);

export default router;
