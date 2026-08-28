import { useEffect, useState, type ReactNode } from 'react';
import { apiClient, type ApiEnvelope, extractErrorMessage } from '../api/client';

export interface ColumnDef<T> {
  header: string;
  render: (row: T) => ReactNode;
}

interface Props<T> {
  title: string;
  description?: string;
  endpoint: string;
  columns: ColumnDef<T>[];
  emptyMessage?: string;
}

export default function MasterDataListPage<T extends { id: string }>({
  title,
  description,
  endpoint,
  columns,
  emptyMessage = 'No records yet.',
}: Props<T>) {
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pageSize = 20;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    apiClient
      .get<ApiEnvelope<T[]>>(endpoint, { params: { page, page_size: pageSize } })
      .then((res) => {
        if (cancelled) return;
        setRows(res.data.data);
        setTotal((res.data.meta?.total as number) ?? res.data.data.length);
      })
      .catch((err) => {
        if (!cancelled) setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [endpoint, page]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>{title}</h1>
        {description && <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0 }}>{description}</p>}
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading…</div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 24, fontSize: 13, color: 'var(--color-ink-muted)' }}>{emptyMessage}</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col.header}>{col.header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  {columns.map((col) => (
                    <td key={col.header}>{col.render(row)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div style={{ display: 'flex', gap: 8, marginTop: 16, alignItems: 'center' }}>
          <button className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>
            Page {page} of {totalPages}
          </span>
          <button className="btn btn-secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}
