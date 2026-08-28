import { Worker, Job } from 'bullmq';
import { parse } from 'csv-parse/sync';
import { redisConnection } from '../connection';
import { prisma } from '../../config/prisma';
import { markRunning, markCompleted, markFailed } from '../../utils/asyncJob';
import { readFile } from '../../utils/documentStorage';

export interface EmployeeImportJobData {
  asyncJobId: string; // AsyncJob.id as string (BullMQ job data must be JSON-serializable)
  storageKey: string; // uploaded CSV location
  companyId: string;
}

// Expected CSV columns (header row required):
// employee_no,first_name,last_name,joining_date,branch_code,department_code,designation_code,employee_type_code
const REQUIRED_COLUMNS = ['employee_no', 'first_name', 'last_name', 'joining_date'];

export const employeeImportWorker = new Worker<EmployeeImportJobData>(
  'employee-import',
  async (job: Job<EmployeeImportJobData>) => {
    const asyncJobId = BigInt(job.data.asyncJobId);
    await markRunning(asyncJobId);

    const csvBuffer = readFile(job.data.storageKey);
    const rows: Record<string, string>[] = parse(csvBuffer, { columns: true, skip_empty_lines: true, trim: true });

    const missingCols = REQUIRED_COLUMNS.filter((c) => rows.length > 0 && !(c in rows[0]));
    if (missingCols.length > 0) {
      const msg = `CSV missing required columns: ${missingCols.join(', ')}`;
      await markFailed(asyncJobId, msg);
      throw new Error(msg);
    }

    const companyId = BigInt(job.data.companyId);
    const results = { total: rows.length, created: 0, skipped: 0, errors: [] as { row: number; message: string }[] };

    // Pre-fetch lookup tables once rather than per-row.
    const [branches, departments, designations, employeeTypes] = await Promise.all([
      prisma.branch.findMany({ where: { companyId } }),
      prisma.department.findMany({ where: { companyId } }),
      prisma.designation.findMany({ where: { companyId } }),
      prisma.employeeType.findMany({ where: { companyId } }),
    ]);
    const branchByCode = new Map(branches.map((b) => [b.code, b.id]));
    const deptByCode = new Map(departments.map((d) => [d.code, d.id]));
    const desigByCode = new Map(designations.map((d) => [d.code, d.id]));
    const typeByCode = new Map(employeeTypes.map((t) => [t.code, t.id]));

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      try {
        const existing = await prisma.employee.findFirst({
          where: { companyId, employeeNo: row.employee_no },
        });
        if (existing) {
          results.skipped++;
          results.errors.push({ row: i + 2, message: `employee_no ${row.employee_no} already exists, skipped` });
          continue;
        }

        await prisma.employee.create({
          data: {
            companyId,
            employeeNo: row.employee_no,
            firstName: row.first_name,
            lastName: row.last_name,
            fullName: `${row.first_name} ${row.last_name}`.trim(),
            joiningDate: new Date(row.joining_date),
            currentBranchId: row.branch_code ? branchByCode.get(row.branch_code) : undefined,
            currentDepartmentId: row.department_code ? deptByCode.get(row.department_code) : undefined,
            currentDesignationId: row.designation_code ? desigByCode.get(row.designation_code) : undefined,
            currentEmployeeTypeId: row.employee_type_code ? typeByCode.get(row.employee_type_code) : undefined,
          },
        });
        results.created++;
      } catch (err: any) {
        results.errors.push({ row: i + 2, message: err.message ?? 'Unknown error' });
      }
    }

    await markCompleted(asyncJobId, results);
    return results;
  },
  { connection: redisConnection, concurrency: 1 }
);

employeeImportWorker.on('failed', (job, err) => {
  console.error(`employee-import job ${job?.id} failed:`, err.message);
});
