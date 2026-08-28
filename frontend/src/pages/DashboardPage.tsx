import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { apiClient, type ApiEnvelope } from '../api/client';
import { formatDate } from '../utils/dateFormat';

interface HrDashboard {
  totalEmployees: number;
  activeEmployees: number;
  onLeaveToday: number;
  pendingLeaveApprovals: number;
  documentsExpiringIn30Days: number;
}

interface AttendanceDashboard {
  date: string;
  present: number;
  absent: number;
  late: number;
  halfDay: number;
  onLeave: number;
  openExceptions: number;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [hr, setHr] = useState<HrDashboard | null>(null);
  const [attendance, setAttendance] = useState<AttendanceDashboard | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiClient.get<ApiEnvelope<HrDashboard>>('/dashboard/hr'),
      apiClient.get<ApiEnvelope<AttendanceDashboard>>('/dashboard/attendance'),
    ])
      .then(([hrRes, attRes]) => {
        if (cancelled) return;
        setHr(hrRes.data.data);
        setAttendance(attRes.data.data);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const hrCards = [
    { label: 'Active Employees', value: hr?.activeEmployees },
    { label: 'On Leave Today', value: hr?.onLeaveToday },
    { label: 'Pending Leave Approvals', value: hr?.pendingLeaveApprovals },
    { label: 'Docs Expiring (30d)', value: hr?.documentsExpiringIn30Days },
  ];

  const attendanceCards = [
    { label: 'Present Today', value: attendance?.present },
    { label: 'Absent Today', value: attendance?.absent },
    { label: 'Late Today', value: attendance?.late },
    { label: 'Open Exceptions', value: attendance?.openExceptions },
  ];

  return (
    <div>
      <h1 style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>Welcome back, {user?.username}</h1>
      <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, marginBottom: 24 }}>
        Live counts, scoped to the branches you have access to.
      </p>

      {error && <div className="error-banner">Couldn't load dashboard data.</div>}

      <div style={{ marginBottom: 12, fontSize: 12, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
        HR
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 16, marginBottom: 28 }}>
        {hrCards.map((card) => (
          <div key={card.label} className="card" style={{ padding: 20 }}>
            <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{card.label}</div>
            <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>{card.value === undefined ? '—' : card.value}</div>
          </div>
        ))}
      </div>

      <div style={{ marginBottom: 12, fontSize: 12, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
        Attendance {attendance ? `— ${formatDate(attendance.date)}` : ''}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 16 }}>
        {attendanceCards.map((card) => (
          <div key={card.label} className="card" style={{ padding: 20 }}>
            <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{card.label}</div>
            <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>{card.value === undefined ? '—' : card.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
