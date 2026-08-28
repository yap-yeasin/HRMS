import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

function initialsFor(username: string): string {
  const clean = username.replace(/[^a-zA-Z0-9]/g, ' ').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase() || '?';
}

export default function UserAvatar() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <Link
      to="/profile"
      title={`${user.username} — view profile`}
      style={{
        width: 34,
        height: 34,
        borderRadius: '50%',
        background: 'var(--color-accent)',
        color: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 12,
        fontWeight: 700,
        textDecoration: 'none',
        flexShrink: 0,
      }}
    >
      {initialsFor(user.username)}
    </Link>
  );
}
