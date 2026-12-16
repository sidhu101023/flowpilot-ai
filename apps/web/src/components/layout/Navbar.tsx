import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { useAuth } from '@/hooks/useAuth';

interface NavLinkItem {
  label: string;
  hash: string;
}

const NAV_LINKS: NavLinkItem[] = [
  { label: 'Home', hash: '#home' },
  { label: 'Features', hash: '#features' },
  { label: 'How It Works', hash: '#how-it-works' },
  { label: 'Workflow Library', hash: '#workflow-library' },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, signOut } = useAuth();

  const handleSectionNav = (hash: string) => {
    setMobileOpen(false);
    const id = hash.replace('#', '');
    if (location.pathname === '/') {
      if (id === 'home') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        window.history.replaceState(null, '', '/');
        return;
      }
      const element = document.getElementById(id);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.history.replaceState(null, '', `/${hash}`);
        return;
      }
    }
    navigate(`/${hash}`);
  };

  const handleSignOut = async () => {
    setMobileOpen(false);
    await signOut();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo to="/" />

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => (
            <button
              key={item.hash}
              type="button"
              onClick={() => handleSectionNav(item.hash)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {isAuthenticated ? (
            <>
              <Link
                to={user?.onboardingCompleted ? '/dashboard' : '/onboarding'}
                className="inline-flex items-center"
              >
                <SecondaryButton
                  size="sm"
                  leftIcon={<LayoutDashboard className="h-4 w-4" />}
                >
                  {user?.onboardingCompleted ? 'Dashboard' : 'Continue Setup'}
                </SecondaryButton>
              </Link>
              <PrimaryButton
                size="sm"
                onClick={handleSignOut}
                leftIcon={<LogOut className="h-4 w-4" />}
              >
                Sign Out
              </PrimaryButton>
            </>
          ) : (
            <>
              <Link to="/login">
                <SecondaryButton size="sm" variant="ghost">
                  Sign In
                </SecondaryButton>
              </Link>
              <Link to="/register">
                <PrimaryButton size="sm">Get Started</PrimaryButton>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 md:hidden"
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 md:hidden">
          <nav className="flex flex-col space-y-1" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) => (
              <button
                key={item.hash}
                type="button"
                onClick={() => handleSectionNav(item.hash)}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900"
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-slate-100 pt-4">
            {isAuthenticated ? (
              <>
                <Link
                  to={user?.onboardingCompleted ? '/dashboard' : '/onboarding'}
                  onClick={() => setMobileOpen(false)}
                >
                  <SecondaryButton
                    fullWidth
                    leftIcon={<LayoutDashboard className="h-4 w-4" />}
                  >
                    {user?.onboardingCompleted ? 'Dashboard' : 'Continue Setup'}
                  </SecondaryButton>
                </Link>
                <PrimaryButton
                  fullWidth
                  onClick={handleSignOut}
                  leftIcon={<LogOut className="h-4 w-4" />}
                >
                  Sign Out
                </PrimaryButton>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <SecondaryButton fullWidth>Sign In</SecondaryButton>
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)}>
                  <PrimaryButton fullWidth>Get Started</PrimaryButton>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
