import { useEffect, useRef, useState } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';

const REPORT_TYPES = [
  { value: 'employees', label: 'Employees' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'leave', label: 'Leave' },
  { value: 'overtime', label: 'Overtime' },
  { value: 'payroll', label: 'Payroll' },
] as const;

type ReportType = (typeof REPORT_TYPES)[number]['value'];

interface JobStatus {
  id: string;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  resultJson: { downloadUrl?: string; rowCount?: number; format?: string } | null;
  errorMessage: string | null;
}

export default function ReportsPage() {
  const [reportType, setReportType] = useState<ReportType>('employees');
  const [format, setFormat] = useState<'csv' | 'pdf'>('csv');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportJob, setExportJob] = useState<JobStatus | null>(null);
  const [exporting, setExporting] = useState(false);
  const pollRef = useRef<number | null>(null);

  function loadReport() {
    setLoading(true);
    setError(null);
    const params: Record<string, string> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;

    apiClient
      .get<ApiEnvelope<Record<string, unknown>[]>>(`/reports/${reportType}`, { params })
      .then((res) => setRows(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadReport();
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportType]);

  async function handleExport() {
    setExporting(true);
    setExportJob(null);
    try {
      const filters: Record<string, string> = {};
      if (startDate) filters.start_date = startDate;
      if (endDate) filters.end_date = endDate;

      const res = await apiClient.post('/reports/exports', { report_type: reportType, format, filters });
      const jobId = res.data.data.job_id;
      setExportJob({ id: jobId, status: 'QUEUED', resultJson: null, errorMessage: null });

      pollRef.current = window.setInterval(async () => {
        const statusRes = await apiClient.get<ApiEnvelope<JobStatus>>(`/reports/exports/${jobId}`);
        setExportJob(statusRes.data.data);
        if (['COMPLETED', 'FAILED'].includes(statusRes.data.data.status) && pollRef.current) {
          window.clearInterval(pollRef.current);
        }
      }, 1500);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div>
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Reports</h1>
      <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, marginBottom: 20 }}>
        Results respect your branch access automatically — the same filter applies whether you view here or export.
      </p>

      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--color-border)', marginBottom: 20 }}>
        {REPORT_TYPES.map((t) => (
          <button
            key={t.value}
            onClick={() => setReportType(t.value)}
            className="btn"
            style={{
              background: 'transparent',
              border: 'none',
              borderBottom: reportType === t.value ? '2px solid var(--color-accent)' : '2px solid transparent',
              borderRadius: 0,
              padding: '10px 14px',
              color: reportType === t.value ? 'var(--color-accent)' : 'var(--color-ink-muted)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', marginBottom: 20 }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Start date</label>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>End date</label>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <button className="btn btn-secondary" onClick={loadReport}>
          Apply
        </button>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Export format</label>
          <select value={format} onChange={(e) => setFormat(e.target.value as 'csv' | 'pdf')}>
            <option value="csv">CSV</option>
            <option value="pdf">PDF</option>
          </select>
        </div>
        <button className="btn btn-primary" disabled={exporting} onClick={handleExport}>
          {exporting ? 'Starting export…' : `Export ${format.toUpperCase()}`}
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {exportJob && (
        <div className="card" style={{ padding: 14, marginBottom: 20, fontSize: 13 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <strong>Export job {exportJob.id}</strong>
            <span style={{ color: 'var(--color-ink-muted)' }}>{exportJob.status}</span>
          </div>
          {exportJob.errorMessage && <div className="error-banner" style={{ marginTop: 8 }}>{exportJob.errorMessage}</div>}
          {exportJob.status === 'COMPLETED' && exportJob.resultJson?.downloadUrl && (
            <div style={{ marginTop: 6 }}>
              {exportJob.resultJson.rowCount} rows —{' '}
              <a href={`${import.meta.env.VITE_API_BASE_URL}${exportJob.resultJson.downloadUrl}`} target="_blank" rel="noreferrer">
                Download {(exportJob.resultJson.format ?? 'csv').toUpperCase()}
              </a>
            </div>
          )}
        </div>
      )}

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No data for this filter.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 100).map((row, i) => (
                  <tr key={i}>
                    {columns.map((c) => (
                      <td key={c}>{String(row[c] ?? '—')}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 100 && (
              <div style={{ padding: 14, fontSize: 12, color: 'var(--color-ink-muted)' }}>
                Showing first 100 of {rows.length} rows — use Export CSV for the full set.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
