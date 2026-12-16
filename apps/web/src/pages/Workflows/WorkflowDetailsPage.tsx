import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  Compass,
  Copy,
  Download,
  Play,
  Settings2,
  Trash2,
} from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { ConfirmationDialog } from '@/components/portal/ConfirmationDialog';
import { EditWorkflowModal } from '@/components/portal/EditWorkflowModal';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { LoadingState } from '@/components/portal/LoadingState';
import { PermissionPreview } from '@/components/portal/PermissionPreview';
import { ProgressBar } from '@/components/portal/ProgressBar';
import { RunWorkflowModal } from '@/components/portal/RunWorkflowModal';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { usePortalMeta } from '@/app/providers/PortalContext';
import { executionService } from '@/services/api/executionService';
import { workflowService } from '@/services/api/workflowService';
import type { WorkflowExecution } from '@/types/execution';
import type { UserWorkflow } from '@/types/workflow';
import { formatDateTime, formatDuration, triggerFileDownload } from '@/utils/formatters';

export function WorkflowDetailsPage() {
  const { workflowId } = useParams<{ workflowId: string }>();
  const navigate = useNavigate();
  const { refreshPortalMeta } = usePortalMeta();

  const [workflow, setWorkflow] = useState<UserWorkflow | null>(null);
  const [executions, setExecutions] = useState<WorkflowExecution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [runOpen, setRunOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadDetails = useCallback(async () => {
    if (!workflowId) return;
    setLoading(true);
    setError(null);
    try {
      const [wf, allExecs] = await Promise.all([
        workflowService.getWorkflowById(workflowId),
        executionService.listExecutions(),
      ]);
      setWorkflow(wf);
      setExecutions(allExecs.filter((e) => e.workflowId === wf.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workflow details.');
    } finally {
      setLoading(false);
    }
  }, [workflowId]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  const handleDuplicate = async () => {
    if (!workflow) return;
    try {
      const copy = await workflowService.duplicateWorkflow(workflow.id);
      navigate(`/dashboard/workflows/${copy.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to duplicate workflow.');
    }
  };

  const handleExport = async () => {
    if (!workflow) return;
    const { filename, content } = await workflowService.exportWorkflowJson(workflow.id);
    triggerFileDownload(filename, content, 'application/json');
    setNotice(`Exported workflow definition to ${filename}.`);
  };

  const handleDelete = async () => {
    if (!workflow) return;
    setDeleting(true);
    try {
      await workflowService.deleteWorkflow(workflow.id);
      navigate('/dashboard/workflows', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete workflow.');
      setDeleting(false);
    }
  };

  if (loading) return <LoadingState label="Loading workflow details..." />;
  if (error || !workflow) {
    return (
      <ErrorState
        message={error ?? 'Workflow not found.'}
        onRetry={() => void loadDetails()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard/workflows"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Workflows
        </Link>
      </div>

      {notice && <AlertBanner variant="success">{notice}</AlertBanner>}

      {/* Header Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                {workflow.category}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-600">
                v{workflow.version}
              </span>
              <StatusBadge status={workflow.status} size="md" />
              {workflow.isDemoPlan && (
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700">
                  Demo Planner Draft
                </span>
              )}
            </div>

            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {workflow.name}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
              {workflow.description}
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-2 text-xs text-slate-500">
              <span>Created: {formatDateTime(workflow.createdAt)}</span>
              <span>Last execution: {formatDateTime(workflow.lastExecutedAt)}</span>
              <span>Total executions: {workflow.executionCount}</span>
              {workflow.scheduleLabel && (
                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                  <CalendarClock className="h-3.5 w-3.5 text-blue-600" />
                  {workflow.scheduleLabel}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PrimaryButton
              onClick={() => setRunOpen(true)}
              leftIcon={<Play className="h-4 w-4" />}
            >
              Run Workflow
            </PrimaryButton>
            <SecondaryButton
              size="sm"
              onClick={() => setEditOpen(true)}
              leftIcon={<Settings2 className="h-4 w-4" />}
            >
              Edit Config
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              onClick={() => void handleDuplicate()}
              leftIcon={<Copy className="h-4 w-4" />}
            >
              Duplicate
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              onClick={() => void handleExport()}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Export
            </SecondaryButton>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>
      </section>

      {/* Steps Timeline & Permissions */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle lg:col-span-7">
          <h2 className="text-base font-semibold text-slate-900">
            Workflow Steps ({workflow.steps.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Ordered execution pipeline including human-in-the-loop safety checkpoints.
          </p>

          <ol className="mt-5 space-y-4">
            {workflow.steps.map((step, idx) => (
              <li key={step.id} className="relative flex gap-3.5">
                {idx < workflow.steps.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute left-3.5 top-8 bottom-0 -mb-4 w-px bg-slate-200"
                  />
                )}
                <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
                  {step.order}
                </span>
                <div className="flex-1 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {step.title}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-700">
                        {step.actionType}
                      </span>
                      {step.requiresApproval && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          Approval Gate
                        </span>
                      )}
                      {step.isDestructive && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                          Destructive
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {step.description}
                  </p>
                  {step.adaptationHint && (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-indigo-700">
                      <Compass className="h-3 w-3" />
                      {step.adaptationHint}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="space-y-6 lg:col-span-5">
          {/* Required Permissions */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
            <PermissionPreview permissions={workflow.permissions} />
          </section>

          {/* Input Configuration */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
            <h3 className="text-sm font-semibold text-slate-900">
              Input Configuration
            </h3>
            {workflow.inputSchema.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No custom input fields configured for this workflow.
              </p>
            ) : (
              <dl className="mt-3 space-y-2.5">
                {workflow.inputSchema.map((field) => (
                  <div
                    key={field.name}
                    className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
                  >
                    <dt className="flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>{field.label}</span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {field.required ? 'Required' : 'Optional'}
                      </span>
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs text-slate-900">
                      {workflow.defaultInputs[field.name] || field.defaultValue || '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          {/* Workflow Adaptation & Settings */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Workflow Settings &amp; Adaptation
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Edit
              </button>
            </div>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Missing files handling</dt>
                <dd className="font-medium text-slate-800">
                  {workflow.adaptationPolicy.handleMissingFiles.replace(/_/g, ' ')}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Adapt folder structures</dt>
                <dd className="font-medium text-slate-800">
                  {workflow.adaptationPolicy.adaptFolderStructure ? 'Enabled' : 'Disabled'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Adapt input formats</dt>
                <dd className="font-medium text-slate-800">
                  {workflow.adaptationPolicy.adaptInputFormats ? 'Enabled' : 'Disabled'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Auto recovery attempts</dt>
                <dd className="font-mono font-medium text-slate-800">
                  {workflow.adaptationPolicy.autoRecoveryAttempts}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>

      {/* Execution History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Execution History ({executions.length})
            </h2>
            <p className="text-xs text-slate-500">
              Past and active runs for this workflow.
            </p>
          </div>
        </div>

        <div className="mt-4">
          {executions.length === 0 ? (
            <EmptyState
              icon={<Play className="h-5 w-5" />}
              title="No runs yet"
              description="Click Run Workflow above to start your first execution."
              action={
                <PrimaryButton size="sm" onClick={() => setRunOpen(true)}>
                  Run Workflow
                </PrimaryButton>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Execution ID</th>
                    <th className="px-4 py-2.5">Started</th>
                    <th className="px-4 py-2.5">Duration</th>
                    <th className="px-4 py-2.5">Progress</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {executions.map((exec) => (
                    <tr key={exec.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-medium text-slate-800">
                        {exec.id}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDateTime(exec.startedAt)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {formatDuration(exec.durationMs)}
                      </td>
                      <td className="w-40 px-4 py-3">
                        <ProgressBar value={exec.progressPercent} showLabel heightClass="h-1.5" />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={exec.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/dashboard/executions/${exec.id}`}
                          className="text-xs font-semibold text-blue-600 hover:underline"
                        >
                          Inspect
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <RunWorkflowModal
        workflow={workflow}
        isOpen={runOpen}
        onClose={() => setRunOpen(false)}
        onStarted={(exec) => {
          setRunOpen(false);
          void refreshPortalMeta();
          navigate(`/dashboard/executions/${exec.id}`);
        }}
      />

      <EditWorkflowModal
        workflow={workflow}
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onUpdated={(updated) => {
          setWorkflow(updated);
          setNotice('Workflow configuration saved.');
        }}
      />

      <ConfirmationDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        isLoading={deleting}
        title="Delete Workflow?"
        description={`Deleting "${workflow.name}" removes it from My Workflows. Audit logs and past executions are preserved.`}
        confirmLabel="Delete Workflow"
      />
    </div>
  );
}
