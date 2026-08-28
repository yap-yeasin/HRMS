import { useEffect, useRef, useState } from 'react';
import { apiClient, type ApiEnvelope } from '../api/client';
import { formatDateTime } from '../utils/dateFormat';

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  function load() {
    apiClient.get<ApiEnvelope<NotificationRow[]>>('/notifications', { params: { page_size: 10 } }).then((res) => {
      setItems(res.data.data);
      setUnreadCount((res.data.meta?.unread_count as number) ?? 0);
    });
  }

  useEffect(() => {
    load();
    const interval = window.setInterval(load, 30000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function markRead(id: string) {
    await apiClient.post(`/notifications/${id}/read`, {});
    load();
  }

  async function markAllRead() {
    await apiClient.post('/notifications/read-all', {});
    load();
  }

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="btn btn-secondary"
        style={{ padding: '8px 12px', position: 'relative' }}
        aria-label="Notifications"
      >
        🔔
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -4,
              right: -4,
              background: 'var(--color-danger)',
              color: '#fff',
              borderRadius: 999,
              fontSize: 10,
              fontWeight: 700,
              padding: '1px 5px',
              minWidth: 16,
              textAlign: 'center',
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="card"
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 8px)',
            width: 340,
            maxHeight: 420,
            overflowY: 'auto',
            zIndex: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid var(--color-border)' }}>
            <strong style={{ fontSize: 13 }}>Notifications</strong>
            {unreadCount > 0 && (
              <button onClick={markAllRead} style={{ background: 'none', border: 'none', color: 'var(--color-accent)', fontSize: 12, cursor: 'pointer', padding: 0 }}>
                Mark all read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <div style={{ padding: 20, fontSize: 13, color: 'var(--color-ink-muted)' }}>No notifications yet.</div>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                onClick={() => !n.readAt && markRead(n.id)}
                style={{
                  padding: '10px 16px',
                  borderBottom: '1px solid var(--color-border)',
                  background: n.readAt ? 'transparent' : '#eef2f8',
                  cursor: n.readAt ? 'default' : 'pointer',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>{n.title}</div>
                <div style={{ fontSize: 12, color: 'var(--color-ink-muted)' }}>{n.message}</div>
                <div style={{ fontSize: 11, color: 'var(--color-ink-muted)', marginTop: 4 }}>{formatDateTime(n.createdAt)}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
