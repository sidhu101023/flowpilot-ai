import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  HeartPulse,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  Users,
  Workflow,
  XCircle,
} from 'lucide-react';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import {
  BarGrowthChart,
  OutcomeBreakdownChart,
  StackedTrendChart,
} from '@/components/admin/AdminCharts';
import { PageHeader } from '@/components/admin/PageHeader';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { LoadingState } from '@/components/portal/LoadingState';
import { ProgressBar } from '@/components/portal/ProgressBar';
import { StatCard } from '@/components/portal/StatCard';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { adminService } from '@/services/api/adminService';
import type { AdminOverviewData } from '@/types/admin';
import { formatDateTime, formatRelativeTime } from '@/utils/formatters';

type TrendGranularity = 'daily' | 'weekly' | 'monthly';

export function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trendRange, setTrendRange] = useState<TrendGranularity>('daily');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminService.getOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  if (loading) {
    return <LoadingState label="Loading platform administration overview..." />;
  }

  if (error || !data) {
    return (
      <ErrorState
        message={error ?? 'Failed to load overview.'}
        onRetry={() => void loadOverview()}
      />
    );
  }

  const { kpis } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Overview"
        description="Real-time governance across users, organizations, workflow templates, executions, and platform health."
        badge={
          <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
            {data.dataSourceMode === 'fastapi' ? 'Live Backend API' : 'Local Store Preview'}
          </span>
        }
        actions={
          <SecondaryButton
            size="sm"
            onClick={() => void loadOverview()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </SecondaryButton>
        }
      />

      {data.dataSourceMode === 'mock' && (
        <AlertBanner variant="info" title="Phase 1 Local Store Mode">
          Statistics below are computed dynamically from persisted browser platform
          records. Connect the FastAPI backend (`VITE_AUTH_MODE=fastapi`) for live
          multi-tenant database telemetry.
        </AlertBanner>
      )}

      {/* 8 KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Registered Users"
          value={kpis.totalUsers}
          sublabel="All platform accounts"
          icon={<Users className="h-4 w-4" />}
          accent="blue"
          to="/admin/users"
        />
        <StatCard
          label="Active Users"
          value={kpis.activeUsers}
          sublabel={`${kpis.totalUsers > 0 ? Math.round((kpis.activeUsers / kpis.totalUsers) * 100) : 0}% of total accounts`}
          icon={<UserCheck className="h-4 w-4" />}
          accent="emerald"
          to="/admin/users?status=active"
        />
        <StatCard
          label="Total Organizations"
          value={kpis.totalOrganizations}
          sublabel="Colleges, companies & teams"
          icon={<Building2 className="h-4 w-4" />}
          accent="slate"
          to="/admin/organizations"
        />
        <StatCard
          label="Published Workflows"
          value={kpis.publishedWorkflows}
          sublabel="Available across marketplace"
          icon={<Workflow className="h-4 w-4" />}
          accent="blue"
          to="/admin/workflows"
        />
        <StatCard
          label="Active Workflow Executions"
          value={kpis.activeExecutions}
          sublabel="Running, queued, or waiting"
          icon={<Activity className="h-4 w-4" />}
          accent="blue"
          to="/admin/executions?status=running"
        />
        <StatCard
          label="Successful Executions"
          value={kpis.successfulExecutions}
          sublabel="Completed without failure"
          icon={<CheckCircle2 className="h-4 w-4" />}
          accent="emerald"
          to="/admin/executions?status=completed"
        />
        <StatCard
          label="Failed Executions"
          value={kpis.failedExecutions}
          sublabel="Require log inspection"
          icon={<XCircle className="h-4 w-4" />}
          accent={kpis.failedExecutions > 0 ? 'amber' : 'slate'}
          to="/admin/executions?status=failed"
        />
        <StatCard
          label="Pending Approvals"
          value={kpis.pendingApprovals}
          sublabel="Human-in-the-loop checkpoints"
          icon={<ShieldAlert className="h-4 w-4" />}
          accent={kpis.pendingApprovals > 0 ? 'amber' : 'emerald'}
          to="/admin/executions?status=waiting_approval"
        />
      </section>

      {/* Analytics & Charts Row */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Workflow Execution Trends */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Workflow Execution Trends
              </h2>
              <p className="text-xs text-slate-500">
                Platform usage across {trendRange} intervals
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(['daily', 'weekly', 'monthly'] as const).map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => setTrendRange(range)}
                  className={`rounded-lg px-2.5 py-1 font-medium capitalize transition-colors ${
                    trendRange === range
                      ? 'bg-white text-slate-900 shadow-subtle'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
          </div>
          <StackedTrendChart data={data.executionTrends[trendRange]} />
        </div>

        {/* User Registration Growth */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle lg:col-span-4">
          <div className="border-b border-slate-100 pb-3.5">
            <h2 className="text-base font-semibold text-slate-900">
              User Registration Growth
            </h2>
            <p className="text-xs text-slate-500">
              New signups grouped over the past 6 weeks
            </p>
          </div>
          <BarGrowthChart data={data.registrationGrowth} />
        </div>

        {/* Workflow Success vs Failure */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle lg:col-span-3">
          <div className="border-b border-slate-100 pb-3.5">
            <h2 className="text-base font-semibold text-slate-900">
              Success vs Failure
            </h2>
            <p className="text-xs text-slate-500">Execution outcome split</p>
          </div>
          <div className="mt-4">
            <OutcomeBreakdownChart {...data.successVsFailure} />
          </div>
        </div>
      </section>

      {/* Pending Admin Actions + System Health Summary */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Pending Admin Actions
              </h2>
              <p className="text-xs text-slate-500">
                Operational items needing review or governance attention.
              </p>
            </div>
          </div>
          <div className="mt-4 space-y-3">
            {data.pendingActions.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
                title="No pending admin actions"
                description="All queues, accounts, and template reviews are clear."
              />
            ) : (
              data.pendingActions.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                    item.severity === 'danger'
                      ? 'border-rose-200 bg-rose-50/40'
                      : item.severity === 'warning'
                        ? 'border-amber-200 bg-amber-50/40'
                        : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-600">{item.description}</p>
                  </div>
                  <Link to={item.to} className="shrink-0">
                    <SecondaryButton size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                      {item.actionLabel}
                    </SecondaryButton>
                  </Link>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <HeartPulse className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                System Health Summary
              </h2>
            </div>
            <Link
              to="/admin/system-health"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              Diagnostics
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5">
              <span className="text-xs font-medium text-slate-700">
                Frontend Web Portal
              </span>
              <StatusBadge status={data.healthSummary.frontendStatus} />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5">
              <span className="text-xs font-medium text-slate-700">
                Backend Monitoring Telemetry
              </span>
              <StatusBadge status={data.healthSummary.backendStatus} />
            </div>
            <p className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              {data.healthSummary.note}
            </p>
          </div>
        </div>
      </section>

      {/* Recent User Registrations + Recent Workflow Executions */}
      <section className="grid gap-6 xl:grid-cols-12">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-subtle xl:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Recent User Registrations
            </h2>
            <Link
              to="/admin/users"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              Manage Users
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
              <thead className="bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">User</th>
                  <th className="px-4 py-2.5">Organization</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Registered</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentUsers.map((usr) => (
                  <tr key={usr.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{usr.fullName}</p>
                      <p className="text-[11px] text-slate-500">{usr.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {usr.organizationName ?? 'Unassigned'}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {usr.roleName}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(usr.registrationDate)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={usr.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle xl:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Workflow Executions
            </h2>
            <Link
              to="/admin/executions"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              Global Monitor
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {data.recentExecutions.map((exec) => (
              <Link
                key={exec.id}
                to={`/admin/executions?executionId=${encodeURIComponent(exec.id)}`}
                className="block rounded-xl border border-slate-200 p-3.5 transition-colors hover:border-slate-300 hover:bg-slate-50/70"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-slate-900">
                    {exec.workflowName}
                  </span>
                  <StatusBadge status={exec.status} />
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {exec.executedByName} • {exec.organizationName}
                  </span>
                  <span>{formatRelativeTime(exec.startTime)}</span>
                </div>
                <div className="mt-2.5">
                  <ProgressBar
                    value={exec.progressPercent}
                    showLabel
                    heightClass="h-1.5"
                    tone={
                      exec.status === 'failed'
                        ? 'danger'
                        : exec.status === 'waiting_approval'
                          ? 'warning'
                          : exec.status === 'completed'
                            ? 'success'
                            : 'brand'
                    }
                  />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
