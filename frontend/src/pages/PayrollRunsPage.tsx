import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';
import { useOptions } from '../api/useOptions';
import StatusBadge from '../components/StatusBadge';

interface PayrollRunRow {
  id: string;
  status: string;
  payrollPeriodId: string;
  completedAt: string | null;
}

interface PayrollResultRow {
  id: string;
  employeeId: string;
  grossEarnings: string;
  totalOt: string;
  totalDeduction: string;
  netSalary: string;
  employee?: { fullName: string; employeeNo: string };
}

interface JobStatus {
  id: string;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  resultJson: any;
  errorMessage: string | null;
}

export default function PayrollRunsPage() {
  const { options: periods } = useOptions('/payroll/periods');
  const { options: branches } = useOptions('/branches');
  const [periodId, setPeriodId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [job, setJob] = useState<JobStatus | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const pollRef = useRef<number | null>(null);

  useEffect(() => () => { if (pollRef.current) window.clearInterval(pollRef.current); }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    setJob(null);
    try {
      const res = await apiClient.post('/payroll/runs', { payroll_period_id: periodId, branch_id: branchId || undefined });
      const { run_id, job_id } = res.data.data;
      setActiveRunId(run_id);
      setJob({ id: job_id, status: 'QUEUED', resultJson: null, errorMessage: null });

      pollRef.current = window.setInterval(async () => {
        const statusRes = await apiClient.get<ApiEnvelope<JobStatus>>(`/payroll/runs/jobs/${job_id}`);
        setJob(statusRes.data.data);
        if (['COMPLETED', 'FAILED'].includes(statusRes.data.data.status) && pollRef.current) {
          window.clearInterval(pollRef.current);
        }
      }, 1500);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Payroll Runs</h1>
      <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, marginBottom: 20 }}>
        Calculation pulls attendance, approved leave, and calculated overtime for the period automatically. Draft →
        Validate → Approve → Lock; locked runs require a reason to reopen and are audit-logged.
      </p>

      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, marginBottom: 24, display: 'flex', gap: 12, alignItems: 'flex-end' }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Payroll period</label>
          <select required value={periodId} onChange={(e) => setPeriodId(e.target.value)}>
            <option value="">— Select —</option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || p.id}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Branch (optional — blank runs all)</label>
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            <option value="">— All branches —</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Starting…' : 'Run Payroll'}
        </button>
      </form>

      {error && <div className="error-banner">{error}</div>}

      {job && activeRunId && (
        <div style={{ marginBottom: 24 }}>
          <div className="card" style={{ padding: 16, marginBottom: 16, fontSize: 13 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <strong>Job {job.id}</strong>
              <StatusBadge status={job.status} />
            </div>
            {job.errorMessage && <div className="error-banner" style={{ marginTop: 8 }}>{job.errorMessage}</div>}
            {job.resultJson && (
              <div style={{ color: 'var(--color-ink-muted)', marginTop: 6 }}>
                {job.resultJson.processed} of {job.resultJson.employeeCount} employees calculated
                {job.resultJson.errors?.length > 0 && `, ${job.resultJson.errors.length} errors`}
              </div>
            )}
          </div>
          {job.status === 'COMPLETED' && <PayrollRunDetail runId={activeRunId} />}
        </div>
      )}
    </div>
  );
}

function PayrollRunDetail({ runId }: { runId: string }) {
  const [run, setRun] = useState<PayrollRunRow | null>(null);
  const [results, setResults] = useState<PayrollResultRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [acting, setActing] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [showReopen, setShowReopen] = useState(false);

  function reload() {
    Promise.all([
      apiClient.get<ApiEnvelope<PayrollRunRow>>(`/payroll/runs/${runId}`),
      apiClient.get<ApiEnvelope<PayrollResultRow[]>>(`/payroll/runs/${runId}/employees`),
    ]).then(([runRes, resultsRes]) => {
      setRun(runRes.data.data);
      setResults(resultsRes.data.data);
    });
  }
  useEffect(reload, [runId]);

  async function act(action: 'validate' | 'approve' | 'lock') {
    setActing(true);
    setError(null);
    try {
      const res = await apiClient.post(`/payroll/runs/${runId}/${action}`, {});
      if (action === 'validate' && res.data.data.warnings) setWarnings(res.data.data.warnings);
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setActing(false);
    }
  }

  async function handleReopen(e: FormEvent) {
    e.preventDefault();
    setActing(true);
    setError(null);
    try {
      await apiClient.post(`/payroll/runs/${runId}/reopen`, { reason: reopenReason });
      setShowReopen(false);
      setReopenReason('');
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setActing(false);
    }
  }

  if (!run) return null;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>Run #{run.id}</h3>
          <StatusBadge status={run.status} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {run.status === 'DRAFT' && (
            <button className="btn btn-primary" disabled={acting} onClick={() => act('validate')}>
              Validate
            </button>
          )}
          {run.status === 'VALIDATED' && (
            <button className="btn btn-primary" disabled={acting} onClick={() => act('approve')}>
              Approve
            </button>
          )}
          {run.status === 'APPROVED' && (
            <button className="btn btn-primary" disabled={acting} onClick={() => act('lock')}>
              Lock
            </button>
          )}
          {run.status === 'LOCKED' && (
            <button className="btn btn-secondary" disabled={acting} onClick={() => setShowReopen(true)}>
              Reopen
            </button>
          )}
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}
      {warnings.length > 0 && (
        <div className="error-banner" style={{ background: '#fdf3e2', borderColor: '#f0d9a8', color: '#92600a' }}>
          {warnings.join(' ')}
        </div>
      )}

      {showReopen && (
        <form onSubmit={handleReopen} className="card" style={{ padding: 16, marginBottom: 16 }}>
          <div className="field">
            <label>Reason for reopening (required, min 10 characters — audit-logged)</label>
            <input required minLength={10} value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn btn-primary" disabled={acting}>
              Confirm Reopen
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setShowReopen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="card">
        {results.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No results yet.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Gross</th>
                <th>OT</th>
                <th>Deductions</th>
                <th>Net Salary</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id}>
                  <td>{r.employee ? `${r.employee.fullName} (${r.employee.employeeNo})` : r.employeeId}</td>
                  <td>{r.grossEarnings}</td>
                  <td>{r.totalOt}</td>
                  <td>{r.totalDeduction}</td>
                  <td style={{ fontWeight: 600 }}>{r.netSalary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
