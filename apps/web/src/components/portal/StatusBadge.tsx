import type { ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  PauseCircle,
  ShieldAlert,
  XCircle,
} from 'lucide-react';

export type BadgeTone =
  | 'active'
  | 'completed'
  | 'approved'
  | 'connected'
  | 'configured'
  | 'healthy'
  | 'published'
  | 'running'
  | 'waiting_approval'
  | 'queued'
  | 'pending'
  | 'draft'
  | 'paused'
  | 'inactive'
  | 'unpublished'
  | 'disabled'
  | 'archived'
  | 'degraded'
  | 'not_configured'
  | 'unavailable'
  | 'failed'
  | 'rejected'
  | 'cancelled'
  | 'blocked'
  | 'suspended'
  | 'error'
  | 'warning'
  | 'success'
  | 'failure'
  | 'info';

const STYLE_MAP: Record<BadgeTone, string> = {
  active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  completed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  connected: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  configured: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  healthy: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  published: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  running: 'border-blue-200 bg-blue-50 text-blue-700',
  info: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  waiting_approval: 'border-amber-200 bg-amber-50 text-amber-800',
  pending: 'border-amber-200 bg-amber-50 text-amber-800',
  degraded: 'border-amber-200 bg-amber-50 text-amber-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  queued: 'border-slate-200 bg-slate-100 text-slate-700',
  draft: 'border-slate-200 bg-slate-100 text-slate-700',
  paused: 'border-slate-200 bg-slate-100 text-slate-600',
  inactive: 'border-slate-200 bg-slate-100 text-slate-600',
  unpublished: 'border-slate-200 bg-slate-100 text-slate-600',
  disabled: 'border-slate-200 bg-slate-100 text-slate-500',
  not_configured: 'border-slate-200 bg-slate-100 text-slate-600',
  unavailable: 'border-slate-200 bg-slate-100 text-slate-500',
  archived: 'border-slate-200 bg-slate-100 text-slate-500',
  cancelled: 'border-slate-200 bg-slate-100 text-slate-600',
  failed: 'border-rose-200 bg-rose-50 text-rose-700',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
  blocked: 'border-rose-200 bg-rose-50 text-rose-700',
  suspended: 'border-rose-200 bg-rose-50 text-rose-700',
  error: 'border-rose-200 bg-rose-50 text-rose-700',
  failure: 'border-rose-200 bg-rose-50 text-rose-700',
};

const LABEL_MAP: Record<BadgeTone, string> = {
  active: 'Active',
  completed: 'Completed',
  approved: 'Approved',
  connected: 'Connected',
  configured: 'Configured',
  healthy: 'Healthy',
  published: 'Published',
  success: 'Success',
  running: 'Running',
  info: 'Info',
  waiting_approval: 'Waiting Approval',
  pending: 'Pending',
  degraded: 'Degraded',
  warning: 'Warning',
  queued: 'Queued',
  draft: 'Draft',
  paused: 'Paused',
  inactive: 'Inactive',
  unpublished: 'Unpublished',
  disabled: 'Disabled',
  not_configured: 'Not Configured',
  unavailable: 'Unavailable',
  archived: 'Archived',
  cancelled: 'Cancelled',
  failed: 'Failed',
  rejected: 'Rejected',
  blocked: 'Blocked',
  suspended: 'Suspended',
  error: 'Error',
  failure: 'Failure',
};

interface StatusBadgeProps {
  status: string;
  label?: string;
  size?: 'sm' | 'md';
  showIcon?: boolean;
}

export function StatusBadge({
  status,
  label,
  size = 'sm',
  showIcon = true,
}: StatusBadgeProps) {
  const normalized = (status in STYLE_MAP ? status : 'info') as BadgeTone;
  const classes = STYLE_MAP[normalized];
  const displayLabel = label ?? LABEL_MAP[normalized] ?? status;

  let icon: ReactNode = null;
  if (showIcon) {
    if (
      normalized === 'active' ||
      normalized === 'completed' ||
      normalized === 'approved' ||
      normalized === 'connected' ||
      normalized === 'configured' ||
      normalized === 'healthy' ||
      normalized === 'published' ||
      normalized === 'success'
    ) {
      icon = <CheckCircle2 className="h-3 w-3" aria-hidden="true" />;
    } else if (normalized === 'running') {
      icon = <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />;
    } else if (normalized === 'waiting_approval' || normalized === 'pending') {
      icon = <ShieldAlert className="h-3 w-3" aria-hidden="true" />;
    } else if (normalized === 'warning' || normalized === 'degraded') {
      icon = <AlertTriangle className="h-3 w-3" aria-hidden="true" />;
    } else if (
      normalized === 'paused' ||
      normalized === 'inactive' ||
      normalized === 'unpublished' ||
      normalized === 'disabled'
    ) {
      icon = <PauseCircle className="h-3 w-3" aria-hidden="true" />;
    } else if (
      normalized === 'failed' ||
      normalized === 'rejected' ||
      normalized === 'blocked' ||
      normalized === 'suspended' ||
      normalized === 'error' ||
      normalized === 'failure'
    ) {
      icon = <XCircle className="h-3 w-3" aria-hidden="true" />;
    } else {
      icon = <Clock className="h-3 w-3" aria-hidden="true" />;
    }
  }

  return (
    <span
      className={[
        'inline-flex items-center gap-1 rounded-full border font-medium whitespace-nowrap',
        size === 'sm' ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs',
        classes,
      ].join(' ')}
    >
      {icon}
      <span>{displayLabel}</span>
    </span>
  );
}
