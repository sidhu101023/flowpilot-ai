import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, BookOpen, Clock, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { FilterDropdown } from '@/components/portal/FilterDropdown';
import { LoadingState } from '@/components/portal/LoadingState';
import { PermissionPreview } from '@/components/portal/PermissionPreview';
import { SearchBar } from '@/components/portal/SearchBar';
import { workflowService } from '@/services/api/workflowService';
import type { MarketplaceTemplate } from '@/types/workflow';

export function WorkflowLibraryPage() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<MarketplaceTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [audienceFilter, setAudienceFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [previewTemplate, setPreviewTemplate] = useState<MarketplaceTemplate | null>(null);

  const loadTemplates = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await workflowService.listTemplates();
      setTemplates(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workflow templates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTemplates();
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(templates.map((t) => t.category))),
    [templates]
  );

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (audienceFilter !== 'all' && tpl.audience !== audienceFilter && tpl.audience !== 'all') {
        return false;
      }
      if (categoryFilter !== 'all' && tpl.category !== categoryFilter) {
        return false;
      }
      if (q) {
        return (
          tpl.title.toLowerCase().includes(q) ||
          tpl.summary.toLowerCase().includes(q) ||
          tpl.tags.some((tag) => tag.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [templates, search, audienceFilter, categoryFilter]);

  if (loading) return <LoadingState label="Loading Workflow Library..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadTemplates()} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Workflow Library
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse curated, safety-checked workflow templates and customize them for your workspace.
          </p>
        </div>
        <Link to="/dashboard/workflows/create?mode=ai">
          <PrimaryButton leftIcon={<Sparkles className="h-4 w-4" />}>
            Describe with AI
          </PrimaryButton>
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search templates by name, tag, or task..."
          className="min-w-[220px] flex-1"
          ariaLabel="Search workflow templates"
        />
        <FilterDropdown
          label="Audience"
          value={audienceFilter}
          onChange={setAudienceFilter}
          options={[
            { value: 'all', label: 'All Audiences' },
            { value: 'student', label: 'Students' },
            { value: 'developer', label: 'Developers' },
          ]}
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
      </div>

      {/* Templates Grid */}
      {filteredTemplates.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No matching templates"
          description="Try clearing your filters or describe a custom workflow with AI."
          action={
            <SecondaryButton
              size="sm"
              onClick={() => {
                setSearch('');
                setAudienceFilter('all');
                setCategoryFilter('all');
              }}
            >
              Reset Filters
            </SecondaryButton>
          }
          secondaryAction={
            <Link to="/dashboard/workflows/create?mode=ai">
              <PrimaryButton size="sm">Create with AI</PrimaryButton>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filteredTemplates.map((tpl) => (
            <article
              key={tpl.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle transition-all hover:border-blue-200 hover:shadow-card"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                    {tpl.category}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                    {tpl.permissionTier === 'read-only'
                      ? 'Read-Only'
                      : 'Approval-Gated'}
                  </span>
                </div>

                <h2 className="mt-3.5 text-lg font-semibold text-slate-900">
                  {tpl.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {tpl.summary}
                </p>

                <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Sample Instruction
                  </p>
                  <p className="mt-1 text-xs text-slate-700">“{tpl.sampleInstruction}”</p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="flex items-center gap-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Layers className="h-3.5 w-3.5" />
                    {tpl.steps.length} steps
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {tpl.estimatedTimeSaved}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <SecondaryButton
                    size="sm"
                    onClick={() => setPreviewTemplate(tpl)}
                  >
                    Inspect Steps
                  </SecondaryButton>
                  <PrimaryButton
                    size="sm"
                    onClick={() =>
                      navigate(`/dashboard/workflows/create?template=${encodeURIComponent(tpl.id)}`)
                    }
                    rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                  >
                    Use Template
                  </PrimaryButton>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Template Preview Modal */}
      <Modal
        isOpen={Boolean(previewTemplate)}
        onClose={() => setPreviewTemplate(null)}
        title={previewTemplate?.title ?? ''}
        subtitle={previewTemplate?.category}
        maxWidthClass="max-w-2xl"
      >
        {previewTemplate && (
          <div className="space-y-5">
            <p className="text-sm leading-relaxed text-slate-600">
              {previewTemplate.description}
            </p>

            <div>
              <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Execution Steps ({previewTemplate.steps.length})
              </h4>
              <ol className="space-y-2">
                {previewTemplate.steps.map((step) => (
                  <li
                    key={step.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
                      {step.order}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {step.title}
                        </span>
                        {step.requiresApproval && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            Requires Approval
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{step.description}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <PermissionPreview permissions={previewTemplate.permissions} compact />

            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
              <SecondaryButton size="sm" onClick={() => setPreviewTemplate(null)}>
                Close
              </SecondaryButton>
              <PrimaryButton
                size="sm"
                onClick={() => {
                  const id = previewTemplate.id;
                  setPreviewTemplate(null);
                  navigate(`/dashboard/workflows/create?template=${encodeURIComponent(id)}`);
                }}
              >
                Use This Template
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
