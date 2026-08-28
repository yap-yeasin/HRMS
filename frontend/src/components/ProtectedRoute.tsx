import { Navigate } from 'react-router-dom';
import type { ReactElement } from 'react';
import { useAuth } from '../auth/AuthContext';

export default function ProtectedRoute({ children }: { children: ReactElement }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ color: 'var(--color-ink-muted)', fontSize: 13 }}>Loading…</span>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  return children;
}
