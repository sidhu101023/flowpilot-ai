import { Link } from 'react-router-dom';
import {
  CalendarClock,
  Copy,
  Download,
  Layers,
  Play,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import type { UserWorkflow } from '@/types/workflow';
import { formatRelativeTime } from '@/utils/formatters';
import { StatusBadge } from './StatusBadge';

export interface WorkflowActionHandlers {
  onOpenDetails: (workflow: UserWorkflow) => void;
  onExecute: (workflow: UserWorkflow) => void;
  onEdit: (workflow: UserWorkflow) => void;
  onDuplicate: (workflow: UserWorkflow) => void;
  onExport: (workflow: UserWorkflow) => void;
  onDelete: (workflow: UserWorkflow) => void;
}

interface WorkflowCardProps extends WorkflowActionHandlers {
  workflow: UserWorkflow;
}

export function WorkflowCard({
  workflow,
  onOpenDetails,
  onExecute,
  onEdit,
  onDuplicate,
  onExport,
  onDelete,
}: WorkflowCardProps) {
  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle transition-all hover:border-slate-300 hover:shadow-card">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
              {workflow.category}
            </span>
            {workflow.sourceType === 'ai_generated' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                AI Plan
              </span>
            )}
          </div>
          <StatusBadge status={workflow.status} />
        </div>

        <Link
          to={`/dashboard/workflows/${workflow.id}`}
          className="mt-3 block text-base font-semibold text-slate-900 transition-colors hover:text-blue-600"
        >
          {workflow.name}
        </Link>
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
          {workflow.description}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Layers className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {workflow.steps.length} steps
          </span>
          <span>{workflow.executionCount} runs</span>
          <span>Last run: {formatRelativeTime(workflow.lastExecutedAt)}</span>
        </div>

        {workflow.scheduleLabel && (
          <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
            <CalendarClock className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
            {workflow.scheduleLabel}
          </p>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
        <div className="flex items-center gap-1.5">
          <PrimaryButton
            size="sm"
            onClick={() => onExecute(workflow)}
            leftIcon={<Play className="h-3.5 w-3.5" />}
          >
            Run
          </PrimaryButton>
          <button
            type="button"
            onClick={() => onOpenDetails(workflow)}
            className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Details
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(workflow)}
            title="Edit Configuration"
            aria-label={`Edit ${workflow.name}`}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
          >
            <Settings2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDuplicate(workflow)}
            title="Duplicate Workflow"
            aria-label={`Duplicate ${workflow.name}`}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onExport(workflow)}
            title="Export JSON"
            aria-label={`Export ${workflow.name}`}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(workflow)}
            title="Delete Workflow"
            aria-label={`Delete ${workflow.name}`}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
