import { useEffect, useState, type FormEvent } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';
import { formatDate } from '../utils/dateFormat';
import { useOptions } from '../api/useOptions';

const DEMO_COMPANY_ID = '1';

interface PayrollGroupRow {
  id: string;
  code: string;
  name: string;
  frequency: string;
}
interface PayrollPeriodRow {
  id: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  payrollGroupId: string;
}
interface SalaryComponentRow {
  id: string;
  code: string;
  name: string;
  componentType: string;
  calculationType: string;
}

export default function PayrollSetupPage() {
  const [tab, setTab] = useState<'groups' | 'periods' | 'components'>('groups');

  return (
    <div>
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Payroll Setup</h1>
      <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, marginBottom: 20 }}>
        Groups define pay frequency, periods are the actual date ranges runs are calculated against, and components
        are the line items that make up a salary structure.
      </p>

      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--color-border)', marginBottom: 20 }}>
        {(['groups', 'periods', 'components'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className="btn"
            style={{
              background: 'transparent',
              border: 'none',
              borderBottom: tab === t ? '2px solid var(--color-accent)' : '2px solid transparent',
              borderRadius: 0,
              padding: '10px 14px',
              color: tab === t ? 'var(--color-accent)' : 'var(--color-ink-muted)',
              textTransform: 'capitalize',
            }}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'groups' && <GroupsTab />}
      {tab === 'periods' && <PeriodsTab />}
      {tab === 'components' && <ComponentsTab />}
    </div>
  );
}

function GroupsTab() {
  const [rows, setRows] = useState<PayrollGroupRow[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState('MONTHLY');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function reload() {
    apiClient.get<ApiEnvelope<PayrollGroupRow[]>>('/payroll/groups', { params: { company_id: DEMO_COMPANY_ID } }).then((res) => setRows(res.data.data));
  }
  useEffect(reload, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post('/payroll/groups', { company_id: DEMO_COMPANY_ID, code, name, frequency });
      setCode('');
      setName('');
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-end' }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Code</label>
          <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. MONTHLY-HQ" />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Name</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Frequency</label>
          <select value={frequency} onChange={(e) => setFrequency(e.target.value)}>
            <option value="MONTHLY">Monthly</option>
            <option value="WEEKLY">Weekly</option>
            <option value="BIWEEKLY">Biweekly</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : 'Add Group'}
        </button>
      </form>
      {error && <div className="error-banner">{error}</div>}
      <div className="card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Frequency</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.code}</td>
                <td>{r.name}</td>
                <td>{r.frequency}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PeriodsTab() {
  const { options: groups } = useOptions('/payroll/groups', { company_id: DEMO_COMPANY_ID });
  const [rows, setRows] = useState<PayrollPeriodRow[]>([]);
  const [payrollGroupId, setPayrollGroupId] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function reload() {
    apiClient.get<ApiEnvelope<PayrollPeriodRow[]>>('/payroll/periods').then((res) => setRows(res.data.data));
  }
  useEffect(reload, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post('/payroll/periods', { payroll_group_id: payrollGroupId, period_start: periodStart, period_end: periodEnd });
      setPeriodStart('');
      setPeriodEnd('');
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-end' }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Payroll group</label>
          <select required value={payrollGroupId} onChange={(e) => setPayrollGroupId(e.target.value)}>
            <option value="">— Select —</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Period start</label>
          <input required type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Period end</label>
          <input required type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : 'Add Period'}
        </button>
      </form>
      {error && <div className="error-banner">{error}</div>}
      <div className="card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Start</th>
              <th>End</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{formatDate(r.periodStart)}</td>
                <td>{formatDate(r.periodEnd)}</td>
                <td>{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ComponentsTab() {
  const [rows, setRows] = useState<SalaryComponentRow[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [componentType, setComponentType] = useState('EARNING');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function reload() {
    apiClient.get<ApiEnvelope<SalaryComponentRow[]>>('/salary-components', { params: { company_id: DEMO_COMPANY_ID } }).then((res) => setRows(res.data.data));
  }
  useEffect(reload, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post('/salary-components', { company_id: DEMO_COMPANY_ID, code, name, component_type: componentType });
      setCode('');
      setName('');
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-end' }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Code</label>
          <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. BASIC" />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Name</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Type</label>
          <select value={componentType} onChange={(e) => setComponentType(e.target.value)}>
            <option value="EARNING">Earning</option>
            <option value="DEDUCTION">Deduction</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : 'Add Component'}
        </button>
      </form>
      {error && <div className="error-banner">{error}</div>}
      <div className="card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Type</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.code}</td>
                <td>{r.name}</td>
                <td>{r.componentType}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
