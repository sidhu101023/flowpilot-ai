import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { LoadingState } from '@/components/portal/LoadingState';
import { useAuth } from '@/hooks/useAuth';

interface AdminProtectedRouteProps {
  children: ReactNode;
}

export function AdminProtectedRoute({ children }: AdminProtectedRouteProps) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading && !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-sm">
          <LoadingState label="Verifying administrator privileges..." />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          from: location.pathname,
          message: 'Please sign in with an administrator account to access the Admin Portal.',
        }}
      />
    );
  }

  if (user?.role !== 'admin') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-card">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
            <ShieldOff className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-4 font-mono text-xs font-semibold uppercase tracking-wider text-rose-600">
            403 • Administrator Access Required
          </p>
          <h1 className="mt-2 text-xl font-bold text-slate-900">
            Restricted Admin Portal
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Your account ({user?.email}) has standard member permissions and cannot
            access FlowPilot AI administrative controls.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link to="/dashboard">
              <PrimaryButton size="sm">Return to User Portal</PrimaryButton>
            </Link>
            <Link to="/">
              <SecondaryButton size="sm">Back to Home</SecondaryButton>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
