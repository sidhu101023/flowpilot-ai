import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  PlugZap,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { useAuth } from '@/hooks/useAuth';
import { useAdminContext } from '@/app/providers/AdminContext';

interface AdminSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const ADMIN_NAV_ITEMS = [
  { label: 'Overview', to: '/admin', icon: LayoutDashboard, end: true },
  { label: 'User Management', to: '/admin/users', icon: Users },
  { label: 'Organizations', to: '/admin/organizations', icon: Building2 },
  { label: 'Workflow Management', to: '/admin/workflows', icon: Workflow },
  { label: 'Global Execution Monitor', to: '/admin/executions', icon: Activity },
  { label: 'Integrations & Tools', to: '/admin/integrations', icon: PlugZap },
  { label: 'Roles & Permissions', to: '/admin/roles', icon: ShieldCheck },
  { label: 'Audit Logs', to: '/admin/audit-logs', icon: ScrollText },
  { label: 'System Health', to: '/admin/system-health', icon: HeartPulse },
  { label: 'Platform Settings', to: '/admin/settings', icon: Settings },
];

export function AdminSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: AdminSidebarProps) {
  const { user, signOut } = useAuth();
  const { adminRole } = useAdminContext();
  const navigate = useNavigate();

  const handleLogout = async () => {
    onCloseMobile();
    navigate('/', { replace: true });
    await signOut();
  };

  const renderContent = (isMobileDrawer: boolean) => {
    const isCollapsed = !isMobileDrawer && collapsed;

    return (
      <div className="flex h-full flex-col bg-white">
        {/* Header / Brand */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-slate-200 px-4 ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {isCollapsed ? (
            <Link
              to="/admin"
              title="FlowPilot AI Admin"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-xs font-bold text-white"
            >
              FP
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <BrandLogo to="/admin" size="sm" />
              <span className="rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                Admin
              </span>
            </div>
          )}

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            !isCollapsed && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {isCollapsed && !isMobileDrawer && (
          <div className="flex justify-center border-b border-slate-100 py-2">
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav
          aria-label="Admin portal navigation"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={isMobileDrawer ? onCloseMobile : undefined}
                title={isCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  [
                    'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    isCollapsed ? 'justify-center px-2' : '',
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
                  ].join(' ')
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? 'text-indigo-600'
                          : 'text-slate-400 group-hover:text-slate-700'
                      }`}
                      aria-hidden="true"
                    />
                    {!isCollapsed && (
                      <span className="flex-1 truncate">{item.label}</span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom Section */}
        <div className="space-y-1.5 border-t border-slate-200 p-3">
          <Link
            to="/dashboard"
            onClick={isMobileDrawer ? onCloseMobile : undefined}
            title={isCollapsed ? 'User Portal' : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 ${
              isCollapsed ? 'justify-center px-2' : ''
            }`}
          >
            <ArrowLeftRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            {!isCollapsed && <span>User Portal</span>}
          </Link>

          <div
            className={`flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2 ${
              isCollapsed ? 'justify-center' : ''
            }`}
            title={isCollapsed ? user?.fullName || 'Administrator' : undefined}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
              {(user?.fullName || 'AD').slice(0, 2).toUpperCase()}
            </div>
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {user?.fullName || 'Administrator'}
                </p>
                <p className="truncate text-[11px] text-indigo-600 font-medium">
                  {adminRole?.name || user?.platformRoleName || 'Admin'}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title={isCollapsed ? 'Logout' : undefined}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700 ${
              isCollapsed ? 'justify-center px-2' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!isCollapsed && <span>Logout</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:block ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-elevated">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
