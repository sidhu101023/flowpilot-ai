import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, LayoutGrid, List, PlusCircle, Workflow } from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { ConfirmationDialog } from '@/components/portal/ConfirmationDialog';
import { EditWorkflowModal } from '@/components/portal/EditWorkflowModal';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { FilterDropdown } from '@/components/portal/FilterDropdown';
import { LoadingState } from '@/components/portal/LoadingState';
import { RunWorkflowModal } from '@/components/portal/RunWorkflowModal';
import { SearchBar } from '@/components/portal/SearchBar';
import { WorkflowCard } from '@/components/portal/WorkflowCard';
import { WorkflowTable } from '@/components/portal/WorkflowTable';
import { usePortalMeta } from '@/app/providers/PortalContext';
import { settingsService } from '@/services/api/settingsService';
import { workflowService } from '@/services/api/workflowService';
import type { UserWorkflow } from '@/types/workflow';
import { triggerFileDownload } from '@/utils/formatters';

type SortOption = 'updated_desc' | 'name_asc' | 'runs_desc' | 'executed_desc';

export function MyWorkflowsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshPortalMeta } = usePortalMeta();

  const [workflows, setWorkflows] = useState<UserWorkflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? 'all');
  const [sortBy, setSortBy] = useState<SortOption>('updated_desc');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [runTarget, setRunTarget] = useState<UserWorkflow | null>(null);
  const [editTarget, setEditTarget] = useState<UserWorkflow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserWorkflow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadWorkflows = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, settings] = await Promise.all([
        workflowService.listMyWorkflows(),
        settingsService.getSettings().catch(() => null),
      ]);
      setWorkflows(list);
      if (settings?.preferences.defaultWorkflowView) {
        setViewMode(settings.preferences.defaultWorkflowView);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workflows.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkflows();
  }, [loadWorkflows]);

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    if (paramStatus) {
      setStatusFilter(paramStatus);
    }
  }, [searchParams]);

  const categories = useMemo(
    () => Array.from(new Set(workflows.map((w) => w.category))),
    [workflows]
  );

  const filteredWorkflows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = workflows.filter((wf) => {
      if (categoryFilter !== 'all' && wf.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && wf.status !== statusFilter) return false;
      if (q) {
        return (
          wf.name.toLowerCase().includes(q) ||
          wf.description.toLowerCase().includes(q) ||
          wf.category.toLowerCase().includes(q)
        );
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (sortBy === 'runs_desc') return b.executionCount - a.executionCount;
      if (sortBy === 'executed_desc') {
        return (b.lastExecutedAt ?? '').localeCompare(a.lastExecutedAt ?? '');
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });

    return list;
  }, [workflows, search, categoryFilter, statusFilter, sortBy]);

  const handleDuplicate = async (wf: UserWorkflow) => {
    try {
      const copy = await workflowService.duplicateWorkflow(wf.id);
      setWorkflows((prev) => [copy, ...prev]);
      setActionNotice(`Duplicated "${wf.name}" as "${copy.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to duplicate workflow.');
    }
  };

  const handleExport = async (wf: UserWorkflow) => {
    try {
      const { filename, content } = await workflowService.exportWorkflowJson(wf.id);
      triggerFileDownload(filename, content, 'application/json');
      setActionNotice(`Exported "${wf.name}" to ${filename}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export workflow.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await workflowService.deleteWorkflow(deleteTarget.id);
      setWorkflows((prev) => prev.filter((w) => w.id !== deleteTarget.id));
      setActionNotice(`Deleted workflow "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete workflow.');
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) return <LoadingState label="Loading your workflows..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadWorkflows()} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            My Workflows
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage, configure, run, and export workflows installed in your workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/dashboard/library">
            <SecondaryButton size="sm" leftIcon={<BookOpen className="h-4 w-4" />}>
              Explore Library
            </SecondaryButton>
          </Link>
          <Link to="/dashboard/workflows/create">
            <PrimaryButton size="sm" leftIcon={<PlusCircle className="h-4 w-4" />}>
              Create Workflow
            </PrimaryButton>
          </Link>
        </div>
      </div>

      {actionNotice && (
        <AlertBanner variant="success">{actionNotice}</AlertBanner>
      )}

      {/* Search, Filters, Sorting, View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search workflows..."
            className="min-w-[200px] flex-1 max-w-sm"
            ariaLabel="Search my workflows"
          />
          <FilterDropdown
            label="Category"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={[
              { value: 'all', label: 'All Categories' },
              ...categories.map((c) => ({ value: c, label: c })),
            ]}
          />
          <FilterDropdown
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'active', label: 'Active' },
              { value: 'paused', label: 'Paused' },
              { value: 'draft', label: 'Draft' },
              { value: 'archived', label: 'Archived' },
            ]}
          />
          <FilterDropdown
            label="Sort"
            value={sortBy}
            onChange={(val) => setSortBy(val as SortOption)}
            options={[
              { value: 'updated_desc', label: 'Recently Updated' },
              { value: 'executed_desc', label: 'Last Executed' },
              { value: 'runs_desc', label: 'Most Executions' },
              { value: 'name_asc', label: 'Name (A–Z)' },
            ]}
          />
        </div>

        <div
          className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1"
          role="group"
          aria-label="Workflow view toggle"
        >
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-pressed={viewMode === 'grid'}
            aria-label="Grid view"
            className={`rounded-lg p-1.5 transition-colors ${
              viewMode === 'grid'
                ? 'bg-white text-slate-900 shadow-subtle'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-pressed={viewMode === 'list'}
            aria-label="List view"
            className={`rounded-lg p-1.5 transition-colors ${
              viewMode === 'list'
                ? 'bg-white text-slate-900 shadow-subtle'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Workflows Content */}
      {workflows.length === 0 ? (
        <EmptyState
          icon={<Workflow className="h-5 w-5" />}
          title="No workflows yet"
          description="Create a workflow using natural language or install a vetted template from the Workflow Library."
          action={
            <Link to="/dashboard/workflows/create">
              <PrimaryButton size="sm">Create Workflow</PrimaryButton>
            </Link>
          }
          secondaryAction={
            <Link to="/dashboard/library">
              <SecondaryButton size="sm">Explore Library</SecondaryButton>
            </Link>
          }
        />
      ) : filteredWorkflows.length === 0 ? (
        <EmptyState
          icon={<Workflow className="h-5 w-5" />}
          title="No workflows match your filters"
          description="Adjust your search query, category, or status filter."
          action={
            <SecondaryButton
              size="sm"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setStatusFilter('all');
              }}
            >
              Clear Filters
            </SecondaryButton>
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredWorkflows.map((wf) => (
            <WorkflowCard
              key={wf.id}
              workflow={wf}
              onOpenDetails={(item) => navigate(`/dashboard/workflows/${item.id}`)}
              onExecute={(item) => setRunTarget(item)}
              onEdit={(item) => setEditTarget(item)}
              onDuplicate={(item) => void handleDuplicate(item)}
              onExport={(item) => void handleExport(item)}
              onDelete={(item) => setDeleteTarget(item)}
            />
          ))}
        </div>
      ) : (
        <WorkflowTable
          workflows={filteredWorkflows}
          onOpenDetails={(item) => navigate(`/dashboard/workflows/${item.id}`)}
          onExecute={(item) => setRunTarget(item)}
          onEdit={(item) => setEditTarget(item)}
          onDuplicate={(item) => void handleDuplicate(item)}
          onExport={(item) => void handleExport(item)}
          onDelete={(item) => setDeleteTarget(item)}
        />
      )}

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

      <EditWorkflowModal
        workflow={editTarget}
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        onUpdated={(updated) => {
          setWorkflows((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item))
          );
          setActionNotice(`Saved configuration updates for "${updated.name}".`);
        }}
      />

      <ConfirmationDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
        title="Delete Workflow?"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ''}"? Past execution records will remain in History & Audit, but the workflow definition will be removed.`}
        confirmLabel="Delete Workflow"
      />
    </div>
  );
}
