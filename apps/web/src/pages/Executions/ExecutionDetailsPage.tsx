import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Download,
  FileText,
  StopCircle,
  Terminal,
} from 'lucide-react';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { ApprovalPanel } from '@/components/portal/ApprovalPanel';
import { ConfirmationDialog } from '@/components/portal/ConfirmationDialog';
import { ErrorState } from '@/components/portal/ErrorState';
import { ExecutionTimeline } from '@/components/portal/ExecutionTimeline';
import { LoadingState } from '@/components/portal/LoadingState';
import { ProgressBar } from '@/components/portal/ProgressBar';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { usePortalMeta } from '@/app/providers/PortalContext';
import { approvalService } from '@/services/api/approvalService';
import { API_CONFIG } from '@/services/api/client';
import { executionService } from '@/services/api/executionService';
import { workspaceService } from '@/services/api/workspaceService';
import type { ApprovalRequest } from '@/types/approval';
import type { WorkflowExecution } from '@/types/execution';
import {
  formatDateTime,
  formatDuration,
  formatFileSize,
  triggerFileDownload,
} from '@/utils/formatters';

const LOG_LEVEL_STYLE = {
  info: 'text-slate-700 bg-slate-100',
  warning: 'text-amber-800 bg-amber-100',
  error: 'text-rose-800 bg-rose-100',
  approval: 'text-indigo-800 bg-indigo-100',
  recovery: 'text-blue-800 bg-blue-100',
};

export function ExecutionDetailsPage() {
  const { executionId } = useParams<{ executionId: string }>();
  const { refreshPortalMeta } = usePortalMeta();

  const [execution, setExecution] = useState<WorkflowExecution | null>(null);
  const [approval, setApproval] = useState<ApprovalRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [decisionNotice, setDecisionNotice] = useState<string | null>(null);
  const [isDeciding, setIsDeciding] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const loadExecution = useCallback(async () => {
    if (!executionId) return;
    setLoading(true);
    setError(null);
    try {
      const exec = await executionService.getExecutionById(executionId);
      setExecution(exec);
      if (exec.pendingApprovalId) {
        const apr = await approvalService.getApprovalById(exec.pendingApprovalId);
        setApproval(apr);
      } else {
        const allApr = await approvalService.listApprovals();
        const related = allApr.find((a) => a.executionId === exec.id) ?? null;
        setApproval(related);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load execution details.');
    } finally {
      setLoading(false);
    }
  }, [executionId]);

  useEffect(() => {
    void loadExecution();
  }, [loadExecution]);

  const stepCounts = useMemo(() => {
    if (!execution) return { completed: 0, failed: 0, running: 0 };
    return {
      completed: execution.steps.filter((s) => s.status === 'completed').length,
      failed: execution.steps.filter((s) => s.status === 'failed').length,
      running: execution.steps.filter(
        (s) => s.status === 'running' || s.status === 'waiting_approval'
      ).length,
    };
  }, [execution]);

  const handleApprove = async (note: string, destructiveConfirmed: boolean) => {
    if (!approval) return;
    setIsDeciding(true);
    setError(null);
    try {
      const result = await approvalService.decideApproval(approval.id, {
        decision: 'approved',
        note,
        destructiveConfirmed,
      });
      if (result.execution) {
        setExecution(result.execution);
        if (result.execution.pendingApprovalId) {
          const nextApr = await approvalService.getApprovalById(
            result.execution.pendingApprovalId
          );
          setApproval(nextApr);
        } else {
          setApproval(result.approval);
        }
      } else {
        setApproval(result.approval);
        await loadExecution();
      }
      setDecisionNotice(
        `Approval recorded in audit history for "${approval.stepTitle}".`
      );
      await refreshPortalMeta();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit approval.');
    } finally {
      setIsDeciding(false);
    }
  };

  const handleReject = async (note: string) => {
    if (!approval) return;
    setIsDeciding(true);
    setError(null);
    try {
      const result = await approvalService.decideApproval(approval.id, {
        decision: 'rejected',
        note,
      });
      if (result.execution) {
        setExecution(result.execution);
        if (result.execution.pendingApprovalId) {
          const nextApr = await approvalService.getApprovalById(
            result.execution.pendingApprovalId
          );
          setApproval(nextApr);
        } else {
          setApproval(result.approval);
        }
      } else {
        setApproval(result.approval);
        await loadExecution();
      }
      setDecisionNotice(
        `Action rejected and blocked from executing. Decision logged in audit history.`
      );
      await refreshPortalMeta();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit rejection.');
    } finally {
      setIsDeciding(false);
    }
  };

  const handleCancelExecution = async () => {
    if (!execution) return;
    setCancelling(true);
    try {
      const updated = await executionService.cancelExecution(execution.id);
      setExecution(updated);
      setCancelOpen(false);
      await refreshPortalMeta();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel execution.');
    } finally {
      setCancelling(false);
    }
  };

  const handleDownloadArtifact = async (file: {
    id: string;
    name: string;
    path: string;
    mimeType: string;
  }) => {
    if (API_CONFIG.authMode === 'fastapi') {
      try {
        const payload = await workspaceService.getDownloadPayload(file.id);
        triggerFileDownload(
          payload.filename,
          payload.content,
          payload.mimeType,
          payload.encoding
        );
        return;
      } catch {
        // Fallback below if artifact isn't in workspace storage
      }
    }
    triggerFileDownload(
      file.name,
      `Generated artifact metadata for ${file.path}`,
      file.mimeType
    );
  };

  if (loading) return <LoadingState label="Loading execution details..." />;
  if (error && !execution) {
    return <ErrorState message={error} onRetry={() => void loadExecution()} />;
  }
  if (!execution) return <ErrorState message="Execution not found." />;

  const canCancel =
    execution.status === 'running' ||
    execution.status === 'queued' ||
    execution.status === 'waiting_approval';

  const currentStep = execution.steps.find(
    (s) => s.id === execution.currentStepId || s.status === 'running' || s.status === 'waiting_approval'
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard/executions"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Execution Monitor
        </Link>

        {canCancel && (
          <SecondaryButton
            size="sm"
            onClick={() => setCancelOpen(true)}
            leftIcon={<StopCircle className="h-4 w-4 text-rose-600" />}
          >
            Cancel Execution
          </SecondaryButton>
        )}
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}
      {decisionNotice && <AlertBanner variant="info">{decisionNotice}</AlertBanner>}

      {/* Prominent Pending Approval Panel */}
      {approval && (
        <ApprovalPanel
          approval={approval}
          onApprove={handleApprove}
          onReject={handleReject}
          isSubmitting={isDeciding}
        />
      )}

      {/* Summary Header Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-slate-500">
                {execution.id}
              </span>
              <StatusBadge status={execution.status} size="md" />
              {execution.isMockExecution && (
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  Demo Runtime Preview
                </span>
              )}
            </div>
            <h1 className="mt-2 text-xl font-bold text-slate-900 sm:text-2xl">
              <Link
                to={`/dashboard/workflows/${execution.workflowId}`}
                className="hover:text-blue-600"
              >
                {execution.workflowName}
              </Link>
            </h1>
          </div>

          <div className="grid grid-cols-3 gap-4 rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-center">
            <div>
              <p className="text-[11px] text-slate-500">Completed</p>
              <p className="font-mono text-sm font-bold text-emerald-700">
                {stepCounts.completed}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Active / Gate</p>
              <p className="font-mono text-sm font-bold text-blue-700">
                {stepCounts.running}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Failed</p>
              <p className="font-mono text-sm font-bold text-rose-700">
                {stepCounts.failed}
              </p>
            </div>
          </div>
        </div>

        {/* Metadata row */}
        <dl className="grid gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-slate-500">Start Time</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {formatDateTime(execution.startedAt)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">End Time</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {formatDateTime(execution.endedAt)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Total Duration</dt>
            <dd className="mt-0.5 font-mono font-medium text-slate-900">
              {formatDuration(execution.durationMs)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Current Step</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {currentStep ? `#${currentStep.order} ${currentStep.title}` : 'Finished'}
            </dd>
          </div>
        </dl>

        {/* Overall Progress Bar */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600">Overall Progress</span>
          </div>
          <ProgressBar
            value={execution.progressPercent}
            showLabel
            heightClass="h-2.5"
            tone={
              execution.status === 'failed' || execution.status === 'cancelled'
                ? 'danger'
                : execution.status === 'waiting_approval'
                  ? 'warning'
                  : execution.status === 'completed'
                    ? 'success'
                    : 'brand'
            }
          />
        </div>

        {execution.errorMessage && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">Execution Error / Halted</p>
              <p className="mt-0.5">{execution.errorMessage}</p>
            </div>
          </div>
        )}
      </section>

      {/* Steps Timeline & Action Logs */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle lg:col-span-7">
          <h2 className="text-base font-semibold text-slate-900">
            Execution Steps Timeline
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Step-by-step execution status, recovery notes, and approval checkpoints.
          </p>
          <div className="mt-5">
            <ExecutionTimeline steps={execution.steps} />
          </div>
        </section>

        <div className="space-y-6 lg:col-span-5">
          {/* Plain-language Action Logs */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Terminal className="h-4 w-4 text-slate-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Plain-Language Action Logs
              </h2>
            </div>
            <ul className="mt-3 max-h-80 space-y-2.5 overflow-y-auto pr-1">
              {execution.logs.map((log) => (
                <li
                  key={log.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${LOG_LEVEL_STYLE[log.level]}`}
                    >
                      {log.level}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {formatDateTime(log.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-slate-700">{log.message}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* Input & Output Summary */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Input &amp; Output Summary
            </h2>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Inputs Provided
              </p>
              <dl className="mt-2 space-y-1.5 text-xs">
                {Object.entries(execution.inputs).map(([key, val]) => (
                  <div
                    key={key}
                    className="flex justify-between gap-3 rounded-lg bg-slate-50 px-2.5 py-1.5"
                  >
                    <dt className="font-mono text-slate-500">{key}</dt>
                    <dd className="truncate font-mono text-slate-900">{val}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Output Summary
              </p>
              <p className="mt-1.5 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                {execution.outputSummary ??
                  'No final output summary yet (execution in progress, paused, or halted).'}
              </p>
            </div>
          </section>

          {/* Generated Files */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Generated Files &amp; Results
              </h2>
              <Link
                to="/dashboard/workspace"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Open Workspace →
              </Link>
            </div>
            {execution.generatedFiles.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No output files generated for this execution yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {execution.generatedFiles.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5"
                  >
                    <Link
                      to={`/dashboard/workspace?path=${encodeURIComponent(file.path)}`}
                      className="flex min-w-0 flex-1 items-center gap-2.5 hover:opacity-80"
                    >
                      <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {file.name}
                        </p>
                        <p className="truncate font-mono text-[11px] text-slate-500">
                          {file.path} • {formatFileSize(file.sizeBytes)}
                        </p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleDownloadArtifact(file)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                      aria-label={`Download ${file.name}`}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <ConfirmationDialog
        isOpen={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleCancelExecution}
        isLoading={cancelling}
        title="Cancel Execution?"
        description="Cancelling will halt remaining steps and automatically reject any pending approval checkpoint for this execution."
        confirmLabel="Cancel Execution"
      />
    </div>
  );
}
