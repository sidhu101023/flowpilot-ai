import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  Play,
  PlusCircle,
  ShieldAlert,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { LoadingState } from '@/components/portal/LoadingState';
import { ProgressBar } from '@/components/portal/ProgressBar';
import { RunWorkflowModal } from '@/components/portal/RunWorkflowModal';
import { StatCard } from '@/components/portal/StatCard';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { useAuth } from '@/hooks/useAuth';
import { usePortalMeta } from '@/app/providers/PortalContext';
import { approvalService } from '@/services/api/approvalService';
import { executionService } from '@/services/api/executionService';
import { workflowService } from '@/services/api/workflowService';
import type { ApprovalRequest } from '@/types/approval';
import type { WorkflowExecution } from '@/types/execution';
import type { UserWorkflow } from '@/types/workflow';
import { formatRelativeTime } from '@/utils/formatters';

export function DashboardPage() {
  const { user } = useAuth();
  const { refreshPortalMeta } = usePortalMeta();
  const navigate = useNavigate();

  const [workflows, setWorkflows] = useState<UserWorkflow[]>([]);
  const [executions, setExecutions] = useState<WorkflowExecution[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runTarget, setRunTarget] = useState<UserWorkflow | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [wfList, execList, approvalList] = await Promise.all([
        workflowService.listMyWorkflows(),
        executionService.listExecutions(),
        approvalService.listApprovals('pending'),
      ]);
      setWorkflows(wfList);
      setExecutions(execList);
      setApprovals(approvalList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const activeWorkflows = workflows.filter((w) => w.status === 'active').length;
    const completedExecutions = executions.filter((e) => e.status === 'completed').length;
    return {
      totalWorkflows: workflows.length,
      activeWorkflows,
      completedExecutions,
      pendingApprovals: approvals.length,
    };
  }, [workflows, executions, approvals]);

  const frequentWorkflows = useMemo(
    () =>
      [...workflows]
        .sort((a, b) => b.executionCount - a.executionCount)
        .slice(0, 3),
    [workflows]
  );

  // Build 7-day execution activity chart series from user execution timestamps
  const weeklyActivity = useMemo(() => {
    const days: Array<{ label: string; key: string; completed: number; other: number }> =
      [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString(undefined, { weekday: 'short' });
      days.push({ label, key, completed: 0, other: 0 });
    }
    for (const exec of executions) {
      const dateKey = exec.startedAt.slice(0, 10);
      const bucket = days.find((d) => d.key === dateKey);
      if (bucket) {
        if (exec.status === 'completed') bucket.completed += 1;
        else bucket.other += 1;
      }
    }
    const maxTotal = Math.max(1, ...days.map((d) => d.completed + d.other));
    return { days, maxTotal };
  }, [executions]);

  if (loading) {
    return <LoadingState label="Loading your FlowPilot workspace..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void loadData()} />;
  }

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              FlowPilot AI User Portal
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Welcome back, {user?.fullName || 'FlowPilot User'}
            </h1>
            <p className="max-w-2xl text-sm text-slate-600">
              FlowPilot AI helps you turn repetitive coursework, documentation, and
              repository maintenance into safe, approval-gated agentic workflows.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link to="/dashboard/library">
              <SecondaryButton leftIcon={<BookOpen className="h-4 w-4" />}>
                Explore Workflow Library
              </SecondaryButton>
            </Link>
            <Link to="/dashboard/workflows/create">
              <PrimaryButton leftIcon={<PlusCircle className="h-4 w-4" />}>
                Create Workflow
              </PrimaryButton>
            </Link>
          </div>
        </div>
      </section>

      {/* Statistics Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Workflows"
          value={stats.totalWorkflows}
          sublabel="Installed & custom automations"
          icon={<Workflow className="h-4 w-4" />}
          accent="blue"
          to="/dashboard/workflows"
        />
        <StatCard
          label="Active Workflows"
          value={stats.activeWorkflows}
          sublabel="Ready for manual or scheduled runs"
          icon={<Layers className="h-4 w-4" />}
          accent="emerald"
          to="/dashboard/workflows?status=active"
        />
        <StatCard
          label="Completed Executions"
          value={stats.completedExecutions}
          sublabel={`${executions.length} total runs recorded`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accent="slate"
          to="/dashboard/executions?status=completed"
        />
        <StatCard
          label="Pending Approvals"
          value={stats.pendingApprovals}
          sublabel={
            stats.pendingApprovals > 0
              ? 'Requires your review to proceed'
              : 'All safety checkpoints clear'
          }
          icon={<ShieldAlert className="h-4 w-4" />}
          accent={stats.pendingApprovals > 0 ? 'amber' : 'emerald'}
          to="/dashboard/executions?status=waiting_approval"
        />
      </section>

      {/* Pending Approvals + Weekly Activity Chart */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Pending Approvals */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Pending Approvals
              </h2>
              <p className="text-xs text-slate-500">
                Sensitive actions paused until you explicitly approve or reject.
              </p>
            </div>
            <Link
              to="/dashboard/executions?status=waiting_approval"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
            >
              View Queue
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-4">
            {approvals.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
                title="All caught up"
                description="No workflow executions are currently waiting for your approval."
              />
            ) : (
              <div className="space-y-3">
                {approvals.map((apr) => (
                  <div
                    key={apr.id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                      apr.isDestructive
                        ? 'border-rose-200 bg-rose-50/40'
                        : 'border-amber-200 bg-amber-50/40'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {apr.workflowName}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            apr.isDestructive
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {apr.isDestructive ? 'Destructive Safeguard' : 'Approval Needed'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">{apr.actionSummary}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {apr.permissionRequired} • Requested{' '}
                        {formatRelativeTime(apr.requestedAt)}
                      </p>
                    </div>
                    <Link
                      to={`/dashboard/executions/${apr.executionId}`}
                      className="shrink-0"
                    >
                      <PrimaryButton size="sm">Review &amp; Decide</PrimaryButton>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Workflow Usage / Activity Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                7-Day Execution Activity
              </h2>
              <p className="text-xs text-slate-500">
                Workflow runs across your workspace this week.
              </p>
            </div>
            <Activity className="h-4 w-4 text-blue-600" aria-hidden="true" />
          </div>

          <div className="mt-6 flex h-44 items-end justify-between gap-2 px-1">
            {weeklyActivity.days.map((day) => {
              const total = day.completed + day.other;
              const heightPct = Math.round((total / weeklyActivity.maxTotal) * 100);
              const completedPct =
                total > 0 ? Math.round((day.completed / total) * heightPct) : 0;
              const otherPct = Math.max(0, heightPct - completedPct);

              return (
                <div key={day.key} className="flex flex-1 flex-col items-center gap-2">
                  <span className="font-mono text-[11px] font-medium text-slate-500">
                    {total}
                  </span>
                  <div className="flex h-28 w-full max-w-[32px] flex-col justify-end overflow-hidden rounded-lg bg-slate-100">
                    {otherPct > 0 && (
                      <div
                        className="w-full bg-amber-400 transition-all"
                        style={{ height: `${otherPct}%` }}
                        title={`${day.other} active/other`}
                      />
                    )}
                    {completedPct > 0 && (
                      <div
                        className="w-full bg-blue-600 transition-all"
                        style={{ height: `${completedPct}%` }}
                        title={`${day.completed} completed`}
                      />
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-slate-600">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />
              Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
              Active / Waiting / Failed
            </span>
          </div>
        </div>
      </section>

      {/* Quick Access to Frequently Used Workflows */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Frequently Used Workflows
            </h2>
            <p className="text-xs text-slate-500">
              Quick launch your top workflows with permission preview.
            </p>
          </div>
          <Link
            to="/dashboard/workflows"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
          >
            All Workflows
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {frequentWorkflows.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<Workflow className="h-5 w-5" />}
              title="No workflows yet"
              description="Create your first workflow from natural language or install one from the Workflow Library."
              action={
                <Link to="/dashboard/workflows/create">
                  <PrimaryButton size="sm">Create Workflow</PrimaryButton>
                </Link>
              }
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {frequentWorkflows.map((wf) => (
              <div
                key={wf.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-blue-700">
                      {wf.category}
                    </span>
                    <StatusBadge status={wf.status} />
                  </div>
                  <Link
                    to={`/dashboard/workflows/${wf.id}`}
                    className="mt-2 block text-sm font-semibold text-slate-900 hover:text-blue-600"
                  >
                    {wf.name}
                  </Link>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                    {wf.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-200/70 pt-3">
                  <span className="text-[11px] text-slate-500">
                    {wf.executionCount} executions
                  </span>
                  <PrimaryButton
                    size="sm"
                    onClick={() => setRunTarget(wf)}
                    leftIcon={<Play className="h-3 w-3" />}
                  >
                    Run
                  </PrimaryButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Workflows Table & Recent Execution Activity */}
      <section className="grid gap-6 xl:grid-cols-12">
        {/* Recent Workflows Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-subtle xl:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Workflows</h2>
            <Link
              to="/dashboard/workflows"
              className="text-xs font-semibold text-blue-600 hover:text-blue-800"
            >
              Manage all
            </Link>
          </div>
          {workflows.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<Layers className="h-5 w-5" />}
                title="No workflows installed"
                description="Browse the Workflow Library or describe a task with AI."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                <thead className="bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Runs</th>
                    <th className="px-4 py-2.5">Last Executed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workflows.slice(0, 5).map((wf) => (
                    <tr key={wf.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <Link
                          to={`/dashboard/workflows/${wf.id}`}
                          className="font-medium text-slate-900 hover:text-blue-600"
                        >
                          {wf.name}
                        </Link>
                        <p className="text-[11px] text-slate-500">{wf.category}</p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={wf.status} />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {wf.executionCount}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatRelativeTime(wf.lastExecutedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Execution Activity */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle xl:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Execution Activity
            </h2>
            <Link
              to="/dashboard/executions"
              className="text-xs font-semibold text-blue-600 hover:text-blue-800"
            >
              Monitor all
            </Link>
          </div>

          {executions.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<Clock className="h-5 w-5" />}
                title="No executions yet"
                description="Run your first workflow to monitor step-by-step progress here."
              />
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {executions.slice(0, 4).map((exec) => (
                <Link
                  key={exec.id}
                  to={`/dashboard/executions/${exec.id}`}
                  className="block rounded-xl border border-slate-200 p-3.5 transition-colors hover:border-slate-300 hover:bg-slate-50/70"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {exec.workflowName}
                    </span>
                    <StatusBadge status={exec.status} />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-mono">{exec.id}</span>
                    <span>{formatRelativeTime(exec.startedAt)}</span>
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
          )}
        </div>
      </section>

      <RunWorkflowModal
        workflow={runTarget}
        isOpen={Boolean(runTarget)}
        onClose={() => setRunTarget(null)}
        onStarted={(exec) => {
          setRunTarget(null);
          void refreshPortalMeta();
          navigate(`/dashboard/executions/${exec.id}`);
        }}
      />
    </div>
  );
}
