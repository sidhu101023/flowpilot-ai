import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { AdminProtectedRoute } from '@/app/router/AdminProtectedRoute';
import { ProtectedRoute } from '@/app/router/ProtectedRoute';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { DashboardLayout } from '@/components/portal/DashboardLayout';
import { AdminOverviewPage } from '@/pages/Admin/AdminOverviewPage';
import { AuditLogsPage } from '@/pages/Admin/AuditLogsPage';
import { GlobalExecutionMonitorPage } from '@/pages/Admin/GlobalExecutionMonitorPage';
import { IntegrationsPage } from '@/pages/Admin/IntegrationsPage';
import { OrganizationsPage } from '@/pages/Admin/OrganizationsPage';
import { PlatformSettingsPage } from '@/pages/Admin/PlatformSettingsPage';
import { RolesPermissionsPage } from '@/pages/Admin/RolesPermissionsPage';
import { SystemHealthPage } from '@/pages/Admin/SystemHealthPage';
import { UsersManagementPage } from '@/pages/Admin/UsersManagementPage';
import { WorkflowManagementPage } from '@/pages/Admin/WorkflowManagementPage';
import { DashboardPage } from '@/pages/Dashboard/DashboardPage';
import { ExecutionDetailsPage } from '@/pages/Executions/ExecutionDetailsPage';
import { ExecutionMonitorPage } from '@/pages/Executions/ExecutionMonitorPage';
import { HelpSupportPage } from '@/pages/Help/HelpSupportPage';
import { HistoryAuditPage } from '@/pages/History/HistoryAuditPage';
import { LandingPage } from '@/pages/Landing/LandingPage';
import { WorkflowLibraryPage } from '@/pages/Library/WorkflowLibraryPage';
import { LoginPage } from '@/pages/Login/LoginPage';
import { OnboardingPage } from '@/pages/Onboarding/OnboardingPage';
import { RegisterPage } from '@/pages/Register/RegisterPage';
import { SettingsPage } from '@/pages/Settings/SettingsPage';
import { CreateWorkflowPage } from '@/pages/Workflows/CreateWorkflowPage';
import { MyWorkflowsPage } from '@/pages/Workflows/MyWorkflowsPage';
import { WorkflowDetailsPage } from '@/pages/Workflows/WorkflowDetailsPage';
import { WorkspacePage } from '@/pages/Workspace/WorkspacePage';

function NotFoundPage({ backTo = '/' }: { backTo?: string }) {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <p className="font-mono text-xs font-semibold uppercase tracking-wider text-indigo-600">
        404 • Page Not Found
      </p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
        We couldn&apos;t find that page
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        The route you requested doesn&apos;t exist in this workspace.
      </p>
      <div className="mt-6">
        <Link to={backTo}>
          <PrimaryButton>
            {backTo === '/dashboard'
              ? 'Back to Dashboard'
              : backTo === '/admin'
                ? 'Back to Admin Portal'
                : 'Back to Home'}
          </PrimaryButton>
        </Link>
      </div>
    </div>
  );
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route
        path="/onboarding"
        element={
          <ProtectedRoute>
            <OnboardingPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute requireOnboardingComplete>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="workflows" element={<MyWorkflowsPage />} />
        <Route path="workflows/create" element={<CreateWorkflowPage />} />
        <Route path="workflows/:workflowId" element={<WorkflowDetailsPage />} />
        <Route path="library" element={<WorkflowLibraryPage />} />
        <Route path="executions" element={<ExecutionMonitorPage />} />
        <Route path="executions/:executionId" element={<ExecutionDetailsPage />} />
        <Route path="workspace" element={<WorkspacePage />} />
        <Route path="history" element={<HistoryAuditPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="help" element={<HelpSupportPage />} />
        <Route path="*" element={<NotFoundPage backTo="/dashboard" />} />
      </Route>

      <Route
        path="/admin"
        element={
          <AdminProtectedRoute>
            <AdminLayout />
          </AdminProtectedRoute>
        }
      >
        <Route index element={<AdminOverviewPage />} />
        <Route path="users" element={<UsersManagementPage />} />
        <Route path="organizations" element={<OrganizationsPage />} />
        <Route path="workflows" element={<WorkflowManagementPage />} />
        <Route path="executions" element={<GlobalExecutionMonitorPage />} />
        <Route path="integrations" element={<IntegrationsPage />} />
        <Route path="roles" element={<RolesPermissionsPage />} />
        <Route path="audit-logs" element={<AuditLogsPage />} />
        <Route path="system-health" element={<SystemHealthPage />} />
        <Route path="settings" element={<PlatformSettingsPage />} />
        <Route path="*" element={<NotFoundPage backTo="/admin" />} />
      </Route>

      <Route path="/home" element={<Navigate to="/" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
