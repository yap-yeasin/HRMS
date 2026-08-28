import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';
import StatusBadge from '../components/StatusBadge';
import { formatDate } from '../utils/dateFormat';

interface EmployeeRow {
  id: string;
  employeeNo: string;
  fullName: string;
  personalEmail: string | null;
  employmentStatus: string;
  joiningDate: string;
}

export default function EmployeesPage() {
  const [rows, setRows] = useState<EmployeeRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pageSize = 20;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const timeout = setTimeout(() => {
      apiClient
        .get<ApiEnvelope<EmployeeRow[]>>('/employees', { params: { page, page_size: pageSize, search: search || undefined } })
        .then((res) => {
          if (cancelled) return;
          setRows(res.data.data);
          setTotal((res.data.meta?.total as number) ?? 0);
        })
        .catch((err) => {
          if (!cancelled) setError(extractErrorMessage(err));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 300); // debounce search input

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [page, search]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Employees</h1>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0 }}>{total} total</p>
        </div>
        <Link to="/employees/new" className="btn btn-primary">
          + Add Employee
        </Link>
      </div>

      <div style={{ marginBottom: 16 }}>
        <input
          placeholder="Search by name, employee no, or email…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          style={{
            width: '100%',
            maxWidth: 360,
            padding: '9px 12px',
            border: '1px solid var(--color-border)',
            borderRadius: 6,
            background: '#fff',
          }}
        />
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No employees found.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee No.</th>
                <th>Name</th>
                <th>Email</th>
                <th>Joining Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.employeeNo}</td>
                  <td>
                    <Link to={`/employees/${r.id}`}>{r.fullName}</Link>
                  </td>
                  <td>{r.personalEmail ?? '—'}</td>
                  <td>{formatDate(r.joiningDate)}</td>
                  <td>
                    <StatusBadge status={r.employmentStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div style={{ display: 'flex', gap: 8, marginTop: 16, alignItems: 'center' }}>
          <button className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>
            Page {page} of {totalPages}
          </span>
          <button className="btn btn-secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}
