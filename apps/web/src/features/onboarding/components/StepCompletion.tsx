import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import {
  AI_EXECUTION_LOCATIONS,
  PROFESSIONAL_ROLE_OPTIONS,
  WORKFLOW_INTEREST_OPTIONS,
} from '@/constants/onboardingOptions';
import type { OnboardingData } from '@/types/onboarding';

interface StepCompletionProps {
  data: OnboardingData;
  onBack: () => void;
  onFinish: () => void;
  isSubmitting: boolean;
}

export function StepCompletion({
  data,
  onBack,
  onFinish,
  isSubmitting,
}: StepCompletionProps) {
  const roleLabel =
    PROFESSIONAL_ROLE_OPTIONS.find((r) => r.id === data.professionalRole)?.title ??
    'Creator';

  const interestLabels = data.interests
    .map((id) => WORKFLOW_INTEREST_OPTIONS.find((opt) => opt.id === id)?.title)
    .filter((label): label is string => Boolean(label));

  const executionLocationLabel =
    AI_EXECUTION_LOCATIONS.find((l) => l.id === data.aiExecutionLocation)?.title ??
    'Hybrid';

  const firstName = data.fullName.trim().split(/\s+/)[0] || 'there';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
      <div className="flex flex-col items-center text-center">
        <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
          <CheckCircle2 className="h-7 w-7" />
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Your FlowPilot workspace is ready!
        </h1>

        <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-slate-600">
          Welcome aboard, <span className="font-semibold text-slate-900">{firstName}</span>!
          We&apos;ve tailored your workspace profile around your role as a{' '}
          <span className="font-semibold text-indigo-700">{roleLabel}</span> with{' '}
          <span className="font-medium text-slate-800">{executionLocationLabel}</span> AI
          defaults.
        </p>
      </div>

      {/* Summary card */}
      <div className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
          <div className="flex items-center gap-3">
            {data.avatarDataUrl ? (
              <img
                src={data.avatarDataUrl}
                alt={data.fullName}
                className="h-11 w-11 rounded-full border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-navy-900 text-sm font-semibold text-white">
                {firstName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-sm font-semibold text-slate-900">{data.fullName}</p>
              <p className="text-xs text-slate-500">
                {data.country} • {data.timezone}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-900 px-3 py-1 text-xs font-medium text-white">
            <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
            {roleLabel}
          </span>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Selected Interests
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {interestLabels.map((label) => (
              <span
                key={label}
                className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-800"
              >
                {label}
              </span>
            ))}
          </div>
        </div>

        {data.automationGoals.trim() && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Automation Focus
            </p>
            <p className="mt-1.5 rounded-xl border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700">
              “{data.automationGoals.trim()}”
            </p>
          </div>
        )}
      </div>

      <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <SecondaryButton
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
          leftIcon={<ArrowLeft className="h-4 w-4" />}
        >
          Back
        </SecondaryButton>

        <PrimaryButton
          type="button"
          size="lg"
          onClick={onFinish}
          isLoading={isSubmitting}
          loadingText="Launching workspace..."
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          Go to Dashboard
        </PrimaryButton>
      </div>
    </div>
  );
}
