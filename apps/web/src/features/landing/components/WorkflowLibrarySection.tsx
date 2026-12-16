import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock, Layers, ShieldCheck } from 'lucide-react';
import { SAMPLE_WORKFLOW_TEMPLATES } from '@/constants/landingContent';
import type { WorkflowAudience } from '@/types/workflow';
import { useAuth } from '@/hooks/useAuth';

type FilterTab = 'all' | 'student' | 'developer';

export function WorkflowLibrarySection() {
  const [filter, setFilter] = useState<FilterTab>('all');
  const { isAuthenticated, user } = useAuth();

  const visibleTemplates = SAMPLE_WORKFLOW_TEMPLATES.filter((tpl) => {
    if (filter === 'all') return true;
    return tpl.audience === filter || tpl.audience === 'all';
  });

  const getTemplateActionTarget = (slug: string): string => {
    if (isAuthenticated) {
      return user?.onboardingCompleted ? '/dashboard' : '/onboarding';
    }
    return `/register?template=${encodeURIComponent(slug)}`;
  };

  return (
    <section
      id="workflow-library"
      className="border-b border-slate-200/80 bg-white py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
              Workflow Library
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Pre-built workflow templates ready to customize
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              Install curated workflows and tailor them using natural-language task
              instructions—no visual node wiring required.
            </p>
          </div>

          <div
            className="inline-flex self-start rounded-xl border border-slate-200 bg-slate-50 p-1"
            role="tablist"
            aria-label="Filter workflow templates"
          >
            {(
              [
                { id: 'all', label: 'All Workflows' },
                { id: 'student', label: 'Students' },
                { id: 'developer', label: 'Developers' },
              ] as Array<{ id: FilterTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={[
                  'rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm',
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-subtle'
                    : 'text-slate-600 hover:text-slate-900',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {visibleTemplates.map((template) => {
            const audienceLabel: Record<WorkflowAudience, string> = {
              student: 'Student',
              developer: 'Developer',
              all: 'Student & Dev',
            };

            return (
              <article
                key={template.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle transition-all hover:border-indigo-200 hover:shadow-card"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                      {template.category}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                      {template.permissionTier === 'read-only'
                        ? 'Read-Only'
                        : 'Approval-Gated'}
                    </span>
                  </div>

                  <h3 className="mt-4 text-lg font-semibold text-slate-900">
                    {template.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {template.summary}
                  </p>

                  <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Sample Instruction
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                      “{template.sampleInstruction}”
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5" />
                      {template.stepsCount} steps
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      Saves {template.estimatedTimeSaved}
                    </span>
                    <span className="hidden sm:inline text-slate-400">
                      {audienceLabel[template.audience]}
                    </span>
                  </div>

                  <Link
                    to={getTemplateActionTarget(template.slug)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 transition-colors hover:text-indigo-900"
                  >
                    Use Template
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
