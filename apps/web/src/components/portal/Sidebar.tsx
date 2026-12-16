import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  HelpCircle,
  History,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Settings,
  Workflow,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { useAuth } from '@/hooks/useAuth';
import { usePortalMeta } from '@/app/providers/PortalContext';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PRIMARY_NAV = [
  { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, end: true },
  { label: 'Create Workflow', to: '/dashboard/workflows/create', icon: PlusCircle },
  { label: 'My Workflows', to: '/dashboard/workflows', icon: Workflow, end: true },
  { label: 'Workflow Library', to: '/dashboard/library', icon: BookOpen },
  { label: 'Execution Monitor', to: '/dashboard/executions', icon: Activity },
  { label: 'Files & Workspace', to: '/dashboard/workspace', icon: FolderKanban },
  { label: 'History & Audit', to: '/dashboard/history', icon: History },
  { label: 'Settings', to: '/dashboard/settings', icon: Settings },
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { user, signOut } = useAuth();
  const { pendingApprovalsCount } = usePortalMeta();
  const navigate = useNavigate();

  const handleLogout = async () => {
    onCloseMobile();
    navigate('/', { replace: true });
    await signOut();
  };

  const navContent = (isMobileDrawer: boolean) => {
    const isCollapsed = !isMobileDrawer && collapsed;

    return (
      <div className="flex h-full flex-col bg-white">
        {/* Top brand + collapse control */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-slate-200 px-4 ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {isCollapsed ? (
            <Link
              to="/dashboard"
              title="FlowPilot AI"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-xs font-bold text-white"
            >
              FP
            </Link>
          ) : (
            <BrandLogo to="/dashboard" size="sm" />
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

        {/* Primary Navigation */}
        <nav
          aria-label="User portal navigation"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const showApprovalBadge =
              item.to === '/dashboard/executions' && pendingApprovalsCount > 0;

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
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
                  ].join(' ')
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? 'text-blue-600'
                          : 'text-slate-400 group-hover:text-slate-700'
                      }`}
                      aria-hidden="true"
                    />
                    {!isCollapsed && (
                      <span className="flex-1 truncate">{item.label}</span>
                    )}
                    {!isCollapsed && showApprovalBadge && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom Section */}
        <div className="border-t border-slate-200 p-3 space-y-1.5">
          <NavLink
            to="/dashboard/help"
            onClick={isMobileDrawer ? onCloseMobile : undefined}
            title={isCollapsed ? 'Help & Support' : undefined}
            className={({ isActive }) =>
              [
                'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                isCollapsed ? 'justify-center px-2' : '',
                isActive
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              ].join(' ')
            }
          >
            <HelpCircle className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            {!isCollapsed && <span>Help &amp; Support</span>}
          </NavLink>

          <Link
            to="/dashboard/settings"
            onClick={isMobileDrawer ? onCloseMobile : undefined}
            title={isCollapsed ? user?.fullName || 'User Profile' : undefined}
            className={`flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2 transition-colors hover:bg-slate-100 ${
              isCollapsed ? 'justify-center' : ''
            }`}
          >
            {user?.avatarDataUrl ? (
              <img
                src={user.avatarDataUrl}
                alt={user.fullName}
                className="h-8 w-8 shrink-0 rounded-full border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
                {(user?.fullName || 'FP').slice(0, 2).toUpperCase()}
              </div>
            )}
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {user?.fullName || 'FlowPilot User'}
                </p>
                <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
              </div>
            )}
          </Link>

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
      {/* Desktop persistent sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:block ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{navContent(false)}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-elevated">
            {navContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
