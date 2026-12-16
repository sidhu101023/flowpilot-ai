import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  FolderOpen,
  Layers,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { LoadingState } from '@/components/portal/LoadingState';
import { PermissionPreview } from '@/components/portal/PermissionPreview';
import { WORKFLOW_CATEGORIES } from '@/services/mock/portalMockData';
import { workflowService } from '@/services/api/workflowService';
import { workspaceService } from '@/services/api/workspaceService';
import type {
  AiWorkflowPlanResponse,
  MarketplaceTemplate,
  WorkflowStepConfig,
} from '@/types/workflow';
import type { WorkspaceItem } from '@/types/workspace';

type CreationMethod = 'template' | 'ai';

const EXAMPLE_PROMPTS = [
  'Every Friday, collect my project files, organize them into folders, generate a weekly report and save it as a PDF.',
  'Scan my /workspace/Inbox folder for lecture notes and summarize key exam topics into /workspace/Reports/study-guide.md.',
  'Audit /workspace/Drafts for stale files older than 30 days and request approval before deleting duplicates.',
];

export function CreateWorkflowPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTemplateId = searchParams.get('template');
  const initialModeParam = searchParams.get('mode');
  const [method, setMethod] = useState<CreationMethod>(
    initialModeParam === 'ai' && !initialTemplateId ? 'ai' : 'template'
  );

  // Shared workspace items for resource picking
  const [workspaceItems, setWorkspaceItems] = useState<WorkspaceItem[]>([]);
  const [templates, setTemplates] = useState<MarketplaceTemplate[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);

  // Method A: Template state
  const [selectedTemplate, setSelectedTemplate] = useState<MarketplaceTemplate | null>(null);
  const [customizingTemplate, setCustomizingTemplate] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDescription, setTplDescription] = useState('');
  const [tplCategory, setTplCategory] = useState<string>(WORKFLOW_CATEGORIES[0]);
  const [tplSchedule, setTplSchedule] = useState('');
  const [tplDefaultInputs, setTplDefaultInputs] = useState<Record<string, string>>({});
  const [tplSteps, setTplSteps] = useState<WorkflowStepConfig[]>([]);

  // Method B: AI Natural Language state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiCategory, setAiCategory] = useState<string>(WORKFLOW_CATEGORIES[1]);
  const [selectedResourcePaths, setSelectedResourcePaths] = useState<string[]>([]);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [aiPlan, setAiPlan] = useState<AiWorkflowPlanResponse | null>(null);
  const [aiDraftName, setAiDraftName] = useState('');
  const [aiDraftDescription, setAiDraftDescription] = useState('');
  const [aiDraftSchedule, setAiDraftSchedule] = useState('');
  const [aiDraftSteps, setAiDraftSteps] = useState<WorkflowStepConfig[]>([]);

  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const hydrateTemplateForm = (tpl: MarketplaceTemplate) => {
    setSelectedTemplate(tpl);
    setTplName(tpl.title);
    setTplDescription(tpl.description);
    setTplCategory(tpl.category);
    setTplSchedule('');
    setTplDefaultInputs({ ...tpl.defaultInputs });
    setTplSteps(tpl.steps.map((s) => ({ ...s })));
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoadingInit(true);
      try {
        const [tplList, wsItems] = await Promise.all([
          workflowService.listTemplates(),
          workspaceService.listAllItems(),
        ]);
        if (!active) return;
        setTemplates(tplList);
        setWorkspaceItems(wsItems);

        if (initialTemplateId) {
          const matched = tplList.find(
            (t) => t.id === initialTemplateId || t.slug === initialTemplateId
          );
          if (matched) {
            setMethod('template');
            hydrateTemplateForm(matched);
            setCustomizingTemplate(true);
          }
        }
      } finally {
        if (active) setLoadingInit(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [initialTemplateId]);

  const handleSaveTemplateWorkflow = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTemplate) return;
    setFormError(null);

    if (!tplName.trim()) {
      setFormError('Workflow name is required.');
      return;
    }

    setIsSaving(true);
    try {
      const created = await workflowService.createWorkflow({
        name: tplName,
        description: tplDescription,
        category: tplCategory,
        sourceType: 'template',
        templateId: selectedTemplate.id,
        scheduleLabel: tplSchedule.trim() || undefined,
        steps: tplSteps,
        permissions: selectedTemplate.permissions,
        inputSchema: selectedTemplate.inputSchema,
        defaultInputs: tplDefaultInputs,
      });
      navigate(`/dashboard/workflows/${created.id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save workflow.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleGenerateAiPlan = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (aiPrompt.trim().length < 12) {
      setFormError('Please describe your workflow goal in at least 12 characters.');
      return;
    }

    setIsGeneratingPlan(true);
    try {
      const plan = await workflowService.generateAiPlan({
        prompt: aiPrompt,
        category: aiCategory,
        selectedResourcePaths,
      });
      setAiPlan(plan);
      setAiDraftName(plan.proposedName);
      setAiDraftDescription(plan.proposedDescription);
      setAiDraftSchedule(plan.scheduleLabel ?? '');
      setAiDraftSteps(plan.steps.map((s) => ({ ...s })));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'AI plan generation failed.');
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const handleSaveAiWorkflow = async () => {
    if (!aiPlan) return;
    setFormError(null);
    if (!aiDraftName.trim()) {
      setFormError('Please provide a name for your workflow.');
      return;
    }
    if (aiDraftSteps.length === 0) {
      setFormError('A workflow must contain at least one step.');
      return;
    }

    setIsSaving(true);
    try {
      const created = await workflowService.createWorkflow({
        name: aiDraftName,
        description: aiDraftDescription,
        category: aiCategory,
        sourceType: 'ai_generated',
        naturalLanguagePrompt: aiPrompt.trim(),
        scheduleLabel: aiDraftSchedule.trim() || undefined,
        isDemoPlan: aiPlan.isDemoFallback,
        steps: aiDraftSteps.map((s, idx) => ({ ...s, order: idx + 1 })),
        permissions: aiPlan.permissions,
        inputSchema: aiPlan.inputSchema,
        defaultInputs: aiPlan.defaultInputs,
      });
      navigate(`/dashboard/workflows/${created.id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save AI workflow.');
    } finally {
      setIsSaving(false);
    }
  };

  const addCustomAiStep = () => {
    setAiDraftSteps((prev) => [
      ...prev,
      {
        id: `ai-custom-${Date.now()}`,
        order: prev.length + 1,
        title: 'Custom Review Step',
        description: 'Describe what the agent should verify or output in this step.',
        actionType: 'transform',
        requiresApproval: false,
      },
    ]);
  };

  if (loadingInit) {
    return <LoadingState label="Preparing workflow builder..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Create Workflow
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Start from a vetted Marketplace template or describe what you want in natural language.
          </p>
        </div>

        {/* Mode Switcher */}
        <div
          className="inline-flex self-start rounded-xl border border-slate-200 bg-white p-1 shadow-subtle"
          role="tablist"
          aria-label="Workflow creation method"
        >
          <button
            type="button"
            role="tab"
            aria-selected={method === 'template'}
            onClick={() => {
              setMethod('template');
              setFormError(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              method === 'template'
                ? 'bg-navy-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="h-4 w-4" />
            Start from Template
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={method === 'ai'}
            onClick={() => {
              setMethod('ai');
              setFormError(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              method === 'ai'
                ? 'bg-navy-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            Describe with AI
          </button>
        </div>
      </div>

      {formError && <AlertBanner variant="error">{formError}</AlertBanner>}

      {/* METHOD A: START FROM TEMPLATE */}
      {method === 'template' && (
        <div className="space-y-6">
          {!customizingTemplate ? (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Template list */}
              <div className="space-y-3 lg:col-span-5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  1. Select a Template ({templates.length})
                </h2>
                {templates.map((tpl) => {
                  const isSelected = selectedTemplate?.id === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => hydrateTemplateForm(tpl)}
                      className={`w-full rounded-2xl border p-4 text-left transition-all ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-blue-700">
                          {tpl.category}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {tpl.steps.length} steps
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {tpl.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                        {tpl.summary}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Selected template detail preview */}
              <div className="lg:col-span-7">
                {selectedTemplate ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                          {selectedTemplate.category}
                        </span>
                        <h2 className="mt-2 text-lg font-bold text-slate-900">
                          {selectedTemplate.title}
                        </h2>
                        <p className="mt-1 text-sm text-slate-600">
                          {selectedTemplate.description}
                        </p>
                      </div>
                      <PrimaryButton
                        onClick={() => setCustomizingTemplate(true)}
                        leftIcon={<CheckCircle2 className="h-4 w-4" />}
                      >
                        Use Template
                      </PrimaryButton>
                    </div>

                    <div>
                      <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Included Steps
                      </h3>
                      <ol className="space-y-2">
                        {selectedTemplate.steps.map((step) => (
                          <li
                            key={step.id}
                            className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
                              {step.order}
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {step.title}
                              </p>
                              <p className="text-xs text-slate-600">{step.description}</p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <PermissionPreview permissions={selectedTemplate.permissions} compact />
                  </div>
                ) : (
                  <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                    <Layers className="h-8 w-8 text-slate-400" />
                    <h3 className="mt-3 text-base font-semibold text-slate-900">
                      Choose a template on the left
                    </h3>
                    <p className="mt-1 max-w-sm text-sm text-slate-500">
                      Preview its execution steps and permissions, then click Use Template
                      to customize it for your workspace.
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Template Customization Form */
            selectedTemplate && (
              <form
                onSubmit={handleSaveTemplateWorkflow}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <button
                      type="button"
                      onClick={() => setCustomizingTemplate(false)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back to template selection
                    </button>
                    <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                      Customize: {selectedTemplate.title}
                    </h2>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs text-slate-600">
                    v{selectedTemplate.version}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Workflow Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Category
                    </label>
                    <select
                      value={tplCategory}
                      onChange={(e) => setTplCategory(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    >
                      {WORKFLOW_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-700">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={tplDescription}
                      onChange={(e) => setTplDescription(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Schedule Label (optional)
                    </label>
                    <input
                      type="text"
                      value={tplSchedule}
                      onChange={(e) => setTplSchedule(e.target.value)}
                      placeholder="e.g., Every Friday at 5:00 PM"
                      className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                  </div>
                </div>

                {/* Default Inputs */}
                {selectedTemplate.inputSchema.length > 0 && (
                  <div className="space-y-3 border-t border-slate-100 pt-5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Default Input Configuration
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {selectedTemplate.inputSchema.map((field) => (
                        <div key={field.name}>
                          <label className="block text-xs font-medium text-slate-700">
                            {field.label}
                          </label>
                          {field.type === 'select' ? (
                            <select
                              value={tplDefaultInputs[field.name] ?? field.defaultValue ?? ''}
                              onChange={(e) =>
                                setTplDefaultInputs((prev) => ({
                                  ...prev,
                                  [field.name]: e.target.value,
                                }))
                              }
                              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                            >
                              {(field.options ?? []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={tplDefaultInputs[field.name] ?? ''}
                              onChange={(e) =>
                                setTplDefaultInputs((prev) => ({
                                  ...prev,
                                  [field.name]: e.target.value,
                                }))
                              }
                              className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Approval gate customization per step */}
                <div className="space-y-2.5 border-t border-slate-100 pt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Step Approval Safeguards
                  </h3>
                  <div className="space-y-2">
                    {tplSteps.map((step, idx) => (
                      <div
                        key={step.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-medium text-slate-900">
                            {step.order}. {step.title}
                          </p>
                          <p className="text-xs text-slate-500">{step.description}</p>
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={step.requiresApproval}
                            onChange={(e) =>
                              setTplSteps((prev) =>
                                prev.map((s, i) =>
                                  i === idx ? { ...s, requiresApproval: e.target.checked } : s
                                )
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          Require approval
                        </label>
                      </div>
                    ))}
                  </div>
                </div>

                <PermissionPreview permissions={selectedTemplate.permissions} compact />

                <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                  <SecondaryButton
                    type="button"
                    onClick={() => setCustomizingTemplate(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton
                    type="submit"
                    isLoading={isSaving}
                    loadingText="Saving workflow..."
                  >
                    Save to My Workflows
                  </PrimaryButton>
                </div>
              </form>
            )
          )}
        </div>
      )}

      {/* METHOD B: DESCRIBE WITH AI */}
      {method === 'ai' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateAiPlan}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-5"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                1. Describe what you want to automate
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Write a clear natural-language instruction. FlowPilot AI will propose an
                execution plan, required permissions, and safety checkpoints.
              </p>
            </div>

            <div>
              <label
                htmlFor="ai-prompt"
                className="block text-sm font-medium text-slate-700"
              >
                Workflow Instruction <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="ai-prompt"
                rows={4}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Every Friday, collect my project files, organize them into folders, generate a weekly report and save it as a PDF."
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {EXAMPLE_PROMPTS.map((example, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAiPrompt(example)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-[11px] text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                  >
                    Try example {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label
                  htmlFor="ai-category"
                  className="block text-sm font-medium text-slate-700"
                >
                  Workflow Category
                </label>
                <select
                  id="ai-category"
                  value={aiCategory}
                  onChange={(e) => setAiCategory(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                >
                  {WORKFLOW_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                  <FolderOpen className="h-4 w-4 text-slate-400" />
                  Relevant Workspace Resources (optional)
                </p>
                <div className="mt-1.5 max-h-32 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/40">
                  {workspaceItems.map((item) => (
                    <label
                      key={item.id}
                      className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-xs hover:bg-white"
                    >
                      <input
                        type="checkbox"
                        checked={selectedResourcePaths.includes(item.path)}
                        onChange={() =>
                          setSelectedResourcePaths((prev) =>
                            prev.includes(item.path)
                              ? prev.filter((p) => p !== item.path)
                              : [...prev, item.path]
                          )
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                      />
                      <span className="truncate font-mono text-[11px] text-slate-700">
                        {item.path}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <PrimaryButton
                type="submit"
                isLoading={isGeneratingPlan}
                loadingText="Generating proposed plan..."
                leftIcon={<Sparkles className="h-4 w-4" />}
              >
                Generate Proposed Plan
              </PrimaryButton>
            </div>
          </form>

          {/* Proposed AI Plan Review & Customization */}
          {aiPlan && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-6">
              {aiPlan.isDemoFallback && (
                <AlertBanner variant="info" title={`Demo Mode — ${aiPlan.providerLabel}`}>
                  The live AI planner backend is not connected in this environment. The
                  step-by-step plan below was generated by the deterministic frontend demo
                  planner so you can review, customize, and save your workflow structure.
                </AlertBanner>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    2. Review &amp; Customize Proposed Workflow Plan
                  </h2>
                  <p className="text-xs text-slate-500">
                    Edit step details, toggle approval checkpoints, and inspect permissions
                    before saving.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Safety Checked
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Workflow Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={aiDraftName}
                    onChange={(e) => setAiDraftName(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Detected Schedule (optional)
                  </label>
                  <input
                    type="text"
                    value={aiDraftSchedule}
                    onChange={(e) => setAiDraftSchedule(e.target.value)}
                    placeholder="e.g., Every Friday"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Workflow Summary
                  </label>
                  <textarea
                    rows={2}
                    value={aiDraftDescription}
                    onChange={(e) => setAiDraftDescription(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Editable Proposed Steps */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Proposed Execution Steps ({aiDraftSteps.length})
                  </h3>
                  <SecondaryButton
                    size="sm"
                    onClick={addCustomAiStep}
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Add Step
                  </SecondaryButton>
                </div>

                <div className="space-y-3">
                  {aiDraftSteps.map((step, index) => (
                    <div
                      key={step.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
                            {index + 1}
                          </span>
                          <input
                            type="text"
                            value={step.title}
                            onChange={(e) =>
                              setAiDraftSteps((prev) =>
                                prev.map((s, i) =>
                                  i === index ? { ...s, title: e.target.value } : s
                                )
                              )
                            }
                            aria-label={`Step ${index + 1} title`}
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-900"
                          />
                        </div>

                        <div className="flex items-center gap-3">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                            <input
                              type="checkbox"
                              checked={step.requiresApproval}
                              onChange={(e) =>
                                setAiDraftSteps((prev) =>
                                  prev.map((s, i) =>
                                    i === index
                                      ? { ...s, requiresApproval: e.target.checked }
                                      : s
                                  )
                                )
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                            />
                            Require Approval
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setAiDraftSteps((prev) => prev.filter((_, i) => i !== index))
                            }
                            aria-label={`Remove step ${index + 1}`}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={step.description}
                        onChange={(e) =>
                          setAiDraftSteps((prev) =>
                            prev.map((s, i) =>
                              i === index ? { ...s, description: e.target.value } : s
                            )
                          )
                        }
                        aria-label={`Step ${index + 1} description`}
                        className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <PermissionPreview permissions={aiPlan.permissions} compact />

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Adaptive Execution Safeguards
                </p>
                <ul className="mt-2 space-y-1 text-xs text-slate-600">
                  {aiPlan.adaptationNotes.map((note) => (
                    <li key={note}>• {note}</li>
                  ))}
                </ul>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <SecondaryButton onClick={() => setAiPlan(null)}>
                  Reset Plan
                </SecondaryButton>
                <PrimaryButton
                  onClick={handleSaveAiWorkflow}
                  isLoading={isSaving}
                  loadingText="Saving workflow..."
                >
                  Save Configured Workflow
                </PrimaryButton>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
