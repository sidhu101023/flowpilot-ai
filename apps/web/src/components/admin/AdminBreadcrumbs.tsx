import { Link, useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

interface RouteMeta {
  title: string;
  breadcrumb: string;
}

const ADMIN_ROUTE_META: Record<string, RouteMeta> = {
  '/admin': { title: 'Admin Overview', breadcrumb: 'Overview' },
  '/admin/users': { title: 'User Management', breadcrumb: 'User Management' },
  '/admin/organizations': { title: 'Organizations', breadcrumb: 'Organizations' },
  '/admin/workflows': { title: 'Workflow Management', breadcrumb: 'Workflow Management' },
  '/admin/executions': {
    title: 'Global Execution Monitor',
    breadcrumb: 'Global Execution Monitor',
  },
  '/admin/integrations': {
    title: 'Integrations & Tools',
    breadcrumb: 'Integrations & Tools',
  },
  '/admin/roles': {
    title: 'Roles & Permissions',
    breadcrumb: 'Roles & Permissions',
  },
  '/admin/audit-logs': { title: 'Audit Logs', breadcrumb: 'Audit Logs' },
  '/admin/system-health': { title: 'System Health', breadcrumb: 'System Health' },
  '/admin/settings': { title: 'Platform Settings', breadcrumb: 'Platform Settings' },
};

export function AdminBreadcrumbs() {
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);
  const basePath =
    segments.length >= 2 ? `/${segments[0]}/${segments[1]}` : '/admin';
  const meta = ADMIN_ROUTE_META[basePath] ?? ADMIN_ROUTE_META['/admin'];
  const isOverview = basePath === '/admin' && segments.length <= 1;

  return (
    <div className="min-w-0">
      <nav
        aria-label="Admin breadcrumb"
        className="flex items-center gap-1.5 text-[11px] text-slate-500"
      >
        <Link to="/admin" className="font-medium hover:text-slate-900">
          Admin Portal
        </Link>
        {!isOverview && (
          <>
            <ChevronRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
            <span className="truncate font-medium text-slate-700">
              {meta.breadcrumb}
            </span>
          </>
        )}
      </nav>
      <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">
        {meta.title}
      </p>
    </div>
  );
}
