import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import NotificationBell from './NotificationBell';
import UserAvatar from './UserAvatar';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/employees', label: 'Employees' },
  { to: '/attendance', label: 'Attendance' },
  { to: '/leave-applications', label: 'Leave' },
  { to: '/overtime', label: 'Overtime' },
  { to: '/overtime-policies', label: 'OT Policies' },
  { to: '/weekly-off-policies', label: 'Weekly Off' },
  { to: '/payroll-runs', label: 'Payroll' },
  { to: '/payroll-setup', label: 'Payroll Setup' },
  { to: '/reports', label: 'Reports' },
  { to: '/shifts', label: 'Shifts' },
  { to: '/devices', label: 'Devices' },
  { to: '/companies', label: 'Companies' },
  { to: '/branches', label: 'Branches' },
  { to: '/departments', label: 'Departments' },
  { to: '/designations', label: 'Designations' },
  { to: '/employee-types', label: 'Employee Types' },
  { to: '/users', label: 'Users' },
  { to: '/roles', label: 'Roles' },
];

export default function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div style={{ display: 'flex', minHeight: '100%' }}>
      <aside
        style={{
          width: 232,
          borderRight: '1px solid var(--color-border)',
          background: 'var(--color-surface)',
          padding: '20px 16px',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: 'var(--color-ink-muted)',
            textTransform: 'uppercase',
            padding: '0 10px',
            marginBottom: 20,
          }}
        >
          HRMS
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              style={({ isActive }) => ({
                padding: '9px 10px',
                borderRadius: 6,
                fontSize: 13,
                fontWeight: 500,
                textDecoration: 'none',
                color: isActive ? 'var(--color-accent)' : 'var(--color-ink)',
                background: isActive ? '#eef2f8' : 'transparent',
              })}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 14, marginTop: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>{user?.username}</div>
          <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', marginBottom: 10 }}>
            {user?.roles.join(', ') || 'No role assigned'}
          </div>
          <button className="btn btn-secondary" style={{ width: '100%' }} onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </aside>

      <main style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
        <header
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 14,
            padding: '12px 32px',
            borderBottom: '1px solid var(--color-border)',
            background: 'var(--color-surface)',
          }}
        >
          <NotificationBell />
          <UserAvatar />
        </header>
        <div style={{ padding: 32, flex: 1 }}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
