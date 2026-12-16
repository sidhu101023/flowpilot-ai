import { Check } from 'lucide-react';
import type { OnboardingStepMeta } from '@/types/onboarding';

export interface ProgressIndicatorProps {
  steps: OnboardingStepMeta[];
  currentStep: number;
  onStepClick?: (stepNumber: number) => void;
}

export function ProgressIndicator({
  steps,
  currentStep,
  onStepClick,
}: ProgressIndicatorProps) {
  const totalSteps = steps.length;
  const progressPercent = Math.round(((currentStep - 1) / Math.max(totalSteps - 1, 1)) * 100);

  return (
    <div className="w-full">
      <div className="flex items-center justify-between text-xs font-medium text-slate-500">
        <span>
          Step <span className="font-semibold text-slate-900">{currentStep}</span> of{' '}
          {totalSteps}
        </span>
        <span className="text-indigo-700">{progressPercent}% complete</span>
      </div>

      <div
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuenow={currentStep}
        aria-valuemin={1}
        aria-valuemax={totalSteps}
        aria-label={`Onboarding step ${currentStep} of ${totalSteps}`}
      >
        <div
          className="h-full rounded-full bg-indigo-600 transition-all duration-300"
          style={{ width: `${Math.max(8, (currentStep / totalSteps) * 100)}%` }}
        />
      </div>

      <ol className="mt-4 hidden grid-cols-6 gap-2 sm:grid">
        {steps.map((step) => {
          const isCompleted = step.stepNumber < currentStep;
          const isCurrent = step.stepNumber === currentStep;
          const isClickable = Boolean(onStepClick) && isCompleted;

          return (
            <li key={step.id} className="flex flex-col items-start gap-1.5">
              <button
                type="button"
                disabled={!isClickable}
                onClick={() => isClickable && onStepClick?.(step.stepNumber)}
                className={[
                  'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors',
                  isCurrent
                    ? 'bg-indigo-50 text-indigo-800'
                    : isCompleted
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'cursor-default text-slate-400',
                ].join(' ')}
              >
                <span
                  className={[
                    'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                    isCompleted
                      ? 'bg-indigo-600 text-white'
                      : isCurrent
                        ? 'bg-navy-900 text-white'
                        : 'bg-slate-200 text-slate-500',
                  ].join(' ')}
                >
                  {isCompleted ? <Check className="h-3 w-3 stroke-[2.5]" /> : step.stepNumber}
                </span>
                <span className="truncate text-xs font-medium">{step.shortLabel}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
