import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';
import { useOptions } from '../api/useOptions';
import StatusBadge from '../components/StatusBadge';
import { formatDate } from '../utils/dateFormat';
interface Employee {
  id: string;
  employeeNo: string;
  fullName: string;
  personalEmail: string | null;
  mobile: string | null;
  joiningDate: string;
  employmentStatus: string;
  currentBranchId: string | null;
}

interface DocumentRow {
  id: string;
  documentType: string;
  documentName: string;
  uploadedAt: string;
  verificationStatus: string;
  downloadUrl: string;
}

interface BankAccount {
  id: string;
  bankName: string | null;
  accountNumber: string | null;
  isPrimary: boolean;
}

type Tab = 'overview' | 'documents' | 'banking' | 'leave' | 'payroll' | 'history';

export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function reload() {
    setLoading(true);
    apiClient
      .get<ApiEnvelope<Employee>>(`/employees/${id}`)
      .then((res) => setEmployee(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(reload, [id]);

  if (loading) return <div style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>;
  if (error) return <div className="error-banner">{error}</div>;
  if (!employee) return null;

  const TABS: { key: Tab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'documents', label: 'Documents' },
    { key: 'banking', label: 'Banking' },
    { key: 'leave', label: 'Leave' },
    { key: 'payroll', label: 'Payroll' },
    { key: 'history', label: 'History' },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>{employee.fullName}</h1>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13, color: 'var(--color-ink-muted)' }}>
            <span>#{employee.employeeNo}</span>
            <StatusBadge status={employee.employmentStatus} />
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--color-border)', marginBottom: 20 }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className="btn"
            style={{
              background: 'transparent',
              border: 'none',
              borderBottom: tab === t.key ? '2px solid var(--color-accent)' : '2px solid transparent',
              borderRadius: 0,
              padding: '10px 14px',
              color: tab === t.key ? 'var(--color-accent)' : 'var(--color-ink-muted)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && <OverviewTab employee={employee} onChanged={reload} />}
      {tab === 'documents' && <DocumentsTab employeeId={employee.id} />}
      {tab === 'banking' && <BankingTab employeeId={employee.id} />}
      {tab === 'leave' && <LeaveTab employeeId={employee.id} branchId={employee.currentBranchId} />}
      {tab === 'payroll' && <PayrollTab employeeId={employee.id} />}
      {tab === 'history' && <HistoryTab employeeId={employee.id} />}
    </div>
  );
}

// ---------------------------------------------------------------------------

function OverviewTab({ employee, onChanged }: { employee: Employee; onChanged: () => void }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 20 }}>
      <div className="card" style={{ padding: 24 }}>
        <h3 style={{ marginTop: 0, fontSize: 14 }}>Profile</h3>
        <dl style={{ display: 'grid', gridTemplateColumns: '160px 1fr', rowGap: 10, fontSize: 13, margin: 0 }}>
          <dt style={{ color: 'var(--color-ink-muted)' }}>Email</dt>
          <dd style={{ margin: 0 }}>{employee.personalEmail ?? '—'}</dd>
          <dt style={{ color: 'var(--color-ink-muted)' }}>Mobile</dt>
          <dd style={{ margin: 0 }}>{employee.mobile ?? '—'}</dd>
          <dt style={{ color: 'var(--color-ink-muted)' }}>Joining Date</dt>
          <dd style={{ margin: 0 }}>{formatDate(employee.joiningDate)}</dd>
        </dl>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <TransferCard employeeId={employee.id} onChanged={onChanged} />
        <StatusChangeCard employeeId={employee.id} currentStatus={employee.employmentStatus} onChanged={onChanged} />
      </div>
    </div>
  );
}

function TransferCard({ employeeId, onChanged }: { employeeId: string; onChanged: () => void }) {
  const { options: branches } = useOptions('/branches');
  const [toBranchId, setToBranchId] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post(`/employees/${employeeId}/transfer`, {
        to_branch_id: toBranchId,
        effective_from: effectiveFrom,
      });
      setToBranchId('');
      setEffectiveFrom('');
      onChanged();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card" style={{ padding: 20 }}>
      <h3 style={{ marginTop: 0, fontSize: 14 }}>Transfer Branch</h3>
      {error && <div className="error-banner">{error}</div>}
      <div className="field">
        <label>New branch</label>
        <select required value={toBranchId} onChange={(e) => setToBranchId(e.target.value)}>
          <option value="">— Select —</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label>Effective from</label>
        <input required type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%' }}>
        {submitting ? 'Transferring…' : 'Transfer'}
      </button>
    </form>
  );
}

const STATUS_OPTIONS = ['ACTIVE', 'ON_PROBATION', 'SUSPENDED', 'ON_LEAVE', 'RESIGNED', 'TERMINATED', 'RETIRED'];

function StatusChangeCard({
  employeeId,
  currentStatus,
  onChanged,
}: {
  employeeId: string;
  currentStatus: string;
  onChanged: () => void;
}) {
  const [status, setStatus] = useState(currentStatus);
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post(`/employees/${employeeId}/status`, { status, effective_from: effectiveFrom });
      onChanged();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card" style={{ padding: 20 }}>
      <h3 style={{ marginTop: 0, fontSize: 14 }}>Change Status</h3>
      {error && <div className="error-banner">{error}</div>}
      <div className="field">
        <label>Status</label>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label>Effective from</label>
        <input required type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%' }}>
        {submitting ? 'Updating…' : 'Update Status'}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------

function DocumentsTab({ employeeId }: { employeeId: string }) {
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [documentType, setDocumentType] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [uploading, setUploading] = useState(false);

  function reload() {
    setLoading(true);
    apiClient
      .get<ApiEnvelope<DocumentRow[]>>(`/employees/${employeeId}/documents`)
      .then((res) => setDocs(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(reload, [employeeId]);

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('document_type', documentType);
      formData.append('document_name', documentName || file.name);
      await apiClient.post(`/employees/${employeeId}/documents`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setFile(null);
      setDocumentType('');
      setDocumentName('');
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <form onSubmit={handleUpload} className="card" style={{ padding: 20, marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-end' }}>
        <div className="field" style={{ marginBottom: 0, flex: 1 }}>
          <label>Document type</label>
          <input required placeholder="e.g. National ID" value={documentType} onChange={(e) => setDocumentType(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 0, flex: 1 }}>
          <label>Display name</label>
          <input placeholder="Optional — defaults to filename" value={documentName} onChange={(e) => setDocumentName(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>File</label>
          <input required type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={uploading}>
          {uploading ? 'Uploading…' : 'Upload'}
        </button>
      </form>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : docs.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No documents uploaded yet.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Name</th>
                <th>Uploaded</th>
                <th>Verification</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <td>{d.documentType}</td>
                  <td>{d.documentName}</td>
                  <td>{formatDate(d.uploadedAt)}</td>
                  <td>{d.verificationStatus}</td>
                  <td>
                    <a href={`${import.meta.env.VITE_API_BASE_URL}${d.downloadUrl}`} target="_blank" rel="noreferrer">
                      Download
                    </a>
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

// ---------------------------------------------------------------------------

function BankingTab({ employeeId }: { employeeId: string }) {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function reload() {
    setLoading(true);
    apiClient
      .get<ApiEnvelope<BankAccount[]>>(`/employees/${employeeId}/bank-accounts`)
      .then((res) => setAccounts(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(reload, [employeeId]);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post(`/employees/${employeeId}/bank-accounts`, {
        bank_name: bankName,
        account_number: accountNumber,
        is_primary: accounts.length === 0,
      });
      setBankName('');
      setAccountNumber('');
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <form onSubmit={handleAdd} className="card" style={{ padding: 20, marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-end' }}>
        <div className="field" style={{ marginBottom: 0, flex: 1 }}>
          <label>Bank name</label>
          <input required value={bankName} onChange={(e) => setBankName(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 0, flex: 1 }}>
          <label>Account number</label>
          <input required value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Adding…' : 'Add Account'}
        </button>
      </form>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : accounts.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No bank accounts on file.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Bank</th>
                <th>Account No.</th>
                <th>Primary</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.id}>
                  <td>{a.bankName ?? '—'}</td>
                  <td>{a.accountNumber ?? '—'}</td>
                  <td>{a.isPrimary ? 'Yes' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

interface HistoryRow {
  id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  reason: string | null;
}

function HistoryTab({ employeeId }: { employeeId: string }) {
  const [branchHistory, setBranchHistory] = useState<(HistoryRow & { fromBranchId: string | null; toBranchId: string })[]>([]);
  const [statusHistory, setStatusHistory] = useState<(HistoryRow & { status: string })[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get<ApiEnvelope<{ branchHistory: any[]; statusHistory: any[] }>>(`/employees/${employeeId}/history`)
      .then((res) => {
        setBranchHistory(res.data.data.branchHistory);
        setStatusHistory(res.data.data.statusHistory);
      })
      .finally(() => setLoading(false));
  }, [employeeId]);

  if (loading) return <div style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
      <div className="card">
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', fontWeight: 600, fontSize: 13 }}>
          Branch history
        </div>
        {branchHistory.length === 0 ? (
          <div style={{ padding: 20, fontSize: 13, color: 'var(--color-ink-muted)' }}>No transfers recorded.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Effective from</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {branchHistory.map((h) => (
                <tr key={h.id}>
                  <td>{formatDate(h.effectiveFrom)}</td>
                  <td>{h.reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', fontWeight: 600, fontSize: 13 }}>
          Status history
        </div>
        {statusHistory.length === 0 ? (
          <div style={{ padding: 20, fontSize: 13, color: 'var(--color-ink-muted)' }}>No status changes recorded.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Effective from</th>
              </tr>
            </thead>
            <tbody>
              {statusHistory.map((h) => (
                <tr key={h.id}>
                  <td>
                    <StatusBadge status={h.status} />
                  </td>
                  <td>{formatDate(h.effectiveFrom)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

interface LeaveBalanceRow {
  id: string;
  leaveYear: number;
  openingBalance: string;
  used: string;
  pending: string;
  closingBalance: string;
  leaveType: { name: string; code: string };
}

interface LeaveApplicationRow {
  id: string;
  startDate: string;
  endDate: string;
  totalDays: string;
  status: string;
  leaveType: { name: string };
}

function LeaveTab({ employeeId, branchId }: { employeeId: string; branchId: string | null }) {
  const { options: leaveTypes } = useOptions('/leave-types');
  const [balances, setBalances] = useState<LeaveBalanceRow[]>([]);
  const [applications, setApplications] = useState<LeaveApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function reload() {
    setLoading(true);
    Promise.all([
      apiClient.get<ApiEnvelope<LeaveBalanceRow[]>>(`/employees/${employeeId}/leave-balances`),
      apiClient.get<ApiEnvelope<LeaveApplicationRow[]>>('/leave-applications', { params: { employee_id: employeeId, page_size: 20 } }),
    ])
      .then(([balRes, appRes]) => {
        setBalances(balRes.data.data);
        setApplications(appRes.data.data);
      })
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(reload, [employeeId]);

  async function handleApply(e: FormEvent) {
    e.preventDefault();
    if (!branchId) {
      setError('Employee has no branch assigned — cannot submit leave without one.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post(`/employees/${employeeId}/leave-applications`, {
        leave_type_id: leaveTypeId,
        branch_id: branchId,
        start_date: startDate,
        end_date: endDate,
        reason,
      });
      setLeaveTypeId('');
      setStartDate('');
      setEndDate('');
      setReason('');
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 20 }}>
      <div>
        <div className="card" style={{ marginBottom: 20 }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', fontWeight: 600, fontSize: 13 }}>
            Balances
          </div>
          {loading ? (
            <div style={{ padding: 20, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
          ) : balances.length === 0 ? (
            <div style={{ padding: 20, fontSize: 13, color: 'var(--color-ink-muted)' }}>No leave balances recorded yet.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Year</th>
                  <th>Used</th>
                  <th>Pending</th>
                  <th>Closing</th>
                </tr>
              </thead>
              <tbody>
                {balances.map((b) => (
                  <tr key={b.id}>
                    <td>{b.leaveType.name}</td>
                    <td>{b.leaveYear}</td>
                    <td>{b.used}</td>
                    <td>{b.pending}</td>
                    <td>{b.closingBalance}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', fontWeight: 600, fontSize: 13 }}>
            Applications
          </div>
          {applications.length === 0 ? (
            <div style={{ padding: 20, fontSize: 13, color: 'var(--color-ink-muted)' }}>No leave applications yet.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Dates</th>
                  <th>Days</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((a) => (
                  <tr key={a.id}>
                    <td>{a.leaveType.name}</td>
                    <td>
                      {formatDate(a.startDate)} – {formatDate(a.endDate)}
                    </td>
                    <td>{a.totalDays}</td>
                    <td>
                      <StatusBadge status={a.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <form onSubmit={handleApply} className="card" style={{ padding: 20, alignSelf: 'flex-start' }}>
        <h3 style={{ marginTop: 0, fontSize: 14 }}>Apply for Leave</h3>
        {error && <div className="error-banner">{error}</div>}
        <div className="field">
          <label>Leave type</label>
          <select required value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)}>
            <option value="">— Select —</option>
            {leaveTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Start date</label>
          <input required type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <div className="field">
          <label>End date</label>
          <input required type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <div className="field">
          <label>Reason</label>
          <input value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%' }}>
          {submitting ? 'Submitting…' : 'Submit Application'}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------

interface SalaryStructureRow {
  id: string;
  effectiveFrom: string;
  grossSalary: string;
  status: string;
}

function PayrollTab({ employeeId }: { employeeId: string }) {
  const [structures, setStructures] = useState<SalaryStructureRow[]>([]);
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [grossSalary, setGrossSalary] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function reload() {
    apiClient
      .get<ApiEnvelope<SalaryStructureRow[]>>(`/employees/${employeeId}/salary-structures`)
      .then((res) => setStructures(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)));
  }
  useEffect(reload, [employeeId]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post(`/employees/${employeeId}/salary-structures`, {
        effective_from: effectiveFrom,
        gross_salary: Number(grossSalary),
        details: [],
      });
      setEffectiveFrom('');
      setGrossSalary('');
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 20 }}>
      <div className="card">
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', fontWeight: 600, fontSize: 13 }}>
          Salary structure history
        </div>
        {structures.length === 0 ? (
          <div style={{ padding: 20, fontSize: 13, color: 'var(--color-ink-muted)' }}>No salary structure set yet.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Effective from</th>
                <th>Gross salary</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {structures.map((s) => (
                <tr key={s.id}>
                  <td>{formatDate(s.effectiveFrom)}</td>
                  <td>{s.grossSalary}</td>
                  <td>
                    <StatusBadge status={s.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, alignSelf: 'flex-start' }}>
        <h3 style={{ marginTop: 0, fontSize: 14 }}>Set Salary Structure</h3>
        <p style={{ fontSize: 12, color: 'var(--color-ink-muted)', marginTop: -8, marginBottom: 14 }}>
          Closes out the previous open-ended structure automatically, same effective-dating pattern used everywhere
          else in this system.
        </p>
        {error && <div className="error-banner">{error}</div>}
        <div className="field">
          <label>Effective from</label>
          <input required type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
        </div>
        <div className="field">
          <label>Gross salary</label>
          <input required type="number" step="0.01" value={grossSalary} onChange={(e) => setGrossSalary(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%' }}>
          {submitting ? 'Saving…' : 'Save Structure'}
        </button>
      </form>
    </div>
  );
}
