import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  BookOpen,
  ChevronDown,
  FolderKanban,
  HelpCircle,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  User,
  Workflow,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePortalMeta } from '@/app/providers/PortalContext';
import { searchPortal, type GlobalSearchResult } from '@/services/api/searchService';
import { Breadcrumbs } from './Breadcrumbs';
import { NotificationPanel } from './NotificationPanel';

interface TopNavbarProps {
  onOpenMobileNav: () => void;
}

const KIND_ICON = {
  workflow: Workflow,
  template: BookOpen,
  execution: Activity,
  resource: FolderKanban,
};

export function TopNavbar({ onOpenMobileNav }: TopNavbarProps) {
  const { user, signOut } = useAuth();
  const {
    notifications,
    unreadCount,
    pendingApprovals,
    pendingApprovalsCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = usePortalMeta();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GlobalSearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const results = await searchPortal(searchQuery);
      if (active) {
        setSearchResults(results);
        setSearchOpen(true);
      }
    }, 150);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleLogout = async () => {
    setProfileOpen(false);
    navigate('/', { replace: true });
    await signOut();
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: mobile drawer toggle + breadcrumbs */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            className="inline-flex rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Breadcrumbs />
        </div>

        {/* Center/Right: Global search + Pending approval + Notifications + Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Mobile Search Toggle */}
          <button
            type="button"
            onClick={() => setMobileSearchOpen((prev) => !prev)}
            aria-label="Toggle workspace search"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 md:hidden"
          >
            <Search className="h-4 w-4" />
          </button>

          {/* Global Search (Desktop/Tablet) */}
          <div ref={searchRef} className="relative hidden md:block md:w-64 lg:w-80">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => {
                if (searchQuery.trim()) setSearchOpen(true);
              }}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search workflows, runs, files..."
              aria-label="Global workspace search"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
            />

            {searchOpen && searchQuery.trim() && (
              <div className="absolute right-0 mt-2 w-96 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elevated">
                <div className="border-b border-slate-100 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Search Results ({searchResults.length})
                </div>
                {searchResults.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">
                    No matching workflows, executions, or files found.
                  </p>
                ) : (
                  <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                    {searchResults.map((res) => {
                      const Icon = KIND_ICON[res.kind];
                      return (
                        <li key={res.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setSearchQuery('');
                              navigate(res.to);
                            }}
                            className="flex w-full items-start gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50"
                          >
                            <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-slate-900">
                                {res.title}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {res.subtitle}
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Pending approval indicator */}
          {pendingApprovalsCount > 0 && (
            <Link
              to={
                pendingApprovalsCount === 1
                  ? `/dashboard/executions/${pendingApprovals[0].executionId}`
                  : '/dashboard/executions?status=waiting_approval'
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100"
              title="Review pending approval requests"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              <span className="hidden sm:inline">
                {pendingApprovalsCount} Approval{pendingApprovalsCount > 1 ? 's' : ''}
              </span>
              <span className="sm:hidden">{pendingApprovalsCount}</span>
            </Link>
          )}

          {/* Notifications button */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setProfileOpen(false);
              }}
              aria-label="Toggle notifications"
              aria-expanded={notifOpen}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 z-40">
                <NotificationPanel
                  notifications={notifications}
                  onMarkRead={(id) => void markNotificationRead(id)}
                  onMarkAllRead={() => void markAllNotificationsRead()}
                  onClose={() => setNotifOpen(false)}
                />
              </div>
            )}
          </div>

          {/* User Avatar & Profile Menu */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              aria-expanded={profileOpen}
              aria-label="Open profile menu"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1 pl-1.5 pr-2 text-left transition-colors hover:bg-slate-50"
            >
              {user?.avatarDataUrl ? (
                <img
                  src={user.avatarDataUrl}
                  alt={user.fullName}
                  className="h-7 w-7 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-navy-900 text-xs font-semibold text-white">
                  {(user?.fullName || 'FP').slice(0, 2).toUpperCase()}
                </div>
              )}
              <span className="hidden max-w-[110px] truncate text-xs font-medium text-slate-700 sm:inline">
                {user?.fullName || 'Account'}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elevated">
                <div className="border-b border-slate-100 px-4 py-3">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {user?.fullName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
                </div>
                <div className="p-1.5">
                  <Link
                    to="/dashboard/settings?tab=profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    Profile
                  </Link>
                  <Link
                    to="/dashboard/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="h-3.5 w-3.5 text-slate-400" />
                    Settings
                  </Link>
                  <Link
                    to="/dashboard/help"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <HelpCircle className="h-3.5 w-3.5 text-slate-400" />
                    Help &amp; Support
                  </Link>
                  {user?.role === 'admin' && (
                    <Link
                      to="/admin"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      <ShieldAlert className="h-3.5 w-3.5 text-indigo-500" />
                      Admin Portal
                    </Link>
                  )}
                </div>
                <div className="border-t border-slate-100 p-1.5">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Global Search Bar */}
      {mobileSearchOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-2.5 md:hidden">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search workflows, runs, files..."
              aria-label="Mobile workspace search"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>
          {searchQuery.trim() && (
            <ul className="mt-2 max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
              {searchResults.length === 0 ? (
                <li className="px-3 py-4 text-center text-xs text-slate-500">
                  No matching results.
                </li>
              ) : (
                searchResults.map((res) => (
                  <li key={res.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSearchOpen(false);
                        setSearchOpen(false);
                        setSearchQuery('');
                        navigate(res.to);
                      }}
                      className="flex w-full flex-col px-3 py-2 text-left hover:bg-slate-50"
                    >
                      <span className="text-xs font-semibold text-slate-900">
                        {res.title}
                      </span>
                      <span className="text-[11px] text-slate-500">{res.subtitle}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}
    </header>
  );
}
