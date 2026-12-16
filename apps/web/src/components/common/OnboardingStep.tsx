import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';

export interface OnboardingStepProps {
  title: string;
  description: string;
  children: ReactNode;
  error?: string | null;
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  backLabel?: string;
  isFirstStep?: boolean;
  isSubmitting?: boolean;
  hideFooterActions?: boolean;
}

export function OnboardingStep({
  title,
  description,
  children,
  error,
  onBack,
  onNext,
  nextLabel = 'Continue',
  backLabel = 'Back',
  isFirstStep = false,
  isSubmitting = false,
  hideFooterActions = false,
}: OnboardingStepProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
      <div className="border-b border-slate-100 pb-5">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
          {title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{description}</p>
      </div>

      {error && (
        <AlertBanner variant="error" className="mt-5">
          {error}
        </AlertBanner>
      )}

      <div className="mt-6">{children}</div>

      {!hideFooterActions && (
        <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {!isFirstStep && onBack && (
              <SecondaryButton
                type="button"
                onClick={onBack}
                disabled={isSubmitting}
                leftIcon={<ArrowLeft className="h-4 w-4" />}
              >
                {backLabel}
              </SecondaryButton>
            )}
          </div>

          {onNext && (
            <PrimaryButton
              type="button"
              onClick={onNext}
              isLoading={isSubmitting}
              loadingText="Saving..."
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              {nextLabel}
            </PrimaryButton>
          )}
        </div>
      )}
    </div>
  );
}
