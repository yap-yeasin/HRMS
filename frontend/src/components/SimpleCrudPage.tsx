import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';

export interface SimpleField {
  name: string;
  label: string;
  kind: 'text' | 'number' | 'select-endpoint';
  required?: boolean;
  placeholder?: string;
  endpoint?: string;
  endpointParams?: Record<string, string>;
  optionLabel?: 'name' | 'code';
}

export interface SimpleColumn<T> {
  header: string;
  render: (row: T) => ReactNode;
}

interface Props<T> {
  title: string;
  description?: string;
  endpoint: string;
  listParams?: Record<string, string>;
  fields: SimpleField[];
  columns: SimpleColumn<T>[];
  fixedPayload?: Record<string, string>;
}

function useSelectOptions(endpoint?: string, params?: Record<string, string>) {
  const [options, setOptions] = useState<{ id: string; name: string; code: string }[]>([]);
  useEffect(() => {
    if (!endpoint) return;
    apiClient
      .get<ApiEnvelope<{ id: string; name: string; code: string }[]>>(endpoint, { params: { page_size: 100, ...params } })
      .then((res) => setOptions(res.data.data))
      .catch(() => setOptions([]));
  }, [endpoint, JSON.stringify(params)]);
  return options;
}

function FieldInput({ field, value, onChange }: { field: SimpleField; value: string; onChange: (v: string) => void }) {
  const options = useSelectOptions(field.kind === 'select-endpoint' ? field.endpoint : undefined, field.endpointParams);

  if (field.kind === 'select-endpoint') {
    return (
      <select required={field.required} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">— Select —</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {field.optionLabel === 'code' ? o.code : o.name}
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      required={field.required}
      type={field.kind === 'number' ? 'number' : 'text'}
      placeholder={field.placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export default function SimpleCrudPage<T extends { id: string }>({
  title,
  description,
  endpoint,
  listParams,
  fields,
  columns,
  fixedPayload,
}: Props<T>) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});

  function reload() {
    setLoading(true);
    apiClient
      .get<ApiEnvelope<T[]>>(endpoint, { params: { page_size: 100, ...listParams } })
      .then((res) => setRows(res.data.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(reload, [endpoint]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload: Record<string, string> = { ...fixedPayload };
      for (const f of fields) {
        if (form[f.name]) payload[f.name] = form[f.name];
      }
      await apiClient.post(endpoint, payload);
      setForm({});
      reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>{title}</h1>
      {description && <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, marginBottom: 20 }}>{description}</p>}

      <form
        onSubmit={handleSubmit}
        className="card"
        style={{ padding: 20, marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}
      >
        {fields.map((f) => (
          <div className="field" key={f.name} style={{ marginBottom: 0, minWidth: 160 }}>
            <label>{f.label}</label>
            <FieldInput field={f} value={form[f.name] ?? ''} onChange={(v) => setForm((prev) => ({ ...prev, [f.name]: v }))} />
          </div>
        ))}
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : `+ Add`}
        </button>
      </form>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>No records yet — add one above.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.header}>{c.header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  {columns.map((c) => (
                    <td key={c.header}>{c.render(row)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
