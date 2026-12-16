import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  History,
  Plus,
  Workflow as WorkflowIcon,
} from 'lucide-react';
import { useAdminContext } from '@/app/providers/AdminContext';
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Modal } from '@/components/common/Modal';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { FormInput } from '@/components/forms/FormInput';
import { ConfirmationDialog } from '@/components/portal/ConfirmationDialog';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { FilterDropdown } from '@/components/portal/FilterDropdown';
import { LoadingState } from '@/components/portal/LoadingState';
import { SearchBar } from '@/components/portal/SearchBar';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { adminService } from '@/services/api/adminService';
import { WORKFLOW_CATEGORIES } from '@/services/mock/portalMockData';
import type { AdminWorkflowRecord, WorkflowPublicationStatus } from '@/types/admin';
import type { PermissionTier } from '@/types/workflow';
import { formatDateTime } from '@/utils/formatters';

export function WorkflowManagementPage() {
  const [searchParams] = useSearchParams();
  const { hasPermission } = useAdminContext();

  const canCreate = hasPermission('workflows', 'create');
  const canEdit = hasPermission('workflows', 'edit');
  const canManage = hasPermission('workflows', 'manage');

  const [workflows, setWorkflows] = useState<AdminWorkflowRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? 'all');

  // Publish / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingWf, setEditingWf] = useState<AdminWorkflowRecord | null>(null);
  const [wfName, setWfName] = useState('');
  const [wfDesc, setWfDesc] = useState('');
  const [wfCategory, setWfCategory] = useState<string>(WORKFLOW_CATEGORIES[0]);
  const [wfVersion, setWfVersion] = useState('1.0.0');
  const [wfChangelog, setWfChangelog] = useState('');
  const [wfTier, setWfTier] = useState<PermissionTier>('approval-gated');
  const [wfStepsCount, setWfStepsCount] = useState(4);
  const [wfRingsId, setWfRingsId] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  // Inspect Details / Version History Modal
  const [inspectWf, setInspectWf] = useState<AdminWorkflowRecord | null>(null);

  // Publish / Unpublish Confirmation
  const [toggleTarget, setToggleTarget] = useState<{
    wf: AdminWorkflowRecord;
    nextStatus: WorkflowPublicationStatus;
  } | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Disable unsafe workflow modal (requires reason)
  const [disableTarget, setDisableTarget] = useState<AdminWorkflowRecord | null>(null);
  const [disableReason, setDisableReason] = useState('');

  const loadWorkflows = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminService.listWorkflows();
      setWorkflows(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workflows.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkflows();
  }, [loadWorkflows]);

  const filteredWorkflows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workflows.filter((w) => {
      if (categoryFilter !== 'all' && w.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && w.publicationStatus !== statusFilter) return false;
      if (q) {
        return (
          w.name.toLowerCase().includes(q) ||
          w.description.toLowerCase().includes(q) ||
          w.createdBy.toLowerCase().includes(q) ||
          w.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [workflows, search, categoryFilter, statusFilter]);

  const openPublishModal = () => {
    setEditingWf(null);
    setWfName('');
    setWfDesc('');
    setWfCategory(WORKFLOW_CATEGORIES[0]);
    setWfVersion('1.0.0');
    setWfChangelog('');
    setWfTier('approval-gated');
    setWfStepsCount(4);
    setWfRingsId('');
    setActionError(null);
    setFormOpen(true);
  };

  const openEditModal = (wf: AdminWorkflowRecord) => {
    setEditingWf(wf);
    setWfName(wf.name);
    setWfDesc(wf.description);
    setWfCategory(wf.category);
    setWfVersion(wf.version);
    setWfChangelog('');
    setWfTier(wf.permissionTier);
    setWfStepsCount(wf.stepsCount);
    setWfRingsId(wf.ringsPackageId ?? '');
    setActionError(null);
    setFormOpen(true);
  };

  const handleSaveForm = async (e: FormEvent) => {
    e.preventDefault();
    if (wfName.trim().length < 3) {
      setActionError('Workflow name must be at least 3 characters.');
      return;
    }
    if (wfDesc.trim().length < 10) {
      setActionError('Please provide a clear workflow description.');
      return;
    }

    setSavingForm(true);
    setActionError(null);
    try {
      if (editingWf) {
        const updated = await adminService.updateWorkflowMetadata(editingWf.id, {
          name: wfName.trim(),
          description: wfDesc.trim(),
          category: wfCategory,
          version: wfVersion.trim(),
          changelog: wfChangelog.trim(),
          permissionTier: wfTier,
          ringsPackageId: wfRingsId.trim(),
        });
        setWorkflows((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
        setNotice(`Updated workflow template "${updated.name}".`);
      } else {
        const created = await adminService.publishNewWorkflow({
          name: wfName.trim(),
          description: wfDesc.trim(),
          category: wfCategory,
          version: wfVersion.trim(),
          permissionTier: wfTier,
          stepsCount: wfStepsCount,
          ringsPackageId: wfRingsId.trim() || undefined,
        });
        setWorkflows((prev) => [created, ...prev]);
        setNotice(`Published new workflow template "${created.name}".`);
      }
      setFormOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save workflow.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    setUpdatingStatus(true);
    try {
      const updated = await adminService.setWorkflowPublicationStatus(
        toggleTarget.wf.id,
        toggleTarget.nextStatus
      );
      setWorkflows((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      setNotice(
        `Workflow "${updated.name}" status changed to ${updated.publicationStatus}.`
      );
      setToggleTarget(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update workflow status.'
      );
      setToggleTarget(null);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleConfirmDisable = async (e: FormEvent) => {
    e.preventDefault();
    if (!disableTarget) return;
    if (disableReason.trim().length < 5) {
      setActionError('Please enter a reason for disabling this workflow.');
      return;
    }
    setUpdatingStatus(true);
    try {
      const updated = await adminService.setWorkflowPublicationStatus(
        disableTarget.id,
        'disabled',
        disableReason.trim()
      );
      setWorkflows((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      setNotice(`Disabled workflow "${updated.name}".`);
      setDisableTarget(null);
      setDisableReason('');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to disable workflow.'
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const columns: DataTableColumn<AdminWorkflowRecord>[] = [
    {
      key: 'name',
      header: 'Workflow Name',
      sortable: true,
      sortValue: (w) => w.name,
      render: (w) => (
        <div className="max-w-xs">
          <button
            type="button"
            onClick={() => setInspectWf(w)}
            className="text-left font-semibold text-slate-900 hover:text-indigo-600"
          >
            {w.name}
          </button>
          <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{w.description}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      sortable: true,
      sortValue: (w) => w.category,
      render: (w) => (
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 whitespace-nowrap">
          {w.category}
        </span>
      ),
    },
    {
      key: 'createdBy',
      header: 'Created By',
      sortable: true,
      sortValue: (w) => w.createdBy,
      render: (w) => (
        <div>
          <p className="text-xs font-medium text-slate-900">{w.createdBy}</p>
          <p className="text-[11px] text-slate-500">{w.organizationName ?? 'Platform'}</p>
        </div>
      ),
    },
    {
      key: 'version',
      header: 'Version',
      sortable: true,
      sortValue: (w) => w.version,
      render: (w) => (
        <span className="font-mono text-xs text-slate-700">v{w.version}</span>
      ),
    },
    {
      key: 'installations',
      header: 'Installs',
      sortable: true,
      sortValue: (w) => w.installations,
      render: (w) => (
        <span className="font-mono text-xs text-slate-700">{w.installations}</span>
      ),
    },
    {
      key: 'totalExecutions',
      header: 'Executions',
      sortable: true,
      sortValue: (w) => w.totalExecutions,
      render: (w) => (
        <span className="font-mono text-xs text-slate-700">{w.totalExecutions}</span>
      ),
    },
    {
      key: 'successRate',
      header: 'Success Rate',
      sortable: true,
      sortValue: (w) => w.successRate,
      render: (w) => (
        <span
          className={`font-mono text-xs font-semibold ${
            w.successRate >= 90
              ? 'text-emerald-700'
              : w.successRate >= 75
                ? 'text-amber-700'
                : 'text-rose-700'
          }`}
        >
          {w.successRate}%
        </span>
      ),
    },
    {
      key: 'publicationStatus',
      header: 'Status',
      sortable: true,
      sortValue: (w) => w.publicationStatus,
      render: (w) => <StatusBadge status={w.publicationStatus} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (w) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setInspectWf(w)}
            title="View Stats & Versions"
            aria-label={`Inspect ${w.name}`}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <Eye className="h-4 w-4" />
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => openEditModal(w)}
              title="Edit Metadata"
              aria-label={`Edit ${w.name}`}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Edit3 className="h-4 w-4" />
            </button>
          )}
          {canManage && (
            <>
              {w.publicationStatus === 'published' ? (
                <button
                  type="button"
                  onClick={() =>
                    setToggleTarget({ wf: w, nextStatus: 'unpublished' })
                  }
                  title="Unpublish Workflow"
                  aria-label={`Unpublish ${w.name}`}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                >
                  <EyeOff className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setToggleTarget({ wf: w, nextStatus: 'published' })
                  }
                  title="Publish Workflow"
                  aria-label={`Publish ${w.name}`}
                  className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                </button>
              )}
              {w.publicationStatus !== 'disabled' && (
                <button
                  type="button"
                  onClick={() => {
                    setDisableTarget(w);
                    setDisableReason('');
                    setActionError(null);
                  }}
                  title="Disable Unsafe Workflow"
                  aria-label={`Disable ${w.name}`}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Ban className="h-4 w-4" />
                </button>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  if (loading) return <LoadingState label="Loading platform workflow catalog..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadWorkflows()} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workflow Management"
        description="Govern platform-wide workflow templates, versions, installations, and publication safety. Runtime-agnostic and compatible with future Rings packaging."
        badge={
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
            {workflows.length} templates
          </span>
        }
        actions={
          canCreate && (
            <PrimaryButton
              size="sm"
              onClick={openPublishModal}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Publish Template
            </PrimaryButton>
          )
        }
      />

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

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle lg:flex-row lg:items-center lg:justify-between">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search workflow templates, authors, or categories..."
          className="w-full lg:max-w-sm"
        />
        <div className="flex flex-wrap items-center gap-3">
          <FilterDropdown
            label="Category"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={[
              { value: 'all', label: 'All Categories' },
              ...WORKFLOW_CATEGORIES.map((c) => ({ value: c, label: c })),
            ]}
          />
          <FilterDropdown
            label="Publication"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'published', label: 'Published' },
              { value: 'unpublished', label: 'Unpublished' },
              { value: 'disabled', label: 'Disabled' },
              { value: 'draft', label: 'Draft' },
            ]}
          />
        </div>
      </div>

      <DataTable
        data={filteredWorkflows}
        columns={columns}
        rowKey={(w) => w.id}
        initialSortKey="installations"
        initialSortDir="desc"
        emptyState={
          <EmptyState
            icon={<WorkflowIcon className="h-5 w-5" />}
            title="No workflows match"
            description="Adjust your search query or filters to inspect platform templates."
          />
        }
      />

      {/* Inspect Workflow & Version History Modal */}
      <Modal
        isOpen={Boolean(inspectWf)}
        onClose={() => setInspectWf(null)}
        title={inspectWf?.name ?? 'Workflow Details'}
        subtitle={
          inspectWf
            ? `${inspectWf.category} • Version ${inspectWf.version}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {inspectWf && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={inspectWf.publicationStatus} />
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                Permission Tier: {inspectWf.permissionTier}
              </span>
              {inspectWf.ringsPackageId && (
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-mono text-[11px] text-indigo-700">
                  Rings Ref: {inspectWf.ringsPackageId}
                </span>
              )}
            </div>

            {inspectWf.disableReason && (
              <AlertBanner variant="error" title="Disabled Reason">
                {inspectWf.disableReason}
              </AlertBanner>
            )}

            <p className="text-sm leading-relaxed text-slate-600">
              {inspectWf.description}
            </p>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Installations</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                  {inspectWf.installations}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Total Executions</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                  {inspectWf.totalExecutions}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Success Rate</p>
                <p className="mt-1 font-mono text-lg font-bold text-emerald-700">
                  {inspectWf.successRate}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Workflow Steps</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                  {inspectWf.stepsCount}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <History className="h-3.5 w-3.5" />
                Version History
              </h3>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {inspectWf.versionHistory.map((v) => (
                  <li key={`${v.version}-${v.publishedAt}`} className="px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        v{v.version}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {v.publishedBy} • {formatDateTime(v.publishedAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{v.changelog}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>

      {/* Publish / Edit Workflow Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingWf ? 'Edit Workflow Metadata' : 'Publish Workflow Template'}
        subtitle="Template metadata remains independent of runtime execution adapters"
      >
        <form onSubmit={handleSaveForm} className="space-y-4">
          <FormInput
            label="Workflow Name"
            value={wfName}
            onChange={(e) => setWfName(e.target.value)}
            placeholder="e.g., Lab Report Integrity Verifier"
            required
          />

          <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">Description</span>
            <textarea
              rows={3}
              value={wfDesc}
              onChange={(e) => setWfDesc(e.target.value)}
              placeholder="Describe what the template automates and what approval gates apply..."
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              required
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="block text-sm font-medium text-slate-700">Category</span>
              <select
                value={wfCategory}
                onChange={(e) => setWfCategory(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                {WORKFLOW_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="block text-sm font-medium text-slate-700">
                Permission Tier
              </span>
              <select
                value={wfTier}
                onChange={(e) => setWfTier(e.target.value as PermissionTier)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="read-only">Read-Only</option>
                <option value="approval-gated">Approval-Gated</option>
                <option value="sandboxed">Sandboxed</option>
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormInput
              label="Version"
              value={wfVersion}
              onChange={(e) => setWfVersion(e.target.value)}
              placeholder="1.0.0"
              required
            />
            {!editingWf && (
              <FormInput
                label="Planned Steps"
                type="number"
                min={1}
                max={20}
                value={String(wfStepsCount)}
                onChange={(e) => setWfStepsCount(Number(e.target.value) || 1)}
              />
            )}
          </div>

          {editingWf && wfVersion.trim() !== editingWf.version && (
            <FormInput
              label="Version Changelog"
              value={wfChangelog}
              onChange={(e) => setWfChangelog(e.target.value)}
              placeholder="Describe changes in this version..."
            />
          )}

          <FormInput
            label="Future Rings Package Identifier (Optional)"
            value={wfRingsId}
            onChange={(e) => setWfRingsId(e.target.value)}
            placeholder="e.g., rings.pkg.custom-template"
            hint="Optional metadata pointer reserved for future Rings runtime integration."
          />

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <SecondaryButton size="sm" onClick={() => setFormOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={savingForm}>
              {editingWf ? 'Save Metadata' : 'Publish Template'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Publish / Unpublish Confirmation */}
      <ConfirmationDialog
        isOpen={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={() => void handleConfirmToggle()}
        variant={toggleTarget?.nextStatus === 'published' ? 'primary' : 'danger'}
        isLoading={updatingStatus}
        title={
          toggleTarget?.nextStatus === 'published'
            ? 'Publish Workflow Template'
            : 'Unpublish Workflow Template'
        }
        description={
          toggleTarget?.nextStatus === 'published'
            ? `Publish "${toggleTarget.wf.name}" to make it discoverable in the User Portal Workflow Library?`
            : `Unpublish "${toggleTarget?.wf.name}"? Existing installations stay intact, but new users won't see it in the library.`
        }
        confirmLabel={
          toggleTarget?.nextStatus === 'published' ? 'Publish' : 'Unpublish'
        }
      />

      {/* Disable Unsafe Workflow Modal */}
      <Modal
        isOpen={Boolean(disableTarget)}
        onClose={() => setDisableTarget(null)}
        title="Disable Problematic Workflow"
        subtitle={disableTarget?.name}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConfirmDisable} className="space-y-4">
          <AlertBanner variant="warning">
            Disabling a workflow prevents new executions across the platform until an
            administrator clears and republishes it.
          </AlertBanner>
          <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">
              Reason for Disabling
            </span>
            <textarea
              rows={3}
              value={disableReason}
              onChange={(e) => setDisableReason(e.target.value)}
              placeholder="Explain the safety, policy, or reliability issue..."
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              required
            />
          </label>
          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <SecondaryButton size="sm" onClick={() => setDisableTarget(null)}>
              Cancel
            </SecondaryButton>
            <button
              type="submit"
              disabled={updatingStatus}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-rose-600 px-3.5 text-sm font-medium text-white shadow-subtle hover:bg-rose-700 disabled:opacity-60"
            >
              {updatingStatus ? 'Disabling...' : 'Disable Workflow'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
