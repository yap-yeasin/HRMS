import SimpleCrudPage from '../components/SimpleCrudPage';
import StatusBadge from '../components/StatusBadge';
import { formatDateTime } from '../utils/dateFormat';

interface DeviceRow {
  id: string;
  code: string;
  name: string;
  physicalLocation: string | null;
  lastHeartbeatAt: string | null;
  status: string;
}

export default function DevicesPage() {
  return (
    <SimpleCrudPage<DeviceRow>
      title="Devices"
      description="Biometric attendance devices. Each pushes punches to /integrations/devices/:code/attendance, authenticated by its own device secret."
      endpoint="/devices"
      fields={[
        { name: 'branch_id', label: 'Branch', kind: 'select-endpoint', required: true, endpoint: '/branches' },
        { name: 'code', label: 'Code', kind: 'text', required: true, placeholder: 'e.g. HQ-DEVICE-1' },
        { name: 'name', label: 'Name', kind: 'text', required: true },
        { name: 'physical_location', label: 'Location', kind: 'text', placeholder: 'e.g. Main entrance' },
        { name: 'device_secret', label: 'Device secret', kind: 'text', placeholder: 'min 8 characters — hashed, never shown again' },
      ]}
      columns={[
        { header: 'Code', render: (d) => d.code },
        { header: 'Name', render: (d) => d.name },
        { header: 'Location', render: (d) => d.physicalLocation ?? '—' },
        { header: 'Last heartbeat', render: (d) => (d.lastHeartbeatAt ? formatDateTime(d.lastHeartbeatAt) : 'Never') },
        { header: 'Status', render: (d) => <StatusBadge status={d.status} /> },
      ]}
    />
  );
}
