import SimpleCrudPage from '../components/SimpleCrudPage';
import StatusBadge from '../components/StatusBadge';

interface Company {
  id: string;
  code: string;
  name: string;
  currencyCode: string;
  timezone: string;
  status: string;
}

export default function CompaniesPage() {
  return (
    <SimpleCrudPage<Company>
      title="Companies"
      description="Top-level legal entities. Branches, departments, and employee types roll up to a company."
      endpoint="/companies"
      fields={[
        { name: 'code', label: 'Code', kind: 'text', required: true, placeholder: 'e.g. DEMO' },
        { name: 'name', label: 'Name', kind: 'text', required: true },
        { name: 'currency_code', label: 'Currency', kind: 'text', placeholder: 'e.g. BDT' },
        { name: 'timezone', label: 'Timezone', kind: 'text', placeholder: 'e.g. Asia/Dhaka' },
      ]}
      columns={[
        { header: 'Code', render: (c) => c.code },
        { header: 'Name', render: (c) => c.name },
        { header: 'Currency', render: (c) => c.currencyCode },
        { header: 'Timezone', render: (c) => c.timezone },
        { header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
      ]}
    />
  );
}
