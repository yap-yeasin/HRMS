import { useEffect, useState, type FormEvent } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';
import { useOptions } from '../api/useOptions';

const DAYS = [
  { value: 1, label: 'Sunday' },
  { value: 2, label: 'Monday' },
  { value: 3, label: 'Tuesday' },
  { value: 4, label: 'Wednesday' },
  { value: 5, label: 'Thursday' },
  { value: 6, label: 'Friday' },
  { value: 7, label: 'Saturday' },
];

interface WeeklyOffPolicyRow {
  id: string;
  name: string;
  branchId: string | null;
  offDaysJson: number[];
  status: string;
}

// NOTE: hardcoded to the seeded demo company, same as the employee form —
// a company picker belongs here once multi-company selection matters.
const DEMO_COMPANY_ID = '1';

export default function WeeklyOffPoliciesPage() {
  const { options: branches } = useOptions('/branches', { company_id: DEMO_COMPANY_ID });
  const [rows, setRows] = useState<WeeklyOffPolicyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [branchId, setBranchId] = useState('');
  const [selectedDays, setSelectedDays] = useState<Set<number>>(new Set());
  const [submitting, setSubmitting] = useState(false);

  function reload() {
    setLoading(true);
    apiClient
      .get<ApiEnvelope<WeeklyOffPolicyRow[]>>('/weekly-off-policies', { params: { company_id: DEMO_COMPANY_ID } })
      .then((res) => setRows(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(reload, []);

  function toggleDay(day: number) {
    setSelectedDays((prev) => {
      const next = new Set(prev);
      if (next.has(day)) next.delete(day);
      else next.add(day);
      return next;
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (selectedDays.size === 0) {
      setError('Select at least one off-day.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post('/weekly-off-policies', {
        company_id: DEMO_COMPANY_ID,
        branch_id: branchId || undefined,
        name,
        off_days_json: Array.from(selectedDays).sort(),
      });
      setName('');
      setBranchId('');
      setSelectedDays(new Set());
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Weekly-Off Policies</h1>
      <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, marginBottom: 20 }}>
        Defines which days count as the weekly off for a branch (or company-wide if no branch is selected). This
        directly drives weekend detection in the overtime engine — nothing about "the weekend" is assumed by the system.
      </p>

      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, marginBottom: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Policy name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Standard Weekly Off" />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Branch (optional — blank applies company-wide)</label>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">— Company-wide —</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label>Off days</label>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 4 }}>
            {DAYS.map((d) => (
              <label key={d.value} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 400, textTransform: 'none' }}>
                <input type="checkbox" checked={selectedDays.has(d.value)} onChange={() => toggleDay(d.value)} />
                {d.label}
              </label>
            ))}
          </div>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : 'Save Policy'}
        </button>
      </form>

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No weekly-off policies configured yet.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Scope</th>
                <th>Off Days</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>{r.branchId ? branches.find((b) => b.id === r.branchId)?.name ?? r.branchId : 'Company-wide'}</td>
                  <td>{r.offDaysJson.map((d) => DAYS.find((x) => x.value === d)?.label).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
