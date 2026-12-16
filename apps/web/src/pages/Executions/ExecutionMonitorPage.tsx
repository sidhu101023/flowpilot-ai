import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Activity, Eye, ShieldAlert, Workflow } from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { FilterDropdown } from '@/components/portal/FilterDropdown';
import { LoadingState } from '@/components/portal/LoadingState';
import { ProgressBar } from '@/components/portal/ProgressBar';
import { SearchBar } from '@/components/portal/SearchBar';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { executionService } from '@/services/api/executionService';
import type { WorkflowExecution } from '@/types/execution';
import { formatDateTime, formatDuration } from '@/utils/formatters';

type DateFilter = 'all' | 'today' | '7d' | '30d';
type SortKey = 'newest' | 'oldest' | 'duration_desc';

export function ExecutionMonitorPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [executions, setExecutions] = useState<WorkflowExecution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(
    searchParams.get('status') ?? 'all'
  );

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    if (paramStatus) {
      setStatusFilter(paramStatus);
    }
  }, [searchParams]);
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('newest');

  const loadExecutions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await executionService.listExecutions();
      setExecutions(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load executions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadExecutions();
  }, [loadExecutions]);

  const counts = useMemo(
    () => ({
      all: executions.length,
      running: executions.filter((e) => e.status === 'running').length,
      queued: executions.filter((e) => e.status === 'queued').length,
      waiting_approval: executions.filter((e) => e.status === 'waiting_approval').length,
      completed: executions.filter((e) => e.status === 'completed').length,
      failed: executions.filter((e) => e.status === 'failed').length,
    }),
    [executions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();

    const list = executions.filter((exec) => {
      if (statusFilter !== 'all' && exec.status !== statusFilter) return false;
      if (dateFilter !== 'all') {
        const startedMs = new Date(exec.startedAt).getTime();
        const ageHours = (now - startedMs) / 3600_000;
        if (dateFilter === 'today' && ageHours > 24) return false;
        if (dateFilter === '7d' && ageHours > 24 * 7) return false;
        if (dateFilter === '30d' && ageHours > 24 * 30) return false;
      }
      if (q) {
        return (
          exec.workflowName.toLowerCase().includes(q) ||
          exec.id.toLowerCase().includes(q) ||
          exec.status.toLowerCase().includes(q)
        );
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'oldest') return a.startedAt.localeCompare(b.startedAt);
      if (sortBy === 'duration_desc') return (b.durationMs ?? 0) - (a.durationMs ?? 0);
      return b.startedAt.localeCompare(a.startedAt);
    });

    return list;
  }, [executions, search, statusFilter, dateFilter, sortBy]);

  const updateStatusTab = (nextStatus: string) => {
    setStatusFilter(nextStatus);
    if (nextStatus === 'all') {
      searchParams.delete('status');
    } else {
      searchParams.set('status', nextStatus);
    }
    setSearchParams(searchParams, { replace: true });
  };

  if (loading) return <LoadingState label="Loading execution monitor..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadExecutions()} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Execution Monitor
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track live, queued, approval-paused, completed, and failed workflow runs.
          </p>
        </div>

        <Link to="/dashboard/workflows">
          <PrimaryButton size="sm" leftIcon={<Workflow className="h-4 w-4" />}>
            Run a Workflow
          </PrimaryButton>
        </Link>
      </div>

      {counts.waiting_approval > 0 && (
        <AlertBanner
          variant="info"
          title={`${counts.waiting_approval} execution${counts.waiting_approval > 1 ? 's' : ''} waiting for your approval`}
        >
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <span>
              Sensitive actions never execute until you explicitly inspect and approve
              them.
            </span>
            <button
              type="button"
              onClick={() => updateStatusTab('waiting_approval')}
              className="inline-flex items-center gap-1 font-semibold text-indigo-700 underline"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Filter pending approvals
            </button>
          </div>
        </AlertBanner>
      )}

      {/* Status Quick Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: 'All Runs', count: counts.all },
            { id: 'waiting_approval', label: 'Waiting Approval', count: counts.waiting_approval },
            { id: 'running', label: 'Running', count: counts.running },
            { id: 'queued', label: 'Queued', count: counts.queued },
            { id: 'completed', label: 'Completed', count: counts.completed },
            { id: 'failed', label: 'Failed', count: counts.failed },
          ] as const
        ).map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => updateStatusTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'border-navy-900 bg-navy-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                  active
                    ? 'bg-white/20 text-white'
                    : tab.id === 'waiting_approval' && tab.count > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by workflow name or execution ID..."
          className="min-w-[220px] flex-1"
          ariaLabel="Search executions"
        />
        <FilterDropdown
          label="Status"
          value={statusFilter}
          onChange={updateStatusTab}
          options={[
            { value: 'all', label: 'All Statuses' },
            { value: 'running', label: 'Running' },
            { value: 'queued', label: 'Queued' },
            { value: 'waiting_approval', label: 'Waiting for Approval' },
            { value: 'completed', label: 'Completed' },
            { value: 'failed', label: 'Failed' },
            { value: 'cancelled', label: 'Cancelled' },
          ]}
        />
        <FilterDropdown
          label="Date"
          value={dateFilter}
          onChange={(v) => setDateFilter(v as DateFilter)}
          options={[
            { value: 'all', label: 'All Time' },
            { value: 'today', label: 'Last 24 Hours' },
            { value: '7d', label: 'Last 7 Days' },
            { value: '30d', label: 'Last 30 Days' },
          ]}
        />
        <FilterDropdown
          label="Sort"
          value={sortBy}
          onChange={(v) => setSortBy(v as SortKey)}
          options={[
            { value: 'newest', label: 'Newest First' },
            { value: 'oldest', label: 'Oldest First' },
            { value: 'duration_desc', label: 'Longest Duration' },
          ]}
        />
      </div>

      {/* Executions Table */}
      {executions.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-5 w-5" />}
          title="No executions yet"
          description="Run your first workflow to monitor step progress, logs, and approval checkpoints."
          action={
            <Link to="/dashboard/workflows">
              <PrimaryButton size="sm">Run Your First Workflow</PrimaryButton>
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-5 w-5" />}
          title="No executions match these filters"
          description="Try broadening your status or date range filter."
          action={
            <SecondaryButton
              size="sm"
              onClick={() => {
                setSearch('');
                updateStatusTab('all');
                setDateFilter('all');
              }}
            >
              Reset Filters
            </SecondaryButton>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-subtle">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Workflow Name</th>
                  <th className="px-4 py-3">Execution ID</th>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((exec) => (
                  <tr
                    key={exec.id}
                    onClick={() => navigate(`/dashboard/executions/${exec.id}`)}
                    className="cursor-pointer transition-colors hover:bg-slate-50/80"
                  >
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{exec.workflowName}</p>
                      <p className="text-[11px] text-slate-500 capitalize">
                        {exec.triggerSource} trigger
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">
                      {exec.id}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                      {formatDateTime(exec.startedAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">
                      {formatDuration(exec.durationMs)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <StatusBadge status={exec.status} />
                    </td>
                    <td className="w-44 px-4 py-3.5">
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
                    </td>
                    <td
                      className="whitespace-nowrap px-4 py-3.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Link
                        to={`/dashboard/executions/${exec.id}`}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                          exec.status === 'waiting_approval'
                            ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {exec.status === 'waiting_approval' ? 'Review' : 'Details'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
