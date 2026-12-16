import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  Eye,
  ShieldAlert,
  ShieldCheck,
  StopCircle,
  Terminal,
} from 'lucide-react';
import { useAdminContext } from '@/app/providers/AdminContext';
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Modal } from '@/components/common/Modal';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { ConfirmationDialog } from '@/components/portal/ConfirmationDialog';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { ExecutionTimeline } from '@/components/portal/ExecutionTimeline';
import { FilterDropdown } from '@/components/portal/FilterDropdown';
import { LoadingState } from '@/components/portal/LoadingState';
import { ProgressBar } from '@/components/portal/ProgressBar';
import { SearchBar } from '@/components/portal/SearchBar';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { adminService } from '@/services/api/adminService';
import type { AdminExecutionRecord } from '@/types/admin';
import { formatDateTime, formatDuration } from '@/utils/formatters';

const LOG_LEVEL_STYLE = {
  info: 'text-slate-700 bg-slate-100',
  warning: 'text-amber-800 bg-amber-100',
  error: 'text-rose-800 bg-rose-100',
  approval: 'text-indigo-800 bg-indigo-100',
  recovery: 'text-blue-800 bg-blue-100',
};

export function GlobalExecutionMonitorPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = useAdminContext();
  const canManage = hasPermission('executions', 'manage');

  const [executions, setExecutions] = useState<AdminExecutionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? 'all');

  const [selectedExec, setSelectedExec] = useState<AdminExecutionRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AdminExecutionRecord | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadExecutions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminService.listExecutions();
      setExecutions(list);

      const paramId = searchParams.get('executionId');
      if (paramId) {
        const match = list.find((e) => e.id === paramId);
        if (match) setSelectedExec(match);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load executions.');
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    void loadExecutions();
  }, [loadExecutions]);

  const filteredExecutions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return executions.filter((e) => {
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (q) {
        return (
          e.id.toLowerCase().includes(q) ||
          e.workflowName.toLowerCase().includes(q) ||
          e.executedByName.toLowerCase().includes(q) ||
          e.executedByEmail.toLowerCase().includes(q) ||
          e.organizationName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [executions, search, statusFilter]);

  const isCancellable = (exec: AdminExecutionRecord) =>
    exec.status === 'running' ||
    exec.status === 'queued' ||
    exec.status === 'waiting_approval';

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setActionError(null);
    try {
      const updated = await adminService.cancelExecution(cancelTarget.id);
      setExecutions((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      if (selectedExec?.id === updated.id) {
        setSelectedExec(updated);
      }
      setNotice(`Execution ${updated.id} was safely cancelled.`);
      setCancelTarget(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to cancel execution.'
      );
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  const columns: DataTableColumn<AdminExecutionRecord>[] = [
    {
      key: 'id',
      header: 'Execution ID',
      sortable: true,
      sortValue: (e) => e.id,
      render: (e) => (
        <button
          type="button"
          onClick={() => setSelectedExec(e)}
          className="font-mono text-xs font-semibold text-indigo-700 hover:underline"
        >
          {e.id}
        </button>
      ),
    },
    {
      key: 'workflowName',
      header: 'Workflow Name',
      sortable: true,
      sortValue: (e) => e.workflowName,
      render: (e) => (
        <div>
          <p className="font-medium text-slate-900">{e.workflowName}</p>
          <p className="text-[11px] text-slate-500 capitalize">
            {e.triggerSource} trigger
          </p>
        </div>
      ),
    },
    {
      key: 'executedBy',
      header: 'Executed By',
      sortable: true,
      sortValue: (e) => e.executedByName,
      render: (e) => (
        <div>
          <p className="text-xs font-medium text-slate-900">{e.executedByName}</p>
          <p className="text-[11px] text-slate-500">{e.executedByEmail}</p>
        </div>
      ),
    },
    {
      key: 'organization',
      header: 'Organization',
      sortable: true,
      sortValue: (e) => e.organizationName,
      render: (e) => (
        <span className="text-xs text-slate-600">{e.organizationName}</span>
      ),
    },
    {
      key: 'startTime',
      header: 'Start Time',
      sortable: true,
      sortValue: (e) => new Date(e.startTime).getTime(),
      render: (e) => (
        <span className="whitespace-nowrap text-xs text-slate-500">
          {formatDateTime(e.startTime)}
        </span>
      ),
    },
    {
      key: 'duration',
      header: 'Duration',
      sortable: true,
      sortValue: (e) => e.durationMs ?? 0,
      render: (e) => (
        <span className="font-mono text-xs text-slate-600">
          {formatDuration(e.durationMs)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (e) => e.status,
      render: (e) => <StatusBadge status={e.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (e) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedExec(e)}
            title="Inspect Execution Details"
            aria-label={`Inspect ${e.id}`}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5" />
            Inspect
          </button>
          {canManage && isCancellable(e) && (
            <button
              type="button"
              onClick={() => setCancelTarget(e)}
              title="Cancel Execution"
              aria-label={`Cancel ${e.id}`}
              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
            >
              <StopCircle className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  if (loading) return <LoadingState label="Loading global execution monitor..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadExecutions()} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Global Execution Monitor"
        description="Monitor workflow executions across all organizations, inspect step logs and approval checkpoints, and safely cancel eligible runs."
        badge={
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
            {executions.length} runs
          </span>
        }
      />

      <AlertBanner variant="info" title="Safety Approval Integrity">
        Administrators can monitor approval queues and cancel eligible runs, but
        human-in-the-loop safety approvals cannot be bypassed from the Admin Portal.
      </AlertBanner>

      {notice && (
        <AlertBanner variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </AlertBanner>
      )}
      {actionError && (
        <AlertBanner variant="error" onDismiss={() => setActionError(null)}>
          {actionError}
        </AlertBanner>
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle sm:flex-row sm:items-center sm:justify-between">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by execution ID, workflow, user, or org..."
          className="w-full sm:max-w-sm"
        />
        <FilterDropdown
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All Statuses' },
            { value: 'running', label: 'Running' },
            { value: 'completed', label: 'Completed' },
            { value: 'failed', label: 'Failed' },
            { value: 'waiting_approval', label: 'Pending Approval' },
            { value: 'cancelled', label: 'Cancelled' },
            { value: 'queued', label: 'Queued' },
          ]}
        />
      </div>

      <DataTable
        data={filteredExecutions}
        columns={columns}
        rowKey={(e) => e.id}
        initialSortKey="startTime"
        initialSortDir="desc"
        emptyState={
          <EmptyState
            icon={<Activity className="h-5 w-5" />}
            title="No executions match"
            description="No platform workflow runs match your current filter criteria."
          />
        }
      />

      {/* Execution Details Modal */}
      <Modal
        isOpen={Boolean(selectedExec)}
        onClose={() => {
          setSelectedExec(null);
          if (searchParams.get('executionId')) {
            setSearchParams({}, { replace: true });
          }
        }}
        title={selectedExec ? `${selectedExec.workflowName} (${selectedExec.id})` : ''}
        subtitle={
          selectedExec
            ? `${selectedExec.executedByName} • ${selectedExec.organizationName}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {selectedExec && (
          <div className="space-y-5">
            {/* Execution Overview */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StatusBadge status={selectedExec.status} size="md" />
                  <span className="font-mono text-xs text-slate-500">
                    Started {formatDateTime(selectedExec.startTime)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-600">
                    Duration: {formatDuration(selectedExec.durationMs)}
                  </span>
                  {canManage && isCancellable(selectedExec) && (
                    <SecondaryButton
                      size="sm"
                      onClick={() => setCancelTarget(selectedExec)}
                      leftIcon={<StopCircle className="h-3.5 w-3.5 text-rose-600" />}
                    >
                      Cancel Run
                    </SecondaryButton>
                  )}
                </div>
              </div>
              <ProgressBar
                value={selectedExec.progressPercent}
                showLabel
                tone={
                  selectedExec.status === 'failed'
                    ? 'danger'
                    : selectedExec.status === 'waiting_approval'
                      ? 'warning'
                      : selectedExec.status === 'completed'
                        ? 'success'
                        : 'brand'
                }
              />
            </div>

            {/* Errors / Warnings or Final Output */}
            {selectedExec.errorMessage && (
              <AlertBanner variant="error" title="Execution Error / Halt Notice">
                {selectedExec.errorMessage}
              </AlertBanner>
            )}
            {selectedExec.outputSummary && (
              <AlertBanner variant="success" title="Final Execution Result">
                {selectedExec.outputSummary}
              </AlertBanner>
            )}

            {/* Approval History */}
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <ShieldAlert className="h-3.5 w-3.5" />
                Approval History ({selectedExec.approvals.length})
              </h3>
              {selectedExec.approvals.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  No approval checkpoints triggered during this run.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedExec.approvals.map((apr) => (
                    <div
                      key={apr.id}
                      className="rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {apr.stepTitle}
                        </span>
                        <StatusBadge status={apr.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{apr.actionSummary}</p>
                      <p className="mt-1 font-mono text-[11px] text-slate-500">
                        Permission: {apr.permissionRequired} • Requested{' '}
                        {formatDateTime(apr.requestedAt)}
                        {apr.decidedBy && ` • Decided by ${apr.decidedBy}`}
                      </p>
                      {apr.decisionNote && (
                        <p className="mt-1 text-xs italic text-slate-600">
                          Note: &ldquo;{apr.decisionNote}&rdquo;
                        </p>
                      )}
                      {apr.status === 'pending' && (
                        <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Awaiting explicit user approval — admin bypass disabled by policy.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Workflow Steps */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Workflow Steps ({selectedExec.steps.length})
              </h3>
              {selectedExec.steps.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  Step-level trace is not available for this archived summary record.
                </p>
              ) : (
                <ExecutionTimeline steps={selectedExec.steps} />
              )}
            </div>

            {/* Action Logs */}
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Terminal className="h-3.5 w-3.5" />
                Action Logs ({selectedExec.logs.length})
              </h3>
              {selectedExec.logs.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  No log lines captured.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60">
                  {selectedExec.logs.map((log) => (
                    <li
                      key={log.id}
                      className="flex flex-wrap items-start gap-2.5 px-3.5 py-2.5 text-xs"
                    >
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          LOG_LEVEL_STYLE[log.level]
                        }`}
                      >
                        {log.level}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {formatDateTime(log.timestamp)}
                      </span>
                      <span className="flex-1 text-slate-700">{log.message}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmationDialog
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => void handleConfirmCancel()}
        variant="danger"
        isLoading={cancelling}
        title="Cancel Workflow Execution"
        description={`Cancel execution ${cancelTarget?.id} ("${cancelTarget?.workflowName}") initiated by ${cancelTarget?.executedByName}? Any remaining steps will be skipped.`}
        confirmLabel="Cancel Execution"
      />
    </div>
  );
}
