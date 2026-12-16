import { Link } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Compass,
  FolderKanban,
  HelpCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';

const LIFECYCLE_STEPS = [
  'Template Selection',
  'Configuration',
  'AI Planning',
  'Permission Preview',
  'User Approval',
  'Execution',
  'Completion',
  'Audit Log',
];

export function HelpSupportPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Help &amp; Support
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Learn how FlowPilot AI plans, gates, adapts, and audits your desktop workflows.
          </p>
        </div>

        <div className="flex gap-2.5">
          <Link to="/dashboard/library">
            <SecondaryButton size="sm" leftIcon={<BookOpen className="h-4 w-4" />}>
              Workflow Library
            </SecondaryButton>
          </Link>
          <Link to="/dashboard/workflows/create">
            <PrimaryButton size="sm" leftIcon={<Sparkles className="h-4 w-4" />}>
              Create Workflow
            </PrimaryButton>
          </Link>
        </div>
      </div>

      {/* Lifecycle */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle">
        <h2 className="text-base font-semibold text-slate-900">
          FlowPilot AI Workflow Lifecycle
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Every workflow follows a predictable, human-supervised execution lifecycle.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {LIFECYCLE_STEPS.map((step, i) => (
            <span key={step} className="inline-flex items-center gap-2">
              <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800">
                {i + 1}. {step}
              </span>
              {i < LIFECYCLE_STEPS.length - 1 && (
                <span className="text-xs text-slate-400">→</span>
              )}
            </span>
          ))}
        </div>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Permission &amp; Approval Gates
            </h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Sensitive operations such as modifying workspace folders, overwriting docs,
            or deleting stale files always pause in Execution Monitor. Rejecting an
            approval prevents the action from executing and logs the block in History &amp;
            Audit.
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
          <div className="flex items-center gap-2.5">
            <Compass className="h-5 w-5 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Adaptive Execution &amp; Recovery
            </h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Configure each workflow&apos;s adaptation policy in Workflow Details to choose
            how the agent responds to missing files, varying folder layouts, or changed
            input formats.
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
          <div className="flex items-center gap-2.5">
            <FolderKanban className="h-5 w-5 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Sandbox vs. Rings Runtime
            </h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            In Phase 1/Demo mode, Files &amp; Workspace operates inside a browser-scoped
            sandbox so you can test workflows safely without touching OS files. Real
            local execution activates once connected to the FastAPI + Rings backend.
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
          <div className="flex items-center gap-2.5">
            <Activity className="h-5 w-5 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Monitoring &amp; Immutable Audit Logs
            </h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Use Execution Monitor to inspect live step timelines and plain-language logs,
            and download tamper-resistant JSON audit logs from History &amp; Audit.
          </p>
        </article>
      </div>

      <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-subtle">
        <HelpCircle className="h-4 w-4 text-blue-600 shrink-0" />
        <span>
          Need to revisit your initial preferences? You can update your profile, AI
          providers, and safety defaults anytime in{' '}
          <Link to="/dashboard/settings" className="font-semibold text-blue-600 hover:underline">
            Settings
          </Link>
          .
        </span>
      </div>
    </div>
  );
}
