import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/common/Modal';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { WORKFLOW_CATEGORIES } from '@/services/mock/portalMockData';
import { workflowService } from '@/services/api/workflowService';
import type { UserWorkflow, WorkflowStatus } from '@/types/workflow';

interface EditWorkflowModalProps {
  workflow: UserWorkflow | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: (updated: UserWorkflow) => void;
}

export function EditWorkflowModal({
  workflow,
  isOpen,
  onClose,
  onUpdated,
}: EditWorkflowModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<WorkflowStatus>('active');
  const [scheduleLabel, setScheduleLabel] = useState('');
  const [defaultInputs, setDefaultInputs] = useState<Record<string, string>>({});
  const [handleMissingFiles, setHandleMissingFiles] = useState<
    'ask_user' | 'skip_with_warning' | 'fail'
  >('ask_user');
  const [adaptFolderStructure, setAdaptFolderStructure] = useState(true);
  const [adaptInputFormats, setAdaptInputFormats] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!workflow || !isOpen) return;
    setName(workflow.name);
    setDescription(workflow.description);
    setCategory(workflow.category);
    setStatus(workflow.status);
    setScheduleLabel(workflow.scheduleLabel ?? '');
    setDefaultInputs({ ...workflow.defaultInputs });
    setHandleMissingFiles(workflow.adaptationPolicy.handleMissingFiles);
    setAdaptFolderStructure(workflow.adaptationPolicy.adaptFolderStructure);
    setAdaptInputFormats(workflow.adaptationPolicy.adaptInputFormats);
    setError(null);
  }, [workflow, isOpen]);

  if (!workflow) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Workflow name is required.');
      return;
    }

    setSaving(true);
    try {
      const updated = await workflowService.updateWorkflow(workflow.id, {
        name: name.trim(),
        description: description.trim(),
        category,
        status,
        scheduleLabel: scheduleLabel.trim() || undefined,
        defaultInputs,
        adaptationPolicy: {
          ...workflow.adaptationPolicy,
          handleMissingFiles,
          adaptFolderStructure,
          adaptInputFormats,
        },
      });
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update workflow.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Workflow Configuration"
      subtitle={workflow.name}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <AlertBanner variant="error">{error}</AlertBanner>}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Workflow Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as WorkflowStatus)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            >
              {WORKFLOW_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Schedule Label
            </label>
            <input
              type="text"
              value={scheduleLabel}
              onChange={(e) => setScheduleLabel(e.target.value)}
              placeholder="Manual only"
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {workflow.inputSchema.length > 0 && (
          <div className="space-y-2.5 border-t border-slate-100 pt-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Default Inputs
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {workflow.inputSchema.map((field) => (
                <div key={field.name}>
                  <label className="block text-xs font-medium text-slate-700">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    value={defaultInputs[field.name] ?? ''}
                    onChange={(e) =>
                      setDefaultInputs((prev) => ({
                        ...prev,
                        [field.name]: e.target.value,
                      }))
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2.5 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Workflow Adaptation &amp; Recovery Policy
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              When expected files are missing
            </label>
            <select
              value={handleMissingFiles}
              onChange={(e) =>
                setHandleMissingFiles(
                  e.target.value as 'ask_user' | 'skip_with_warning' | 'fail'
                )
              }
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="ask_user">Pause &amp; ask user</option>
              <option value="skip_with_warning">Skip with warning</option>
              <option value="fail">Halt safely with error</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={adaptFolderStructure}
                onChange={(e) => setAdaptFolderStructure(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Adapt to varying folder structures
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={adaptInputFormats}
                onChange={(e) => setAdaptInputFormats(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Adapt to changed input formats
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
          <SecondaryButton size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </SecondaryButton>
          <PrimaryButton type="submit" size="sm" isLoading={saving} loadingText="Saving...">
            Save Changes
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}
