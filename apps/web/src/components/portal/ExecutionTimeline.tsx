import {
  CheckCircle2,
  Clock,
  Compass,
  Loader2,
  ShieldAlert,
  SkipForward,
  XCircle,
} from 'lucide-react';
import type { ExecutionStep } from '@/types/execution';
import { formatDuration } from '@/utils/formatters';

interface ExecutionTimelineProps {
  steps: ExecutionStep[];
}

export function ExecutionTimeline({ steps }: ExecutionTimelineProps) {
  return (
    <ol className="space-y-4">
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;

        let icon = <Clock className="h-4 w-4 text-slate-400" />;
        let ringClass = 'border-slate-200 bg-slate-50';
        if (step.status === 'completed') {
          icon = <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
          ringClass = 'border-emerald-200 bg-emerald-50';
        } else if (step.status === 'running') {
          icon = <Loader2 className="h-4 w-4 animate-spin text-blue-600" />;
          ringClass = 'border-blue-200 bg-blue-50';
        } else if (step.status === 'waiting_approval') {
          icon = <ShieldAlert className="h-4 w-4 text-amber-600" />;
          ringClass = 'border-amber-200 bg-amber-50';
        } else if (step.status === 'failed') {
          icon = <XCircle className="h-4 w-4 text-rose-600" />;
          ringClass = 'border-rose-200 bg-rose-50';
        } else if (step.status === 'skipped') {
          icon = <SkipForward className="h-4 w-4 text-slate-400" />;
          ringClass = 'border-slate-200 bg-slate-100';
        }

        return (
          <li key={step.id} className="relative flex gap-3.5">
            {!isLast && (
              <span
                aria-hidden="true"
                className="absolute left-4 top-9 bottom-0 -mb-4 w-px bg-slate-200"
              />
            )}

            <div
              className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${ringClass}`}
            >
              {icon}
            </div>

            <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white p-3.5 shadow-subtle">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-slate-400">
                    #{step.order}
                  </span>
                  <h4 className="text-sm font-semibold text-slate-900">
                    {step.title}
                  </h4>
                  {step.requiresApproval && (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                      Approval Gate
                    </span>
                  )}
                  {step.isDestructive && (
                    <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                      Destructive Safeguard
                    </span>
                  )}
                </div>
                {step.durationMs !== undefined && (
                  <span className="font-mono text-[11px] text-slate-500">
                    {formatDuration(step.durationMs)}
                  </span>
                )}
              </div>

              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {step.description}
              </p>

              {step.adaptationApplied && (
                <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs text-indigo-800">
                  <Compass className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>Adaptation: {step.adaptationApplied}</span>
                </div>
              )}

              {step.outputSummary && (
                <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                  {step.outputSummary}
                </p>
              )}

              {step.errorMessage && (
                <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs text-rose-800">
                  <p className="font-semibold">{step.errorMessage}</p>
                  {step.recoveryNote && (
                    <p className="mt-1 text-rose-700">{step.recoveryNote}</p>
                  )}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
