import { useEffect, useState, type FormEvent } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';

interface RoleRow {
  id: string;
  code: string;
  name: string;
  permissions: string[];
}

interface PermissionRow {
  id: string;
  code: string;
  moduleCode: string;
  actionCode: string;
}

export default function RolesPage() {
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editingSelection, setEditingSelection] = useState<Set<string>>(new Set());
  const [savingPermissions, setSavingPermissions] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');

  function reload() {
    setLoading(true);
    Promise.all([
      apiClient.get<ApiEnvelope<RoleRow[]>>('/roles'),
      apiClient.get<ApiEnvelope<PermissionRow[]>>('/permissions'),
    ])
      .then(([rolesRes, permsRes]) => {
        setRoles(rolesRes.data.data);
        setPermissions(permsRes.data.data);
      })
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }
  useEffect(reload, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post('/roles', { code, name });
      setCode('');
      setName('');
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function openEditor(role: RoleRow) {
    setEditingRoleId(role.id);
    setEditingSelection(new Set(role.permissions));
  }

  function togglePermission(code: string) {
    setEditingSelection((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function savePermissions() {
    if (!editingRoleId) return;
    setSavingPermissions(true);
    setError(null);
    try {
      await apiClient.post(`/roles/${editingRoleId}/permissions`, { permission_codes: Array.from(editingSelection) });
      setEditingRoleId(null);
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSavingPermissions(false);
    }
  }

  const modules = Array.from(new Set(permissions.map((p) => p.moduleCode))).sort();

  return (
    <div>
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Roles</h1>
      <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, marginBottom: 20 }}>
        Each role is a bundle of module.action permissions, assignable to any number of users.
      </p>

      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-end' }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Code</label>
          <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. HR_MANAGER" />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Name</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. HR Manager" />
        </div>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : '+ Add Role'}
        </button>
      </form>

      {error && <div className="error-banner">{error}</div>}

      {editingRoleId && (
        <div className="card" style={{ padding: 20, marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 14 }}>Edit permissions — {editingSelection.size} selected</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" disabled={savingPermissions} onClick={savePermissions}>
                {savingPermissions ? 'Saving…' : 'Save'}
              </button>
              <button className="btn btn-secondary" onClick={() => setEditingRoleId(null)}>
                Cancel
              </button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, maxHeight: 400, overflowY: 'auto' }}>
            {modules.map((mod) => (
              <div key={mod}>
                <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-ink-muted)', marginBottom: 6 }}>{mod}</div>
                {permissions
                  .filter((p) => p.moduleCode === mod)
                  .map((p) => (
                    <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, marginBottom: 4 }}>
                      <input type="checkbox" checked={editingSelection.has(p.code)} onChange={() => togglePermission(p.code)} />
                      {p.actionCode}
                    </label>
                  ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Permissions</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {roles.map((r) => (
                <tr key={r.id}>
                  <td>{r.code}</td>
                  <td>{r.name}</td>
                  <td style={{ color: 'var(--color-ink-muted)' }}>{r.permissions.length} granted</td>
                  <td>
                    <button className="btn btn-secondary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => openEditor(r)}>
                      Edit permissions
                    </button>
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
