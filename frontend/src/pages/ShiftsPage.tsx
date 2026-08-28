import { useEffect, useState, type FormEvent } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';
import { useOptions } from '../api/useOptions';

interface Shift {
  id: string;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  crossDay: boolean;
  status: string;
}

const DEMO_COMPANY_ID = '1';

function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toISOString().slice(11, 16);
}

export default function ShiftsPage() {
  const { options: branches } = useOptions('/branches', { company_id: DEMO_COMPANY_ID });
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    branch_id: '',
    code: '',
    name: '',
    start_time: '09:00',
    end_time: '17:00',
    break_minutes: '60',
    grace_minutes: '10',
    ot_threshold_minutes: '480',
    cross_day: false,
  });

  function update<K extends keyof typeof form>(key: K, value: typeof form[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function reload() {
    setLoading(true);
    apiClient
      .get<ApiEnvelope<Shift[]>>('/shifts', { params: { company_id: DEMO_COMPANY_ID } })
      .then((res) => setShifts(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }
  useEffect(reload, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post('/shifts', {
        company_id: DEMO_COMPANY_ID,
        branch_id: form.branch_id || undefined,
        code: form.code,
        name: form.name,
        start_time: form.start_time,
        end_time: form.end_time,
        break_minutes: Number(form.break_minutes),
        grace_minutes: Number(form.grace_minutes),
        ot_threshold_minutes: Number(form.ot_threshold_minutes),
        cross_day: form.cross_day,
      });
      setForm({ branch_id: '', code: '', name: '', start_time: '09:00', end_time: '17:00', break_minutes: '60', grace_minutes: '10', ot_threshold_minutes: '480', cross_day: false });
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Shifts</h1>
      <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, marginBottom: 20 }}>
        Grace time, break, and OT threshold configured here drive the attendance calculation engine directly.
      </p>

      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, marginBottom: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
          <div className="field">
            <label>Branch (optional)</label>
            <select value={form.branch_id} onChange={(e) => update('branch_id', e.target.value)}>
              <option value="">— All branches —</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Code</label>
            <input required value={form.code} onChange={(e) => update('code', e.target.value)} placeholder="e.g. GEN" />
          </div>
          <div className="field">
            <label>Name</label>
            <input required value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="e.g. General Shift" />
          </div>
          <div className="field">
            <label>Crosses midnight?</label>
            <select value={form.cross_day ? 'yes' : 'no'} onChange={(e) => update('cross_day', e.target.value === 'yes')}>
              <option value="no">No</option>
              <option value="yes">Yes (e.g. night shift)</option>
            </select>
          </div>
          <div className="field">
            <label>Start time</label>
            <input required type="time" value={form.start_time} onChange={(e) => update('start_time', e.target.value)} />
          </div>
          <div className="field">
            <label>End time</label>
            <input required type="time" value={form.end_time} onChange={(e) => update('end_time', e.target.value)} />
          </div>
          <div className="field">
            <label>Break (minutes)</label>
            <input type="number" value={form.break_minutes} onChange={(e) => update('break_minutes', e.target.value)} />
          </div>
          <div className="field">
            <label>Grace (minutes)</label>
            <input type="number" value={form.grace_minutes} onChange={(e) => update('grace_minutes', e.target.value)} />
          </div>
          <div className="field">
            <label>OT threshold (minutes)</label>
            <input type="number" value={form.ot_threshold_minutes} onChange={(e) => update('ot_threshold_minutes', e.target.value)} />
          </div>
        </div>
        {error && <div className="error-banner">{error}</div>}
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : '+ Add Shift'}
        </button>
      </form>

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : shifts.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No shifts configured yet.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Start</th>
                <th>End</th>
                <th>Grace (min)</th>
                <th>Crosses midnight</th>
              </tr>
            </thead>
            <tbody>
              {shifts.map((s) => (
                <tr key={s.id}>
                  <td>{s.code}</td>
                  <td>{s.name}</td>
                  <td>{formatTime(s.startTime)}</td>
                  <td>{formatTime(s.endTime)}</td>
                  <td>{s.graceMinutes}</td>
                  <td>{s.crossDay ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
