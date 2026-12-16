import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { Modal } from '@/components/common/Modal';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { FormInput } from '@/components/forms/FormInput';
import { PasswordInput } from '@/components/forms/PasswordInput';
import { GoogleAuthButton } from '@/features/auth/components/GoogleAuthButton';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/api/authService';
import { validateEmail, validateLoginPassword } from '@/utils/validation';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn, isLoading } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  // Forgot password modal state
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);

  const redirectMessage = (location.state as { message?: string } | null)?.message;

  const validateForm = (): boolean => {
    const nextEmailError = validateEmail(email);
    const nextPasswordError = validateLoginPassword(password);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    return !nextEmailError && !nextPasswordError;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoNotice(null);

    if (!validateForm()) return;

    try {
      const session = await signIn({
        email,
        password,
        rememberMe,
      });

      const fromPath = (location.state as { from?: string } | null)?.from;
      if (fromPath && fromPath !== '/login' && fromPath !== '/register') {
        navigate(fromPath, { replace: true });
      } else if (session.user.role === 'admin') {
        navigate('/admin', { replace: true });
      } else if (session.user.onboardingCompleted) {
        navigate('/dashboard', { replace: true });
      } else {
        navigate('/onboarding', { replace: true });
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to sign in. Please try again.'
      );
    }
  };

  const handleGooglePlaceholder = () => {
    setFormError(null);
    setInfoNotice(
      'Google OAuth is a UI placeholder in Phase 1 and is not connected to a live identity provider yet. Please sign in using your email and password below.'
    );
  };

  const handleOpenForgotModal = () => {
    setResetEmail(email);
    setResetError(null);
    setResetSuccess(null);
    setForgotModalOpen(true);
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const err = validateEmail(resetEmail);
    setResetError(err);
    setResetSuccess(null);
    if (err) return;

    setResetLoading(true);
    try {
      const result = await authService.requestPasswordReset(resetEmail);
      setResetSuccess(result.message);
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to access your FlowPilot AI workflows and workspace."
      footerPrompt={
        <>
          Don&apos;t have an account?{' '}
          <Link
            to="/register"
            className="font-semibold text-indigo-700 hover:text-indigo-900"
          >
            Create Account
          </Link>
        </>
      }
    >
      {redirectMessage && !formError && !infoNotice && (
        <AlertBanner variant="info" className="mb-5">
          {redirectMessage}
        </AlertBanner>
      )}

      {formError && (
        <AlertBanner variant="error" className="mb-5">
          {formError}
        </AlertBanner>
      )}

      {infoNotice && (
        <AlertBanner variant="info" title="OAuth Placeholder (Phase 1)" className="mb-5">
          {infoNotice}
        </AlertBanner>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormInput
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@university.edu"
          required
          value={email}
          error={emailError}
          leftIcon={<Mail className="h-4 w-4" />}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailError) setEmailError(null);
          }}
        />

        <PasswordInput
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          required
          value={password}
          error={passwordError}
          onChange={(e) => {
            setPassword(e.target.value);
            if (passwordError) setPasswordError(null);
          }}
        />

        <div className="flex items-center justify-between gap-3 pt-1">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Remember me</span>
          </label>

          <button
            type="button"
            onClick={handleOpenForgotModal}
            className="text-xs font-semibold text-indigo-700 hover:text-indigo-900"
          >
            Forgot password?
          </button>
        </div>

        <PrimaryButton
          type="submit"
          fullWidth
          size="lg"
          isLoading={isLoading}
          loadingText="Signing in..."
          className="mt-2"
        >
          Sign In
        </PrimaryButton>
      </form>

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          or
        </span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <GoogleAuthButton onClick={handleGooglePlaceholder} disabled={isLoading} />

      <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">
        Phase 1 mock session: signs you into a local frontend preview without storing
        passwords.
      </p>

      <Modal
        isOpen={forgotModalOpen}
        onClose={() => setForgotModalOpen(false)}
        title="Reset your password"
        subtitle="Enter your account email to receive reset instructions"
      >
        <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
          {resetSuccess && <AlertBanner variant="success">{resetSuccess}</AlertBanner>}

          <FormInput
            label="Email address"
            type="email"
            placeholder="you@example.com"
            required
            value={resetEmail}
            error={resetError}
            leftIcon={<Mail className="h-4 w-4" />}
            onChange={(e) => {
              setResetEmail(e.target.value);
              if (resetError) setResetError(null);
            }}
          />

          <div className="flex justify-end gap-2.5 pt-1">
            <PrimaryButton
              type="submit"
              isLoading={resetLoading}
              loadingText="Sending..."
            >
              Send Reset Instructions
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </AuthLayout>
  );
}
