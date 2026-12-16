import { AlertTriangle, Eye, FileEdit, ShieldCheck, Terminal, Trash2 } from 'lucide-react';
import type { WorkflowPermission } from '@/types/workflow';

interface PermissionPreviewProps {
  permissions: WorkflowPermission[];
  title?: string;
  compact?: boolean;
}

const SCOPE_ICON = {
  'fs:read': Eye,
  'fs:write': FileEdit,
  'fs:delete': Trash2,
  'exec:command': Terminal,
  'ai:reason': ShieldCheck,
  'net:fetch': ShieldCheck,
};

const RISK_STYLE = {
  low: 'border-slate-200 bg-slate-50 text-slate-700',
  medium: 'border-amber-200 bg-amber-50 text-amber-800',
  high: 'border-rose-200 bg-rose-50 text-rose-700',
};

export function PermissionPreview({
  permissions,
  title = 'Required Permissions',
  compact = false,
}: PermissionPreviewProps) {
  if (permissions.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
        No elevated workspace permissions requested.
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {title && (
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </h4>
          <span className="text-[11px] text-slate-500">
            {permissions.filter((p) => p.requiresApproval).length} approval-gated
          </span>
        </div>
      )}

      <div className="space-y-2">
        {permissions.map((perm) => {
          const Icon = SCOPE_ICON[perm.scope] ?? ShieldCheck;
          return (
            <div
              key={perm.id}
              className={`flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white ${
                compact ? 'p-3' : 'p-3.5'
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    perm.riskLevel === 'high'
                      ? 'bg-rose-50 text-rose-600'
                      : perm.riskLevel === 'medium'
                        ? 'bg-amber-50 text-amber-600'
                        : 'bg-blue-50 text-blue-600'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {perm.label}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                      {perm.scope}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{perm.description}</p>
                  {perm.targetPath && (
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      Target: {perm.targetPath}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${RISK_STYLE[perm.riskLevel]}`}
                >
                  {perm.riskLevel === 'high' && (
                    <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                  )}
                  {perm.riskLevel} risk
                </span>
                {perm.requiresApproval && (
                  <span className="text-[11px] font-medium text-amber-700">
                    Requires approval
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
