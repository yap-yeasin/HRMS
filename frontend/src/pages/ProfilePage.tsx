import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { apiClient, extractErrorMessage } from '../api/client';

function initialsFor(username: string): string {
  const clean = username.replace(/[^a-zA-Z0-9]/g, ' ').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase() || '?';
}

export default function ProfilePage() {
  const { user, hasPermission } = useAuth();
  const canEditContact = hasPermission('users.edit');

  if (!user) return null;

  return (
    <div style={{ maxWidth: 640 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: '50%',
            background: 'var(--color-accent)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 22,
            fontWeight: 700,
          }}
        >
          {initialsFor(user.username)}
        </div>
        <div>
          <h1 style={{ fontSize: 20, margin: 0 }}>{user.username}</h1>
          <div style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>{user.roles.join(', ') || 'No role assigned'}</div>
        </div>
      </div>

      <div className="card" style={{ padding: 24, marginBottom: 20 }}>
        <h3 style={{ marginTop: 0, fontSize: 14 }}>Account</h3>
        <dl style={{ display: 'grid', gridTemplateColumns: '140px 1fr', rowGap: 10, fontSize: 13, margin: 0 }}>
          <dt style={{ color: 'var(--color-ink-muted)' }}>Username</dt>
          <dd style={{ margin: 0 }}>{user.username}</dd>
          <dt style={{ color: 'var(--color-ink-muted)' }}>Email</dt>
          <dd style={{ margin: 0 }}>{user.email ?? '—'}</dd>
          <dt style={{ color: 'var(--color-ink-muted)' }}>Roles</dt>
          <dd style={{ margin: 0 }}>{user.roles.join(', ') || '—'}</dd>
          <dt style={{ color: 'var(--color-ink-muted)' }}>Branch access</dt>
          <dd style={{ margin: 0 }}>{user.branchScope.includes('*') ? 'All branches' : `${user.branchScope.length} branch(es)`}</dd>
        </dl>
      </div>

      {canEditContact && <EditContactCard />}

      <ChangePasswordCard />
    </div>
  );
}

function EditContactCard() {
  const { user } = useAuth();
  const [email, setEmail] = useState(user?.email ?? '');
  const [mobile, setMobile] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setSubmitting(true);
    try {
      await apiClient.put(`/users/${user!.id}`, { email: email || undefined, mobile: mobile || undefined });
      setSuccess(true);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card" style={{ padding: 24, marginBottom: 20 }}>
      <h3 style={{ marginTop: 0, fontSize: 14 }}>Edit contact info</h3>
      {error && <div className="error-banner">{error}</div>}
      {success && <div style={{ fontSize: 13, color: 'var(--color-success)', marginBottom: 12 }}>Saved.</div>}
      <div className="field">
        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="field">
        <label>Mobile</label>
        <input value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Leave blank to keep unchanged" />
      </div>
      <button type="submit" className="btn btn-primary" disabled={submitting}>
        {submitting ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}

function ChangePasswordCard() {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setSubmitting(true);
    try {
      await apiClient.post('/auth/change-password', { old_password: oldPassword, new_password: newPassword });
      setOldPassword('');
      setNewPassword('');
      setSuccess(true);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card" style={{ padding: 24 }}>
      <h3 style={{ marginTop: 0, fontSize: 14 }}>Change password</h3>
      {error && <div className="error-banner">{error}</div>}
      {success && <div style={{ fontSize: 13, color: 'var(--color-success)', marginBottom: 12 }}>Password changed.</div>}
      <div className="field">
        <label>Current password</label>
        <input required type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
      </div>
      <div className="field">
        <label>New password (min 8 characters)</label>
        <input required minLength={8} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-primary" disabled={submitting}>
        {submitting ? 'Saving…' : 'Change Password'}
      </button>
    </form>
  );
}
