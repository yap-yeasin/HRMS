import { useEffect, useState, type FormEvent } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';
import { useOptions } from '../api/useOptions';
import { formatDate, formatTime } from '../utils/dateFormat';
import StatusBadge from '../components/StatusBadge';

interface OvertimeRequestRow {
  id: string;
  employeeId: string;
  otDate: string;
  startDatetime: string;
  endDatetime: string;
  requestedMinutes: number;
  status: string;
  employee?: { fullName: string; employeeNo: string };
}

interface EmployeeOption {
  id: string;
  fullName: string;
  employeeNo: string;
}

export default function OvertimePage() {
  const { options: branches } = useOptions('/branches');
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [rows, setRows] = useState<OvertimeRequestRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingOn, setActingOn] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({ employee_id: '', branch_id: '', ot_date: '', start_datetime: '', end_datetime: '', reason: '' });

  function update<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function reload() {
    setLoading(true);
    apiClient
      .get<ApiEnvelope<OvertimeRequestRow[]>>('/overtime/requests', { params: { status: statusFilter || undefined, page_size: 50 } })
      .then((res) => setRows(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(reload, [statusFilter]);
  useEffect(() => {
    apiClient
      .get<ApiEnvelope<EmployeeOption[]>>('/employees', { params: { page_size: 100 } })
      .then((res) => setEmployees(res.data.data))
      .catch(() => setEmployees([]));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post('/overtime/requests', {
        employee_id: form.employee_id,
        branch_id: form.branch_id,
        ot_date: form.ot_date,
        start_datetime: form.start_datetime,
        end_datetime: form.end_datetime,
        reason: form.reason || undefined,
      });
      setForm({ employee_id: '', branch_id: '', ot_date: '', start_datetime: '', end_datetime: '', reason: '' });
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function act(id: string, action: 'approve' | 'reject') {
    setActingOn(id);
    setError(null);
    try {
      await apiClient.post(`/overtime/requests/${id}/${action}`, {});
      if (action === 'approve') {
        await apiClient.post('/overtime/calculate', { request_id: id }).catch(() => {});
      }
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setActingOn(null);
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Overtime Requests</h1>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0 }}>
            Approving automatically calculates the amount against the resolved overtime policy.
          </p>
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)' }}>
          <option value="">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, marginBottom: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
          <div className="field">
            <label>Employee</label>
            <select required value={form.employee_id} onChange={(e) => update('employee_id', e.target.value)}>
              <option value="">— Select —</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.fullName} ({e.employeeNo})</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Branch</label>
            <select required value={form.branch_id} onChange={(e) => update('branch_id', e.target.value)}>
              <option value="">— Select —</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>OT date</label>
            <input required type="date" value={form.ot_date} onChange={(e) => update('ot_date', e.target.value)} />
          </div>
          <div className="field">
            <label>Start</label>
            <input required type="datetime-local" value={form.start_datetime} onChange={(e) => update('start_datetime', e.target.value)} />
          </div>
          <div className="field">
            <label>End</label>
            <input required type="datetime-local" value={form.end_datetime} onChange={(e) => update('end_datetime', e.target.value)} />
          </div>
          <div className="field">
            <label>Reason</label>
            <input value={form.reason} onChange={(e) => update('reason', e.target.value)} />
          </div>
        </div>
        {error && <div className="error-banner">{error}</div>}
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Submitting…' : '+ Submit Overtime Request'}
        </button>
      </form>

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No overtime requests found.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Date</th>
                <th>Window</th>
                <th>Minutes</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.employee ? `${r.employee.fullName} (${r.employee.employeeNo})` : r.employeeId}</td>
                  <td>{formatDate(r.otDate)}</td>
                  <td>
                    {formatTime(r.startDatetime)} – {formatTime(r.endDatetime)}
                  </td>
                  <td>{r.requestedMinutes}</td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                  <td>
                    {r.status === 'PENDING' && (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          className="btn btn-primary"
                          style={{ padding: '5px 10px', fontSize: 12 }}
                          disabled={actingOn === r.id}
                          onClick={() => act(r.id, 'approve')}
                        >
                          Approve
                        </button>
                        <button
                          className="btn btn-secondary"
                          style={{ padding: '5px 10px', fontSize: 12 }}
                          disabled={actingOn === r.id}
                          onClick={() => act(r.id, 'reject')}
                        >
                          Reject
                        </button>
                      </div>
                    )}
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
