import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import AppShell from './components/AppShell';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import CompaniesPage from './pages/CompaniesPage';
import BranchesPage from './pages/BranchesPage';
import DepartmentsPage from './pages/DepartmentsPage';
import DesignationsPage from './pages/DesignationsPage';
import EmployeeTypesPage from './pages/EmployeeTypesPage';
import EmployeesPage from './pages/EmployeesPage';
import EmployeeFormPage from './pages/EmployeeFormPage';
import EmployeeDetailPage from './pages/EmployeeDetailPage';
import ShiftsPage from './pages/ShiftsPage';
import DevicesPage from './pages/DevicesPage';
import AttendancePage from './pages/AttendancePage';
import LeaveApplicationsPage from './pages/LeaveApplicationsPage';
import OvertimePage from './pages/OvertimePage';
import OvertimePoliciesPage from './pages/OvertimePoliciesPage';
import WeeklyOffPoliciesPage from './pages/WeeklyOffPoliciesPage';
import PayrollSetupPage from './pages/PayrollSetupPage';
import PayrollRunsPage from './pages/PayrollRunsPage';
import ReportsPage from './pages/ReportsPage';
import UsersPage from './pages/UsersPage';
import RolesPage from './pages/RolesPage';
import ProfilePage from './pages/ProfilePage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="employees" element={<EmployeesPage />} />
            <Route path="employees/new" element={<EmployeeFormPage />} />
            <Route path="employees/:id" element={<EmployeeDetailPage />} />
            <Route path="shifts" element={<ShiftsPage />} />
            <Route path="devices" element={<DevicesPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="leave-applications" element={<LeaveApplicationsPage />} />
            <Route path="overtime" element={<OvertimePage />} />
            <Route path="overtime-policies" element={<OvertimePoliciesPage />} />
            <Route path="weekly-off-policies" element={<WeeklyOffPoliciesPage />} />
            <Route path="payroll-setup" element={<PayrollSetupPage />} />
            <Route path="payroll-runs" element={<PayrollRunsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="companies" element={<CompaniesPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="branches" element={<BranchesPage />} />
            <Route path="departments" element={<DepartmentsPage />} />
            <Route path="designations" element={<DesignationsPage />} />
            <Route path="employee-types" element={<EmployeeTypesPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="roles" element={<RolesPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
