import { Link, useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

interface CrumbItem {
  label: string;
  to?: string;
}

const ROUTE_LABEL_MAP: Record<string, string> = {
  dashboard: 'Overview',
  workflows: 'My Workflows',
  create: 'Create Workflow',
  library: 'Workflow Library',
  executions: 'Execution Monitor',
  workspace: 'Files & Workspace',
  history: 'History & Audit',
  settings: 'Settings',
  help: 'Help & Support',
};

export function Breadcrumbs() {
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);

  const crumbs: CrumbItem[] = [];
  if (segments.length === 1 && segments[0] === 'dashboard') {
    crumbs.push({ label: 'Overview' });
  } else {
    crumbs.push({ label: 'Dashboard', to: '/dashboard' });
    let accumulated = '';
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      accumulated += `/${seg}`;
      if (i === 0 && seg === 'dashboard') continue;

      const isLast = i === segments.length - 1;
      const mapped = ROUTE_LABEL_MAP[seg];
      const label =
        mapped ??
        (seg.startsWith('uwf-')
          ? 'Workflow Details'
          : seg.startsWith('exec-')
            ? `Execution ${seg}`
            : seg);

      crumbs.push({
        label,
        to: isLast ? undefined : accumulated,
      });
    }
  }

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-sm">
      {crumbs.map((crumb, index) => (
        <span key={`${crumb.label}-${index}`} className="inline-flex items-center gap-1.5">
          {index > 0 && (
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          )}
          {crumb.to ? (
            <Link
              to={crumb.to}
              className="font-medium text-slate-500 transition-colors hover:text-slate-900"
            >
              {crumb.label}
            </Link>
          ) : (
            <span className="font-semibold text-slate-900 truncate max-w-[200px] sm:max-w-none">
              {crumb.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}
