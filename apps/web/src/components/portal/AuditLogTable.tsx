import { Link } from 'react-router-dom';
import { Eye, Lock } from 'lucide-react';
import type { AuditLogEntry } from '@/types/audit';
import { formatDateTime } from '@/utils/formatters';
import { StatusBadge } from './StatusBadge';

interface AuditLogTableProps {
  entries: AuditLogEntry[];
  onInspectEntry?: (entry: AuditLogEntry) => void;
}

export function AuditLogTable({ entries, onInspectEntry }: AuditLogTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-subtle">
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
          <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          Immutable Audit Trail (Read-Only)
        </span>
        <span>{entries.length} records</span>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50/60 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Workflow</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Execution ID</th>
              <th className="px-4 py-3 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {entries.map((entry) => (
              <tr key={entry.id} className="transition-colors hover:bg-slate-50/80">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">
                  {formatDateTime(entry.timestamp)}
                </td>
                <td className="px-4 py-3 font-medium text-slate-900">
                  {entry.workflowId ? (
                    <Link
                      to={`/dashboard/workflows/${entry.workflowId}`}
                      className="hover:text-blue-600 hover:underline"
                    >
                      {entry.workflowName}
                    </Link>
                  ) : (
                    entry.workflowName
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-700">
                  {entry.actionLabel}
                </td>
                <td className="max-w-md px-4 py-3 text-xs leading-relaxed text-slate-600">
                  {entry.description}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <StatusBadge status={entry.status} />
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">
                  {entry.executionId ? (
                    <Link
                      to={`/dashboard/executions/${entry.executionId}`}
                      className="text-blue-600 hover:underline"
                    >
                      {entry.executionId}
                    </Link>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  {onInspectEntry && (
                    <button
                      type="button"
                      onClick={() => onInspectEntry(entry)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      View
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
