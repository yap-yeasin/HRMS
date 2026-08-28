const POSITIVE = new Set(['ACTIVE', 'PRESENT', 'COMPLETED', 'APPROVED']);
const CAUTION = new Set(['ON_PROBATION', 'ON_LEAVE', 'SUSPENDED', 'HALF_DAY', 'LATE', 'RUNNING', 'QUEUED', 'PENDING']);
const NEGATIVE = new Set(['RESIGNED', 'TERMINATED', 'RETIRED', 'INACTIVE', 'ABSENT', 'FAILED', 'REJECTED']);

export default function StatusBadge({ status }: { status: string }) {
  let className = 'badge badge-inactive';
  if (POSITIVE.has(status)) className = 'badge badge-active';
  else if (CAUTION.has(status)) className = 'badge badge-caution';
  else if (NEGATIVE.has(status)) className = 'badge badge-negative';

  return <span className={className}>{status.replace(/_/g, ' ')}</span>;
}
