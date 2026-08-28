import { Worker, Job } from 'bullmq';
import { redisConnection } from '../connection';
import { markRunning, markCompleted, markFailed } from '../../utils/asyncJob';
import { processAttendanceForBranch } from '../../modules/attendance/attendanceEngine';

export interface AttendanceProcessingJobData {
  asyncJobId: string;
  branchId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
}

export const attendanceProcessingWorker = new Worker<AttendanceProcessingJobData>(
  'attendance-processing',
  async (job: Job<AttendanceProcessingJobData>) => {
    const asyncJobId = BigInt(job.data.asyncJobId);
    await markRunning(asyncJobId);

    try {
      const result = await processAttendanceForBranch(
        BigInt(job.data.branchId),
        new Date(job.data.startDate),
        new Date(job.data.endDate)
      );
      await markCompleted(asyncJobId, result);
      return result;
    } catch (err: any) {
      await markFailed(asyncJobId, err.message ?? 'Unknown error');
      throw err;
    }
  },
  { connection: redisConnection, concurrency: 1 } // one branch-range job at a time — this is a heavy batch op
);

attendanceProcessingWorker.on('failed', (job, err) => {
  console.error(`attendance-processing job ${job?.id} failed:`, err.message);
});
