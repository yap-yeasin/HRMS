import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient, extractErrorMessage } from '../api/client';
import { useOptions } from '../api/useOptions';

// NOTE: hardcoded to the seeded demo company for now — a company picker
// belongs here once multi-company selection is needed in the UI.
const DEMO_COMPANY_ID = '1';

export default function EmployeeFormPage() {
  const navigate = useNavigate();
  const { options: branches } = useOptions('/branches', { company_id: DEMO_COMPANY_ID });
  const { options: departments } = useOptions('/departments', { company_id: DEMO_COMPANY_ID });
  const { options: designations } = useOptions('/designations', { company_id: DEMO_COMPANY_ID });
  const { options: employeeTypes } = useOptions('/employee-types', { company_id: DEMO_COMPANY_ID });

  const [form, setForm] = useState({
    employee_no: '',
    first_name: '',
    last_name: '',
    personal_email: '',
    mobile: '',
    joining_date: '',
    current_branch_id: '',
    current_department_id: '',
    current_designation_id: '',
    current_employee_type_id: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function update<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload: Record<string, string> = { company_id: DEMO_COMPANY_ID };
      for (const [k, v] of Object.entries(form)) if (v) payload[k] = v;

      const res = await apiClient.post('/employees', payload);
      navigate(`/employees/${res.data.data.id}`, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ maxWidth: 640 }}>
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 20 }}>Add Employee</h1>

      {error && <div className="error-banner">{error}</div>}

      <form onSubmit={handleSubmit} className="card" style={{ padding: 28 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div className="field">
            <label>Employee No.</label>
            <input required value={form.employee_no} onChange={(e) => update('employee_no', e.target.value)} />
          </div>
          <div className="field">
            <label>Joining Date</label>
            <input required type="date" value={form.joining_date} onChange={(e) => update('joining_date', e.target.value)} />
          </div>
          <div className="field">
            <label>First Name</label>
            <input required value={form.first_name} onChange={(e) => update('first_name', e.target.value)} />
          </div>
          <div className="field">
            <label>Last Name</label>
            <input required value={form.last_name} onChange={(e) => update('last_name', e.target.value)} />
          </div>
          <div className="field">
            <label>Email</label>
            <input type="email" value={form.personal_email} onChange={(e) => update('personal_email', e.target.value)} />
          </div>
          <div className="field">
            <label>Mobile</label>
            <input value={form.mobile} onChange={(e) => update('mobile', e.target.value)} />
          </div>
          <div className="field">
            <label>Branch</label>
            <select value={form.current_branch_id} onChange={(e) => update('current_branch_id', e.target.value)}>
              <option value="">— Select —</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Department</label>
            <select value={form.current_department_id} onChange={(e) => update('current_department_id', e.target.value)}>
              <option value="">— Select —</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Designation</label>
            <select value={form.current_designation_id} onChange={(e) => update('current_designation_id', e.target.value)}>
              <option value="">— Select —</option>
              {designations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Employee Type</label>
            <select value={form.current_employee_type_id} onChange={(e) => update('current_employee_type_id', e.target.value)}>
              <option value="">— Select —</option>
              {employeeTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save Employee'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/employees')}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
