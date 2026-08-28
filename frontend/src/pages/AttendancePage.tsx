import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';
import { useOptions } from '../api/useOptions';
import StatusBadge from '../components/StatusBadge';
import { formatDate, formatTime } from '../utils/dateFormat';

interface AttendanceDailyRow {
  id: string;
  attendanceDate: string;
  employeeId: string;
  status: string;
  firstIn: string | null;
  lastOut: string | null;
  lateMinutes: number;
  overtimeMinutes: number;
  employee?: { fullName: string; employeeNo: string };
  shift?: { name: string; code: string } | null;
}

interface JobStatus {
  id: string;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  resultJson: any;
  errorMessage: string | null;
}

export default function AttendancePage() {
  const { options: branches } = useOptions('/branches');
  const [branchId, setBranchId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [job, setJob] = useState<JobStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const pollRef = useRef<number | null>(null);

  const [rows, setRows] = useState<AttendanceDailyRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(true);

  function loadDaily() {
    setLoadingRows(true);
    apiClient
      .get<ApiEnvelope<AttendanceDailyRow[]>>('/attendance/daily', { params: { page_size: 30 } })
      .then((res) => setRows(res.data.data))
      .catch(() => setRows([]))
      .finally(() => setLoadingRows(false));
  }

  useEffect(() => {
    loadDaily();
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    setJob(null);
    try {
      const res = await apiClient.post('/attendance/process', {
        branch_id: branchId,
        start_date: startDate,
        end_date: endDate,
      });
      const jobId = res.data.data.job_id;
      setJob({ id: jobId, status: 'QUEUED', resultJson: null, errorMessage: null });

      pollRef.current = window.setInterval(async () => {
        const statusRes = await apiClient.get<ApiEnvelope<JobStatus>>(`/attendance/process/${jobId}`);
        setJob(statusRes.data.data);
        if (['COMPLETED', 'FAILED'].includes(statusRes.data.data.status)) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          if (statusRes.data.data.status === 'COMPLETED') loadDaily();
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
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Attendance</h1>
      <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, marginBottom: 20 }}>
        Processing runs as a background job (queued via BullMQ) — punches never get calculated inline on the
        device webhook.
      </p>

      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, marginBottom: 24, display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Branch</label>
          <select required value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            <option value="">— Select —</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Start date</label>
          <input required type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>End date</label>
          <input required type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Queuing…' : 'Process Attendance'}
        </button>
      </form>

      {error && <div className="error-banner">{error}</div>}

      {job && (
        <div className="card" style={{ padding: 16, marginBottom: 24, fontSize: 13 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: job.resultJson ? 10 : 0 }}>
            <strong>Job {job.id}</strong>
            <StatusBadge status={job.status} />
          </div>
          {job.errorMessage && <div className="error-banner" style={{ marginTop: 8 }}>{job.errorMessage}</div>}
          {job.resultJson && (
            <div style={{ color: 'var(--color-ink-muted)' }}>
              {job.resultJson.processed} of {job.resultJson.employeeCount} employee-days processed
              {job.resultJson.errors?.length > 0 && `, ${job.resultJson.errors.length} errors`}
            </div>
          )}
        </div>
      )}

      <div className="card">
        {loadingRows ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>
            No attendance records yet — run processing above once raw punches exist.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Employee</th>
                <th>Shift</th>
                <th>In</th>
                <th>Out</th>
                <th>Late (min)</th>
                <th>OT (min)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{formatDate(r.attendanceDate)}</td>
                  <td>{r.employee ? `${r.employee.fullName} (${r.employee.employeeNo})` : r.employeeId}</td>
                  <td>{r.shift?.name ?? '—'}</td>
                  <td>{r.firstIn ? formatTime(r.firstIn) : '—'}</td>
                  <td>{r.lastOut ? formatTime(r.lastOut) : '—'}</td>
                  <td>{r.lateMinutes || '—'}</td>
                  <td>{r.overtimeMinutes || '—'}</td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
