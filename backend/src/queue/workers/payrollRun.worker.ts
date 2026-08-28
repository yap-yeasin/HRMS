import { Worker, Job } from 'bullmq';
import { redisConnection } from '../connection';
import { markRunning, markCompleted, markFailed } from '../../utils/asyncJob';
import { runPayrollForBranch } from '../../modules/payroll/payrollEngine';

export interface PayrollRunJobData {
  asyncJobId: string;
  payrollRunId: string;
}

export const payrollRunWorker = new Worker<PayrollRunJobData>(
  'payroll-run',
  async (job: Job<PayrollRunJobData>) => {
    const asyncJobId = BigInt(job.data.asyncJobId);
    await markRunning(asyncJobId);

    try {
      const result = await runPayrollForBranch(BigInt(job.data.payrollRunId));
      await markCompleted(asyncJobId, result);
      return result;
    } catch (err: any) {
      await markFailed(asyncJobId, err.message ?? 'Unknown error');
      throw err;
    }
  },
  { connection: redisConnection, concurrency: 1 } // payroll runs are heavy and financially sensitive — never parallelize
);

payrollRunWorker.on('failed', (job, err) => {
  console.error(`payroll-run job ${job?.id} failed:`, err.message);
});
