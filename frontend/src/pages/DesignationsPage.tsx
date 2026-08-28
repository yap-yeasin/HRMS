import SimpleCrudPage from '../components/SimpleCrudPage';
import StatusBadge from '../components/StatusBadge';

interface Designation {
  id: string;
  code: string;
  name: string;
  levelNo: number | null;
  status: string;
}

export default function DesignationsPage() {
  return (
    <SimpleCrudPage<Designation>
      title="Designations"
      endpoint="/designations"
      fields={[
        { name: 'company_id', label: 'Company', kind: 'select-endpoint', required: true, endpoint: '/companies' },
        { name: 'branch_id', label: 'Branch (optional)', kind: 'select-endpoint', endpoint: '/branches' },
        { name: 'code', label: 'Code', kind: 'text', required: true, placeholder: 'e.g. MGR' },
        { name: 'name', label: 'Name', kind: 'text', required: true },
        { name: 'level_no', label: 'Level', kind: 'number' },
      ]}
      columns={[
        { header: 'Code', render: (d) => d.code },
        { header: 'Name', render: (d) => d.name },
        { header: 'Level', render: (d) => d.levelNo ?? '—' },
        { header: 'Status', render: (d) => <StatusBadge status={d.status} /> },
      ]}
    />
  );
}
