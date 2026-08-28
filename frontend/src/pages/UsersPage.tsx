import { useEffect, useState, type FormEvent } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';
import { useOptions } from '../api/useOptions';
import StatusBadge from '../components/StatusBadge';
import { formatDateTime } from '../utils/dateFormat';

interface UserRow {
  id: string;
  username: string;
  email: string | null;
  mobile: string | null;
  status: string;
  lastLoginAt: string | null;
}

export default function UsersPage() {
  const { options: roles } = useOptions('/roles');
  const [rows, setRows] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actingOn, setActingOn] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<Set<string>>(new Set());

  function reload() {
    setLoading(true);
    apiClient
      .get<ApiEnvelope<UserRow[]>>('/users')
      .then((res) => setRows(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }
  useEffect(reload, []);

  function toggleRole(code: string) {
    setSelectedRoles((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post('/users', {
        username,
        email: email || undefined,
        password,
        role_codes: Array.from(selectedRoles),
      });
      setUsername('');
      setEmail('');
      setPassword('');
      setSelectedRoles(new Set());
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDisable(id: string) {
    setActingOn(id);
    try {
      await apiClient.post(`/users/${id}/disable`, {});
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setActingOn(null);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Users</h1>
      <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, marginBottom: 20 }}>
        Roles come from role codes (from the Roles page). A user with no roles has no permissions.
      </p>

      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, marginBottom: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 16 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Username</label>
            <input required minLength={3} value={username} onChange={(e) => setUsername(e.target.value)} />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Password</label>
            <input required minLength={8} type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>Roles</label>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 4 }}>
            {roles.map((r) => (
              <label key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 400, textTransform: 'none' }}>
                <input type="checkbox" checked={selectedRoles.has(r.code)} onChange={() => toggleRole(r.code)} />
                {r.name}
              </label>
            ))}
          </div>
        </div>
        {error && <div className="error-banner">{error}</div>}
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : '+ Add User'}
        </button>
      </form>

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No users yet.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Email</th>
                <th>Last login</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td>{u.username}</td>
                  <td>{u.email ?? '—'}</td>
                  <td>{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}</td>
                  <td><StatusBadge status={u.status} /></td>
                  <td>
                    {u.status === 'ACTIVE' && (
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        disabled={actingOn === u.id}
                        onClick={() => handleDisable(u.id)}
                      >
                        Disable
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
