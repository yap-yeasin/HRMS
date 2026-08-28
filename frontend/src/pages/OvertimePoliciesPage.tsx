import { useEffect, useState, type FormEvent } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';
import { useOptions } from '../api/useOptions';

interface OvertimePolicyRow {
  id: string;
  name: string;
  branchId: string | null;
  multiplier: string;
  weekendMultiplier: string;
  holidayMultiplier: string;
  nightMultiplier: string;
  nightStartTime: string | null;
  nightEndTime: string | null;
  rateType: string;
}

const DEMO_COMPANY_ID = '1';

function formatTime(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toISOString().slice(11, 16);
}

export default function OvertimePoliciesPage() {
  const { options: branches } = useOptions('/branches', { company_id: DEMO_COMPANY_ID });
  const { options: employeeTypes } = useOptions('/employee-types', { company_id: DEMO_COMPANY_ID });
  const [rows, setRows] = useState<OvertimePolicyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    branch_id: '',
    employee_type_id: '',
    multiplier: '1.5',
    weekend_multiplier: '2.0',
    holiday_multiplier: '2.0',
    night_multiplier: '1.5',
    night_start_time: '',
    night_end_time: '',
    rate_type: 'FIXED',
    fixed_hourly_rate: '',
    effective_from: '',
  });

  function update<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function reload() {
    setLoading(true);
    apiClient
      .get<ApiEnvelope<OvertimePolicyRow[]>>('/overtime/policies', { params: { company_id: DEMO_COMPANY_ID } })
      .then((res) => setRows(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(reload, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        company_id: DEMO_COMPANY_ID,
        name: form.name,
        multiplier: Number(form.multiplier),
        weekend_multiplier: Number(form.weekend_multiplier),
        holiday_multiplier: Number(form.holiday_multiplier),
        night_multiplier: Number(form.night_multiplier),
        rate_type: form.rate_type,
        effective_from: form.effective_from,
      };
      if (form.branch_id) payload.branch_id = form.branch_id;
      if (form.employee_type_id) payload.employee_type_id = form.employee_type_id;
      if (form.night_start_time) payload.night_start_time = form.night_start_time;
      if (form.night_end_time) payload.night_end_time = form.night_end_time;
      if (form.fixed_hourly_rate) payload.fixed_hourly_rate = Number(form.fixed_hourly_rate);

      await apiClient.post('/overtime/policies', payload);
      setForm({
        name: '',
        branch_id: '',
        employee_type_id: '',
        multiplier: '1.5',
        weekend_multiplier: '2.0',
        holiday_multiplier: '2.0',
        night_multiplier: '1.5',
        night_start_time: '',
        night_end_time: '',
        rate_type: 'FIXED',
        fixed_hourly_rate: '',
        effective_from: '',
      });
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Overtime Policies</h1>
      <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, marginBottom: 20 }}>
        Night-window start/end and all multipliers are set here per policy — the calculation engine never assumes a
        time window on its own. If an employee's assigned shift already covers the requested OT time, it always
        counts as normal working hours regardless of these settings.
      </p>

      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, marginBottom: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
          <div className="field">
            <label>Policy name</label>
            <input required value={form.name} onChange={(e) => update('name', e.target.value)} />
          </div>
          <div className="field">
            <label>Branch (optional)</label>
            <select value={form.branch_id} onChange={(e) => update('branch_id', e.target.value)}>
              <option value="">— All branches —</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Employee type (optional)</label>
            <select value={form.employee_type_id} onChange={(e) => update('employee_type_id', e.target.value)}>
              <option value="">— All types —</option>
              {employeeTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Normal multiplier</label>
            <input required type="number" step="0.1" value={form.multiplier} onChange={(e) => update('multiplier', e.target.value)} />
          </div>
          <div className="field">
            <label>Weekend multiplier</label>
            <input required type="number" step="0.1" value={form.weekend_multiplier} onChange={(e) => update('weekend_multiplier', e.target.value)} />
          </div>
          <div className="field">
            <label>Holiday multiplier</label>
            <input required type="number" step="0.1" value={form.holiday_multiplier} onChange={(e) => update('holiday_multiplier', e.target.value)} />
          </div>

          <div className="field">
            <label>Night multiplier</label>
            <input required type="number" step="0.1" value={form.night_multiplier} onChange={(e) => update('night_multiplier', e.target.value)} />
          </div>
          <div className="field">
            <label>Night window start</label>
            <input type="time" value={form.night_start_time} onChange={(e) => update('night_start_time', e.target.value)} />
          </div>
          <div className="field">
            <label>Night window end</label>
            <input type="time" value={form.night_end_time} onChange={(e) => update('night_end_time', e.target.value)} />
          </div>

          <div className="field">
            <label>Rate type</label>
            <select value={form.rate_type} onChange={(e) => update('rate_type', e.target.value)}>
              <option value="FIXED">Fixed hourly rate</option>
              <option value="MULTIPLIER">Against base salary (needs Phase 6)</option>
            </select>
          </div>
          <div className="field">
            <label>Fixed hourly rate</label>
            <input
              type="number"
              step="0.01"
              disabled={form.rate_type !== 'FIXED'}
              value={form.fixed_hourly_rate}
              onChange={(e) => update('fixed_hourly_rate', e.target.value)}
            />
          </div>
          <div className="field">
            <label>Effective from</label>
            <input required type="date" value={form.effective_from} onChange={(e) => update('effective_from', e.target.value)} />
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
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No overtime policies configured yet.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Normal</th>
                <th>Weekend</th>
                <th>Holiday</th>
                <th>Night</th>
                <th>Night window</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>{r.multiplier}x</td>
                  <td>{r.weekendMultiplier}x</td>
                  <td>{r.holidayMultiplier}x</td>
                  <td>{r.nightMultiplier}x</td>
                  <td>
                    {r.nightStartTime ? `${formatTime(r.nightStartTime)} – ${formatTime(r.nightEndTime)}` : 'Not configured'}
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
