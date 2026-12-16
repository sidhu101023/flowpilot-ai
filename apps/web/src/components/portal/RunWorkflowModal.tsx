import { useEffect, useState, type FormEvent } from 'react';
import { FolderOpen, Play, ShieldAlert } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { executionService } from '@/services/api/executionService';
import { workspaceService } from '@/services/api/workspaceService';
import type { WorkflowExecution } from '@/types/execution';
import type { UserWorkflow } from '@/types/workflow';
import type { WorkspaceItem } from '@/types/workspace';
import { PermissionPreview } from './PermissionPreview';

interface RunWorkflowModalProps {
  workflow: UserWorkflow | null;
  isOpen: boolean;
  onClose: () => void;
  onStarted: (execution: WorkflowExecution) => void;
}

export function RunWorkflowModal({
  workflow,
  isOpen,
  onClose,
  onStarted,
}: RunWorkflowModalProps) {
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [workspaceItems, setWorkspaceItems] = useState<WorkspaceItem[]>([]);
  const [selectedResourceIds, setSelectedResourceIds] = useState<string[]>([]);
  const [confirmedPermissions, setConfirmedPermissions] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || !workflow) return;
    setInputs({ ...workflow.defaultInputs });
    setSelectedResourceIds([]);
    setConfirmedPermissions(false);
    setValidationError(null);

    void workspaceService
      .listAllItems()
      .then((items) => setWorkspaceItems(items))
      .catch(() => setWorkspaceItems([]));
  }, [isOpen, workflow]);

  if (!workflow) return null;

  const hasApprovalSteps = workflow.steps.some((s) => s.requiresApproval);
  const hasDestructiveStep = workflow.steps.some((s) => s.isDestructive);

  const toggleResource = (id: string) => {
    setSelectedResourceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    for (const field of workflow.inputSchema) {
      if (field.required && !(inputs[field.name] ?? '').trim()) {
        setValidationError(`Please fill in required input "${field.label}".`);
        return;
      }
    }

    if (!confirmedPermissions) {
      setValidationError(
        'Please review the permissions and confirm before starting execution.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const execution = await executionService.startExecution({
        workflowId: workflow.id,
        inputs,
        selectedResourceIds,
        confirmedPermissions: true,
      });
      onStarted(execution);
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Failed to start workflow execution.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Run "${workflow.name}"`}
      subtitle="Configure inputs, select workspace resources, and review required permissions."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {validationError && <AlertBanner variant="error">{validationError}</AlertBanner>}

        {/* Required Inputs */}
        {workflow.inputSchema.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Workflow Inputs
            </h4>
            <div className="grid gap-3 sm:grid-cols-2">
              {workflow.inputSchema.map((field) => (
                <div
                  key={field.name}
                  className={field.type === 'textarea' ? 'sm:col-span-2' : ''}
                >
                  <label className="block text-xs font-medium text-slate-700">
                    {field.label}
                    {field.required && <span className="ml-0.5 text-rose-500">*</span>}
                  </label>

                  {field.type === 'select' ? (
                    <select
                      value={inputs[field.name] ?? field.defaultValue ?? ''}
                      onChange={(e) =>
                        setInputs((prev) => ({ ...prev, [field.name]: e.target.value }))
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    >
                      {(field.options ?? []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      value={inputs[field.name] ?? ''}
                      placeholder={field.placeholder}
                      onChange={(e) =>
                        setInputs((prev) => ({ ...prev, [field.name]: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                  ) : (
                    <input
                      type="text"
                      value={inputs[field.name] ?? ''}
                      placeholder={field.placeholder}
                      onChange={(e) =>
                        setInputs((prev) => ({ ...prev, [field.name]: e.target.value }))
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                  )}
                  {field.description && (
                    <p className="mt-1 text-[11px] text-slate-500">{field.description}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Workspace Resource Selection */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Attach Workspace Files / Folders (Optional)
            </h4>
            <span className="text-[11px] text-slate-500">
              {selectedResourceIds.length} selected
            </span>
          </div>
          <div className="max-h-36 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/40">
            {workspaceItems.length === 0 ? (
              <p className="p-3 text-xs text-slate-500">No workspace items available.</p>
            ) : (
              workspaceItems.map((item) => (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs hover:bg-white"
                >
                  <input
                    type="checkbox"
                    checked={selectedResourceIds.includes(item.id)}
                    onChange={() => toggleResource(item.id)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="font-medium text-slate-800">{item.name}</span>
                  <span className="ml-auto font-mono text-[11px] text-slate-400">
                    {item.path}
                  </span>
                </label>
              ))
            )}
          </div>
        </div>

        {/* Permission Summary */}
        <PermissionPreview
          permissions={workflow.permissions}
          title="Execution Permission Summary"
          compact
        />

        {hasApprovalSteps && (
          <AlertBanner variant="info" title="Human-in-the-loop safety gate enabled">
            {hasDestructiveStep
              ? 'This workflow contains destructive or overwrite actions. Execution will pause for your explicit approval before any sensitive action runs.'
              : 'Execution will pause at approval-gated steps so you can inspect affected paths before granting permission.'}
          </AlertBanner>
        )}

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={confirmedPermissions}
            onChange={(e) => {
              setConfirmedPermissions(e.target.checked);
              if (validationError) setValidationError(null);
            }}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <span>
            <ShieldAlert className="mr-1 inline h-3.5 w-3.5 text-blue-600" />
            I have reviewed the workflow inputs and permission scope and authorize starting
            this execution.
          </span>
        </label>

        <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
          <SecondaryButton size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </SecondaryButton>
          <PrimaryButton
            type="submit"
            size="sm"
            isLoading={isSubmitting}
            loadingText="Starting..."
            leftIcon={<Play className="h-3.5 w-3.5" />}
          >
            Start Execution
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}
