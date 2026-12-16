import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Mail, User } from 'lucide-react';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { Modal } from '@/components/common/Modal';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { FormInput } from '@/components/forms/FormInput';
import { PasswordInput } from '@/components/forms/PasswordInput';
import { PasswordStrengthIndicator } from '@/features/auth/components/PasswordStrengthIndicator';
import { useAuth } from '@/hooks/useAuth';
import {
  validateEmail,
  validateFullName,
  validateRegistrationPassword,
} from '@/utils/validation';

export function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const selectedTemplate = searchParams.get('template');
  const { register, isLoading } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [errors, setErrors] = useState<{
    fullName?: string | null;
    email?: string | null;
    password?: string | null;
    confirmPassword?: string | null;
    terms?: string | null;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [termsModalOpen, setTermsModalOpen] = useState(false);

  const validateAll = (): boolean => {
    const fullNameErr = validateFullName(fullName);
    const emailErr = validateEmail(email);
    const passwordErr = validateRegistrationPassword(password);
    let confirmErr: string | null = null;

    if (!confirmPassword) {
      confirmErr = 'Please confirm your password.';
    } else if (confirmPassword !== password) {
      confirmErr = 'Passwords do not match.';
    }

    const termsErr = acceptedTerms
      ? null
      : 'Please accept the Terms and Conditions to continue.';

    setErrors({
      fullName: fullNameErr,
      email: emailErr,
      password: passwordErr,
      confirmPassword: confirmErr,
      terms: termsErr,
    });

    return !fullNameErr && !emailErr && !passwordErr && !confirmErr && !termsErr;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!validateAll()) return;

    try {
      await register({
        fullName,
        email,
        password,
        confirmPassword,
        acceptedTerms,
      });

      navigate('/onboarding', { replace: true });
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to create your account. Please try again.'
      );
    }
  };

  return (
    <AuthLayout
      title="Create your FlowPilot account"
      subtitle="Set up your workspace in minutes and tailor AI workflows to your goals."
      footerPrompt={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-indigo-700 hover:text-indigo-900"
          >
            Sign In
          </Link>
        </>
      }
    >
      {selectedTemplate && (
        <AlertBanner variant="info" className="mb-5">
          Create an account to customize and set up the{' '}
          <span className="font-semibold">{selectedTemplate}</span> workflow template.
        </AlertBanner>
      )}

      {formError && (
        <AlertBanner variant="error" className="mb-5">
          {formError}
        </AlertBanner>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormInput
          label="Full name"
          type="text"
          name="fullName"
          autoComplete="name"
          placeholder="Alex Rivera"
          required
          value={fullName}
          error={errors.fullName}
          leftIcon={<User className="h-4 w-4" />}
          onChange={(e) => {
            setFullName(e.target.value);
            if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: null }));
          }}
        />

        <FormInput
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="alex@university.edu"
          required
          value={email}
          error={errors.email}
          leftIcon={<Mail className="h-4 w-4" />}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((prev) => ({ ...prev, email: null }));
          }}
        />

        <div className="space-y-2.5">
          <PasswordInput
            label="Password"
            name="password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            required
            value={password}
            error={errors.password}
            onChange={(e) => {
              const nextVal = e.target.value;
              setPassword(nextVal);
              setErrors((prev) => ({
                ...prev,
                password: null,
                confirmPassword:
                  confirmPassword && nextVal === confirmPassword
                    ? null
                    : prev.confirmPassword,
              }));
            }}
          />

          <PasswordStrengthIndicator password={password} />
        </div>

        <PasswordInput
          label="Confirm password"
          name="confirmPassword"
          autoComplete="new-password"
          placeholder="Re-enter your password"
          required
          value={confirmPassword}
          error={errors.confirmPassword}
          onChange={(e) => {
            const nextVal = e.target.value;
            setConfirmPassword(nextVal);
            if (errors.confirmPassword) {
              setErrors((prev) => ({
                ...prev,
                confirmPassword: nextVal === password ? null : prev.confirmPassword,
              }));
            }
          }}
        />

        <div className="pt-1">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-600">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => {
                setAcceptedTerms(e.target.checked);
                if (errors.terms) setErrors((prev) => ({ ...prev, terms: null }));
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>
              I agree to the{' '}
              <button
                type="button"
                onClick={() => setTermsModalOpen(true)}
                className="font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-900"
              >
                Terms and Conditions
              </button>{' '}
              and acknowledge FlowPilot AI&apos;s permission-based workflow execution model.
            </span>
          </label>
          {errors.terms && (
            <p className="mt-1.5 text-xs font-medium text-rose-600">{errors.terms}</p>
          )}
        </div>

        <PrimaryButton
          type="submit"
          fullWidth
          size="lg"
          isLoading={isLoading}
          loadingText="Creating workspace..."
          className="mt-2"
        >
          Create Account
        </PrimaryButton>
      </form>

      <Modal
        isOpen={termsModalOpen}
        onClose={() => setTermsModalOpen(false)}
        title="Terms and Conditions"
        subtitle="FlowPilot AI Workspace Terms"
      >
        <div className="space-y-3 leading-relaxed">
          <p>
            FlowPilot AI helps you organize files, generate documentation, and automate
            desktop routines through reusable workflow templates.
          </p>
          <p>
            You remain responsible for reviewing execution plans and approving sensitive
            actions before workflows modify local files or run commands.
          </p>
          <p>
            In Phase 1, registration creates a local preview session only. Passwords are
            validated on-screen and are never persisted in localStorage.
          </p>
        </div>
      </Modal>
    </AuthLayout>
  );
}
