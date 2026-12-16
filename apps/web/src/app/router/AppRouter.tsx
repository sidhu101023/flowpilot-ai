import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/app/router/ProtectedRoute';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { DashboardPage } from '@/pages/Dashboard/DashboardPage';
import { LandingPage } from '@/pages/Landing/LandingPage';
import { LoginPage } from '@/pages/Login/LoginPage';
import { OnboardingPage } from '@/pages/Onboarding/OnboardingPage';
import { RegisterPage } from '@/pages/Register/RegisterPage';

function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <p className="font-mono text-xs font-semibold uppercase tracking-wider text-indigo-600">
        404 • Page Not Found
      </p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
        We couldn&apos;t find that page
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        The route you requested doesn&apos;t exist in this workspace preview.
      </p>
      <div className="mt-6">
        <Link to="/">
          <PrimaryButton>Back to Home</PrimaryButton>
        </Link>
      </div>
    </div>
  );
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route
        path="/onboarding"
        element={
          <ProtectedRoute>
            <OnboardingPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute requireOnboardingComplete>
            <DashboardPage />
          </ProtectedRoute>
        }
      />

      <Route path="/home" element={<Navigate to="/" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
