import SimpleCrudPage from '../components/SimpleCrudPage';
import StatusBadge from '../components/StatusBadge';

interface EmployeeType {
  id: string;
  code: string;
  name: string;
  status: string;
}

export default function EmployeeTypesPage() {
  return (
    <SimpleCrudPage<EmployeeType>
      title="Employee Types"
      description="e.g. Permanent, Contractual, Probation — drives eligibility for leave, OT, and payroll policies."
      endpoint="/employee-types"
      fields={[
        { name: 'company_id', label: 'Company', kind: 'select-endpoint', required: true, endpoint: '/companies' },
        { name: 'code', label: 'Code', kind: 'text', required: true, placeholder: 'e.g. PERM' },
        { name: 'name', label: 'Name', kind: 'text', required: true },
      ]}
      columns={[
        { header: 'Code', render: (t) => t.code },
        { header: 'Name', render: (t) => t.name },
        { header: 'Status', render: (t) => <StatusBadge status={t.status} /> },
      ]}
    />
  );
}
