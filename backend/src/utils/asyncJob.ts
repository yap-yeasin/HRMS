import { prisma } from '../config/prisma';

// Generic async-job bookkeeping (API spec §21: "every async job must have a
// status endpoint and retry-safe implementation"). The actual work is
// dispatched to a BullMQ queue by the caller — this module only tracks
// status in the DB so GET /.../:job_id works even if the worker process is
// separate from the API process.

export async function createJob(params: {
  jobType: string;
  requestedBy?: bigint;
  branchId?: bigint;
  paramsJson?: unknown;
}) {
  return prisma.asyncJob.create({
    data: {
      jobType: params.jobType,
      requestedBy: params.requestedBy,
      branchId: params.branchId,
      paramsJson: params.paramsJson as any,
      status: 'QUEUED',
    },
  });
}

export async function markRunning(jobId: bigint) {
  return prisma.asyncJob.update({ where: { id: jobId }, data: { status: 'RUNNING', startedAt: new Date() } });
}

export async function markCompleted(jobId: bigint, resultJson: unknown) {
  return prisma.asyncJob.update({
    where: { id: jobId },
    data: { status: 'COMPLETED', completedAt: new Date(), resultJson: resultJson as any },
  });
}

export async function markFailed(jobId: bigint, errorMessage: string) {
  return prisma.asyncJob.update({
    where: { id: jobId },
    data: { status: 'FAILED', completedAt: new Date(), errorMessage },
  });
}

export function serializeJob(job: any) {
  return {
    id: String(job.id),
    jobType: job.jobType,
    status: job.status,
    resultJson: job.resultJson,
    errorMessage: job.errorMessage,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    createdAt: job.createdAt,
  };
}
