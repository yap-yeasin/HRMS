import SimpleCrudPage from '../components/SimpleCrudPage';
import StatusBadge from '../components/StatusBadge';

interface Department {
  id: string;
  code: string;
  name: string;
  status: string;
}

export default function DepartmentsPage() {
  return (
    <SimpleCrudPage<Department>
      title="Departments"
      endpoint="/departments"
      fields={[
        { name: 'company_id', label: 'Company', kind: 'select-endpoint', required: true, endpoint: '/companies' },
        { name: 'branch_id', label: 'Branch (optional)', kind: 'select-endpoint', endpoint: '/branches' },
        { name: 'code', label: 'Code', kind: 'text', required: true, placeholder: 'e.g. HR' },
        { name: 'name', label: 'Name', kind: 'text', required: true },
      ]}
      columns={[
        { header: 'Code', render: (d) => d.code },
        { header: 'Name', render: (d) => d.name },
        { header: 'Status', render: (d) => <StatusBadge status={d.status} /> },
      ]}
    />
  );
}
