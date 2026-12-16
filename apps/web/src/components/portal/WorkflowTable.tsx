import { Link } from 'react-router-dom';
import { Copy, Download, Play, Settings2, Trash2 } from 'lucide-react';
import type { UserWorkflow } from '@/types/workflow';
import { formatDateTime, formatRelativeTime } from '@/utils/formatters';
import { StatusBadge } from './StatusBadge';
import type { WorkflowActionHandlers } from './WorkflowCard';

interface WorkflowTableProps extends WorkflowActionHandlers {
  workflows: UserWorkflow[];
}

export function WorkflowTable({
  workflows,
  onExecute,
  onEdit,
  onDuplicate,
  onExport,
  onDelete,
}: WorkflowTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-subtle">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Workflow</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Executions</th>
              <th className="px-4 py-3">Last Executed</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {workflows.map((wf) => (
              <tr key={wf.id} className="transition-colors hover:bg-slate-50/80">
                <td className="px-4 py-3.5">
                  <Link
                    to={`/dashboard/workflows/${wf.id}`}
                    className="font-semibold text-slate-900 hover:text-blue-600"
                  >
                    {wf.name}
                  </Link>
                  <p className="mt-0.5 line-clamp-1 max-w-xs text-xs text-slate-500">
                    {wf.description}
                  </p>
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    {wf.category}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <StatusBadge status={wf.status} />
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-700">
                  {wf.executionCount}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                  {formatRelativeTime(wf.lastExecutedAt)}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">
                  {formatDateTime(wf.createdAt)}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onExecute(wf)}
                      title="Run Workflow"
                      aria-label={`Run ${wf.name}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-950"
                    >
                      <Play className="h-3 w-3" />
                      Run
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(wf)}
                      title="Edit Configuration"
                      aria-label={`Edit ${wf.name}`}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Settings2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicate(wf)}
                      title="Duplicate"
                      aria-label={`Duplicate ${wf.name}`}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onExport(wf)}
                      title="Export"
                      aria-label={`Export ${wf.name}`}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(wf)}
                      title="Delete"
                      aria-label={`Delete ${wf.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
