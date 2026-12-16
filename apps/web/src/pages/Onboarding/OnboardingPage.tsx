import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { OnboardingStep } from '@/components/common/OnboardingStep';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { ProgressIndicator } from '@/components/feedback/ProgressIndicator';
import { ONBOARDING_STEPS } from '@/constants/onboardingOptions';
import { StepAiPreferences } from '@/features/onboarding/components/StepAiPreferences';
import { StepCompletion } from '@/features/onboarding/components/StepCompletion';
import { StepInterests } from '@/features/onboarding/components/StepInterests';
import { StepPersonalInfo } from '@/features/onboarding/components/StepPersonalInfo';
import { StepProfessionalProfile } from '@/features/onboarding/components/StepProfessionalProfile';
import { StepWorkflowRequirements } from '@/features/onboarding/components/StepWorkflowRequirements';
import { useAuth } from '@/hooks/useAuth';
import {
  loadOnboardingDraft,
  saveOnboardingDraft,
  submitOnboardingProfile,
} from '@/services/api/onboardingService';
import type { OnboardingData, WorkflowInterestId } from '@/types/onboarding';
import { validateFullName } from '@/utils/validation';

export function OnboardingPage() {
  const navigate = useNavigate();
  const { user, signOut, updateUserProfile } = useAuth();

  const initialDraft = loadOnboardingDraft(user?.fullName ?? '');
  const [currentStep, setCurrentStep] = useState<number>(initialDraft.currentStep);
  const [data, setData] = useState<OnboardingData>(initialDraft.data);

  const [stepError, setStepError] = useState<string | null>(null);
  const [step1FieldErrors, setStep1FieldErrors] = useState<{
    fullName?: string | null;
    country?: string | null;
    timezone?: string | null;
  }>({});
  const [goalsError, setGoalsError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Persist draft across step changes and page refreshes
  useEffect(() => {
    saveOnboardingDraft({ currentStep, data });
  }, [currentStep, data]);

  const patchData = useCallback((patch: Partial<OnboardingData>) => {
    setData((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleInterest = useCallback((interestId: WorkflowInterestId) => {
    setStepError(null);
    setData((prev) => {
      const exists = prev.interests.includes(interestId);
      return {
        ...prev,
        interests: exists
          ? prev.interests.filter((id) => id !== interestId)
          : [...prev.interests, interestId],
      };
    });
  }, []);

  const validateCurrentStep = (): boolean => {
    setStepError(null);

    if (currentStep === 1) {
      const nameErr = validateFullName(data.fullName);
      const countryErr = data.country ? null : 'Please select your country.';
      const tzErr = data.timezone ? null : 'Please select your time zone.';
      setStep1FieldErrors({
        fullName: nameErr,
        country: countryErr,
        timezone: tzErr,
      });
      if (nameErr || countryErr || tzErr) {
        setStepError('Please complete the required personal details to continue.');
        return false;
      }
      return true;
    }

    if (currentStep === 2) {
      if (!data.professionalRole) {
        setStepError('Please select the option that best describes you.');
        return false;
      }
      return true;
    }

    if (currentStep === 3) {
      if (data.interests.length === 0) {
        setStepError('Please choose at least one workflow interest.');
        return false;
      }
      return true;
    }

    if (currentStep === 4) {
      const trimmedGoals = data.automationGoals.trim();
      if (!trimmedGoals) {
        setGoalsError('Please describe at least one task or click an example suggestion.');
        setStepError('Tell us what tasks you would like to automate before continuing.');
        return false;
      }
      if (trimmedGoals.length < 10) {
        setGoalsError('Please add a bit more detail (at least 10 characters).');
        return false;
      }
      return true;
    }

    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setStepError(null);
    setCurrentStep((prev) => Math.min(ONBOARDING_STEPS.length, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBack = () => {
    setStepError(null);
    setGoalsError(null);
    setCurrentStep((prev) => Math.max(1, prev - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinish = async () => {
    setIsSubmitting(true);
    setStepError(null);
    try {
      const saved = await submitOnboardingProfile(data);
      updateUserProfile({
        fullName: saved.fullName.trim(),
        avatarDataUrl: saved.avatarDataUrl || undefined,
        onboardingCompleted: true,
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setStepError(
        err instanceof Error
          ? err.message
          : 'Failed to finalize onboarding. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  const activeStepMeta =
    ONBOARDING_STEPS.find((s) => s.stepNumber === currentStep) ?? ONBOARDING_STEPS[0];

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <BrandLogo to="/" />
          <div className="flex items-center gap-3">
            {user?.email && (
              <span className="hidden text-xs text-slate-500 sm:inline">
                Signed in as <span className="font-medium text-slate-700">{user.email}</span>
              </span>
            )}
            <SecondaryButton
              size="sm"
              variant="ghost"
              onClick={handleSignOut}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
            >
              Sign Out
            </SecondaryButton>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-7">
          <ProgressIndicator
            steps={ONBOARDING_STEPS}
            currentStep={currentStep}
            onStepClick={(stepNumber) => {
              if (stepNumber < currentStep) {
                setStepError(null);
                setCurrentStep(stepNumber);
              }
            }}
          />
        </div>

        {currentStep === 6 ? (
          <StepCompletion
            data={data}
            onBack={handleBack}
            onFinish={handleFinish}
            isSubmitting={isSubmitting}
          />
        ) : (
          <OnboardingStep
            title={activeStepMeta.title}
            description={activeStepMeta.description}
            error={stepError}
            isFirstStep={currentStep === 1}
            onBack={handleBack}
            onNext={handleNext}
            nextLabel={currentStep === 5 ? 'Review Setup' : 'Continue'}
          >
            {currentStep === 1 && (
              <StepPersonalInfo
                data={data}
                onChange={patchData}
                fieldErrors={step1FieldErrors}
                onClearError={(field) =>
                  setStep1FieldErrors((prev) => ({ ...prev, [field]: null }))
                }
              />
            )}

            {currentStep === 2 && (
              <StepProfessionalProfile
                selectedRole={data.professionalRole}
                onSelect={(roleId) => {
                  setStepError(null);
                  patchData({ professionalRole: roleId });
                }}
              />
            )}

            {currentStep === 3 && (
              <StepInterests
                selectedInterests={data.interests}
                onToggle={handleToggleInterest}
              />
            )}

            {currentStep === 4 && (
              <StepWorkflowRequirements
                data={data}
                onChange={patchData}
                goalsError={goalsError}
                onClearError={() => {
                  setGoalsError(null);
                  setStepError(null);
                }}
              />
            )}

            {currentStep === 5 && <StepAiPreferences data={data} onChange={patchData} />}
          </OnboardingStep>
        )}
      </main>
    </div>
  );
}
