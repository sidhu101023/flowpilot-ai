import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Building2,
  CheckCheck,
  ChevronDown,
  Info,
  LogOut,
  Menu,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  Users,
  Workflow,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { useAuth } from '@/hooks/useAuth';
import { useAdminContext } from '@/app/providers/AdminContext';
import { adminService } from '@/services/api/adminService';
import type { AdminGlobalSearchResult } from '@/types/admin';
import { formatRelativeTime } from '@/utils/formatters';
import { AdminBreadcrumbs } from './AdminBreadcrumbs';

interface AdminTopNavbarProps {
  onOpenMobileNav: () => void;
}

const SEARCH_KIND_ICON = {
  user: Users,
  organization: Building2,
  workflow: Workflow,
  execution: Activity,
  audit: ScrollText,
};

const NOTIF_STYLE = {
  info: { Icon: Info, cls: 'bg-blue-50 text-blue-600' },
  warning: { Icon: ShieldAlert, cls: 'bg-amber-50 text-amber-600' },
  danger: { Icon: AlertTriangle, cls: 'bg-rose-50 text-rose-600' },
};

export function AdminTopNavbar({ onOpenMobileNav }: AdminTopNavbarProps) {
  const { user, signOut } = useAuth();
  const {
    adminRole,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAdminContext();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<AdminGlobalSearchResult[]>([]);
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
      try {
        const res = await adminService.searchAdminPortal(searchQuery);
        if (active) {
          setSearchResults(res);
          setSearchOpen(true);
        }
      } catch {
        if (active) setSearchResults([]);
      }
    }, 150);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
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
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleLogout = async () => {
    setProfileOpen(false);
    navigate('/', { replace: true });
    await signOut();
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: mobile menu + logo on mobile + breadcrumb/title */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open admin navigation menu"
            className="inline-flex rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="hidden sm:block lg:hidden">
            <BrandLogo to="/admin" size="sm" />
          </div>
          <AdminBreadcrumbs />
        </div>

        {/* Right: Global Search + Notifications + Profile + Quick Logout */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((prev) => !prev)}
            aria-label="Toggle admin search"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 md:hidden"
          >
            <Search className="h-4 w-4" />
          </button>

          {/* Desktop Global Admin Search */}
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
              placeholder="Search users, orgs, runs, logs..."
              aria-label="Global admin search"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
            />

            {searchOpen && searchQuery.trim() && (
              <div className="absolute right-0 mt-2 w-96 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elevated">
                <div className="border-b border-slate-100 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Admin Search Results ({searchResults.length})
                </div>
                {searchResults.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">
                    No matching users, organizations, workflows, or logs found.
                  </p>
                ) : (
                  <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                    {searchResults.map((res) => {
                      const Icon = SEARCH_KIND_ICON[res.kind];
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

          {/* Notifications */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setProfileOpen(false);
              }}
              aria-label="Toggle admin notifications"
              aria-expanded={notifOpen}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div
                className="absolute right-0 z-40 mt-2 w-80 rounded-2xl border border-slate-200 bg-white shadow-elevated sm:w-96"
                role="region"
                aria-label="Admin notifications"
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-slate-600" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      Admin Alerts
                    </h3>
                    {unreadCount > 0 && (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAllNotificationsRead()}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-slate-500">
                      No administrative alerts right now.
                    </div>
                  ) : (
                    notifications.map((notif) => {
                      const { Icon, cls } = NOTIF_STYLE[notif.severity];
                      return (
                        <button
                          key={notif.id}
                          type="button"
                          onClick={() => {
                            if (!notif.read) void markNotificationRead(notif.id);
                            if (notif.to) navigate(notif.to);
                            setNotifOpen(false);
                          }}
                          className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                            notif.read ? 'bg-white' : 'bg-indigo-50/30'
                          }`}
                        >
                          <span
                            className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${cls}`}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900">
                                {notif.title}
                              </p>
                              {!notif.read && (
                                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600">
                              {notif.message}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-400">
                              {formatRelativeTime(notif.createdAt)}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Admin Profile Dropdown */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              aria-expanded={profileOpen}
              aria-label="Open admin profile menu"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1 pl-1.5 pr-2 text-left transition-colors hover:bg-slate-50"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-navy-900 text-xs font-semibold text-white">
                {(user?.fullName || 'AD').slice(0, 2).toUpperCase()}
              </div>
              <div className="hidden text-left sm:block">
                <p className="max-w-[120px] truncate text-xs font-semibold text-slate-800">
                  {user?.fullName || 'Administrator'}
                </p>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elevated">
                <div className="border-b border-slate-100 px-4 py-3">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {user?.fullName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
                  <span className="mt-1.5 inline-flex rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                    {adminRole?.name || user?.platformRoleName || 'Administrator'}
                  </span>
                </div>
                <div className="p-1.5">
                  <Link
                    to="/admin/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="h-3.5 w-3.5 text-slate-400" />
                    Platform Settings
                  </Link>
                  <Link
                    to="/admin/roles"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ShieldAlert className="h-3.5 w-3.5 text-slate-400" />
                    Roles &amp; Permissions
                  </Link>
                  <Link
                    to="/dashboard"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400" />
                    Switch to User Portal
                  </Link>
                </div>
                <div className="border-t border-slate-100 p-1.5">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Logout
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            aria-label="Logout"
            className="hidden h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 xl:inline-flex"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </div>

      {/* Mobile Search Bar */}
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
              placeholder="Search users, orgs, runs, logs..."
              aria-label="Mobile admin search"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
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
