import SimpleCrudPage from '../components/SimpleCrudPage';
import StatusBadge from '../components/StatusBadge';

interface Branch {
  id: string;
  code: string;
  name: string;
  city: string | null;
  country: string | null;
  timezone: string;
  status: string;
}

export default function BranchesPage() {
  return (
    <SimpleCrudPage<Branch>
      title="Branches"
      description="Branches are the primary data-scope boundary — most operational data (employees, attendance, payroll) is filtered by branch."
      endpoint="/branches"
      fields={[
        { name: 'company_id', label: 'Company', kind: 'select-endpoint', required: true, endpoint: '/companies' },
        { name: 'code', label: 'Code', kind: 'text', required: true, placeholder: 'e.g. HQ' },
        { name: 'name', label: 'Name', kind: 'text', required: true },
        { name: 'city', label: 'City', kind: 'text' },
        { name: 'country', label: 'Country', kind: 'text' },
      ]}
      columns={[
        { header: 'Code', render: (b) => b.code },
        { header: 'Name', render: (b) => b.name },
        { header: 'City', render: (b) => b.city ?? '—' },
        { header: 'Country', render: (b) => b.country ?? '—' },
        { header: 'Timezone', render: (b) => b.timezone },
        { header: 'Status', render: (b) => <StatusBadge status={b.status} /> },
      ]}
    />
  );
}
