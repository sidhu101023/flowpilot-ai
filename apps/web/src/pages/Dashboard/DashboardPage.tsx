import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  Clock,
  Layers,
  LogOut,
  Settings2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { SAMPLE_WORKFLOW_TEMPLATES } from '@/constants/landingContent';
import {
  AI_EXECUTION_LOCATIONS,
  PROFESSIONAL_ROLE_OPTIONS,
  WORKFLOW_INTEREST_OPTIONS,
} from '@/constants/onboardingOptions';
import { useAuth } from '@/hooks/useAuth';
import { loadOnboardingDraft } from '@/services/api/onboardingService';

export function DashboardPage() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const onboarding = loadOnboardingDraft(user?.fullName ?? '').data;

  const roleTitle =
    PROFESSIONAL_ROLE_OPTIONS.find((r) => r.id === onboarding.professionalRole)?.title ??
    'Developer / Student';

  const aiModeTitle =
    AI_EXECUTION_LOCATIONS.find((l) => l.id === onboarding.aiExecutionLocation)?.title ??
    'Hybrid (Recommended)';

  const interestTitles = onboarding.interests
    .map((id) => WORKFLOW_INTEREST_OPTIONS.find((opt) => opt.id === id)?.title)
    .filter((label): label is string => Boolean(label));

  const handleSignOut = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top workspace header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <BrandLogo to="/" />
            <span className="hidden rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 sm:inline-flex">
              Workspace Preview
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Link to="/onboarding">
              <SecondaryButton
                size="sm"
                leftIcon={<Settings2 className="h-3.5 w-3.5" />}
              >
                <span className="hidden sm:inline">Edit Preferences</span>
                <span className="sm:hidden">Setup</span>
              </SecondaryButton>
            </Link>
            <PrimaryButton
              size="sm"
              onClick={handleSignOut}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
            >
              Sign Out
            </PrimaryButton>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <AlertBanner
          variant="info"
          title="Phase 1 Complete — Workspace Dashboard Placeholder"
        >
          You are viewing the Phase 1 temporary workspace placeholder. Workflow
          installation, FastAPI execution APIs, approval queues, and live Rings agent
          monitoring arrive in Phase 2.
        </AlertBanner>

        {/* Welcome & Profile Summary */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle sm:p-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="flex items-center gap-4">
              {user?.avatarDataUrl || onboarding.avatarDataUrl ? (
                <img
                  src={user?.avatarDataUrl || onboarding.avatarDataUrl}
                  alt={user?.fullName ?? 'Profile'}
                  className="h-14 w-14 rounded-full border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-lg font-semibold text-white">
                  {(user?.fullName || 'FP').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                    Welcome, {user?.fullName || 'FlowPilot User'}
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Onboarded
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {user?.email} • {roleTitle} • {aiModeTitle}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link to="/">
                <SecondaryButton size="sm">View Public Site</SecondaryButton>
              </Link>
              <Link to="/onboarding">
                <PrimaryButton size="sm" leftIcon={<Sparkles className="h-4 w-4" />}>
                  Revisit Onboarding
                </PrimaryButton>
              </Link>
            </div>
          </div>

          {interestTitles.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Your Workflow Focus Areas
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {interestTitles.map((title) => (
                  <span
                    key={title}
                    className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1 text-xs font-medium text-indigo-800"
                  >
                    {title}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Placeholder KPI / Phase 2 readiness grid */}
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Recommended Templates</span>
              <Layers className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {SAMPLE_WORKFLOW_TEMPLATES.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Ready to install in Phase 2 Marketplace
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Safety Mode</span>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-lg font-bold text-slate-900">
              {onboarding.executionPreferences.requireApprovalForSensitiveActions
                ? 'Approval-Gated'
                : 'Standard'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Plan preview:{' '}
              {onboarding.executionPreferences.previewExecutionPlanBeforeRun
                ? 'Enabled'
                : 'Optional'}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Execution Activity Logs</span>
              <Activity className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-lg font-bold text-slate-900">0 Runs Yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Live agent runs unlock with FastAPI backend
            </p>
          </div>
        </section>

        {/* Recommended Templates Preview */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Suggested Workflow Templates
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Preview of curated workflows matched to your workspace preferences.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
              Phase 2 Marketplace Preview
            </span>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {SAMPLE_WORKFLOW_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-indigo-700">
                      {tpl.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Clock className="h-3 w-3" />
                      {tpl.estimatedTimeSaved}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-slate-900">
                    {tpl.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {tpl.summary}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-3 text-[11px] text-slate-500">
                  <span className="font-mono">{tpl.ringsPackageId}</span>
                  <span className="font-medium text-slate-700">
                    {tpl.stepsCount} steps
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
