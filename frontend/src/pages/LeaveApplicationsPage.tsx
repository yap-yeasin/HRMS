import { useEffect, useState } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';
import { formatDate } from '../utils/dateFormat';
import StatusBadge from '../components/StatusBadge';

interface LeaveApplicationRow {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  totalDays: string;
  status: string;
  reason: string | null;
  employee?: { fullName: string; employeeNo: string };
  leaveType?: { name: string; code: string };
}

export default function LeaveApplicationsPage() {
  const [rows, setRows] = useState<LeaveApplicationRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingOn, setActingOn] = useState<string | null>(null);

  function reload() {
    setLoading(true);
    apiClient
      .get<ApiEnvelope<LeaveApplicationRow[]>>('/leave-applications', {
        params: { status: statusFilter || undefined, page_size: 50 },
      })
      .then((res) => setRows(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(reload, [statusFilter]);

  async function act(id: string, action: 'approve' | 'reject' | 'cancel') {
    setActingOn(id);
    setError(null);
    try {
      await apiClient.post(`/leave-applications/${id}/${action}`, {});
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
          <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Leave Applications</h1>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0 }}>
            Approving reserves the balance and marks the covered dates ON_LEAVE in attendance.
          </p>
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)' }}>
          <option value="">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No leave applications found.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Type</th>
                <th>Dates</th>
                <th>Days</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.employee ? `${r.employee.fullName} (${r.employee.employeeNo})` : r.employeeId}</td>
                  <td>{r.leaveType?.name ?? '—'}</td>
                  <td>
                    {formatDate(r.startDate)} – {formatDate(r.endDate)}
                  </td>
                  <td>{r.totalDays}</td>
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
                    {r.status === 'APPROVED' && (
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        disabled={actingOn === r.id}
                        onClick={() => act(r.id, 'cancel')}
                      >
                        Cancel
                      </button>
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
