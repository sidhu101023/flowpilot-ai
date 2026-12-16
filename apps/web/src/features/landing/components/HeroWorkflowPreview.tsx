import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FolderOpen,
  Play,
  ShieldAlert,
  Sparkles,
  Terminal,
} from 'lucide-react';

type PreviewMode = 'student' | 'developer';

const PREVIEW_SCENARIOS: Record<
  PreviewMode,
  {
    templateName: string;
    packageId: string;
    instruction: string;
    steps: Array<{ label: string; status: 'done' | 'awaiting' | 'queued' }>;
    approvalAction: string;
    approvalDetail: string;
    logs: string[];
  }
> = {
  student: {
    templateName: 'Semester Assignment Organizer',
    packageId: 'rings.edu.assignment-organizer',
    instruction:
      'Sort downloaded CS-301 and MATH-204 files into ~/Studies/Fall2026 and generate a weekly deadline checklist.',
    steps: [
      { label: 'Scan ~/Downloads for course PDFs & archives', status: 'done' },
      { label: 'Extract due dates & build task plan', status: 'done' },
      { label: 'Write 6 organized files & checklist.md', status: 'awaiting' },
      { label: 'Record run summary in activity log', status: 'queued' },
    ],
    approvalAction: 'Approve file organization in ~/Studies/Fall2026',
    approvalDetail: 'Creates 2 course subfolders and moves 6 matched files (0 deletions).',
    logs: [
      '[14:21:02] Matched 6 files across CS-301 and MATH-204',
      '[14:21:04] Plan generated (4 steps, 1 approval gate)',
      '[14:21:05] Waiting for user approval before writing files...',
    ],
  },
  developer: {
    templateName: 'Codebase Documentation Sync',
    packageId: 'rings.dev.docs-sync',
    instruction:
      'Inspect recent changes in src/services/ and draft updated API notes in docs/architecture.md.',
    steps: [
      { label: 'Inspect module exports & service contracts', status: 'done' },
      { label: 'Compare against existing docs/architecture.md', status: 'done' },
      { label: 'Apply proposed Markdown diff to docs/', status: 'awaiting' },
      { label: 'Generate weekly dev digest entry', status: 'queued' },
    ],
    approvalAction: 'Approve write to docs/architecture.md',
    approvalDetail: 'Updates 2 endpoint sections (+34 lines, -6 lines) with diff preview.',
    logs: [
      '[14:24:10] Parsed 4 TypeScript service modules',
      '[14:24:12] Prepared documentation diff for review',
      '[14:24:13] Paused at permission gate: awaiting approval...',
    ],
  },
};

export function HeroWorkflowPreview() {
  const [mode, setMode] = useState<PreviewMode>('student');
  const [approved, setApproved] = useState(false);

  const scenario = PREVIEW_SCENARIOS[mode];

  const handleModeChange = (nextMode: PreviewMode) => {
    setMode(nextMode);
    setApproved(false);
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white shadow-elevated">
      {/* Window chrome */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3 rounded-t-2xl">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          </div>
          <span className="ml-1.5 text-xs font-medium text-slate-600">
            FlowPilot Desktop Companion
          </span>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => handleModeChange('student')}
            className={[
              'rounded-md px-2.5 py-1 font-medium transition-colors',
              mode === 'student'
                ? 'bg-navy-900 text-white'
                : 'text-slate-600 hover:text-slate-900',
            ].join(' ')}
          >
            Student Flow
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('developer')}
            className={[
              'rounded-md px-2.5 py-1 font-medium transition-colors',
              mode === 'developer'
                ? 'bg-navy-900 text-white'
                : 'text-slate-600 hover:text-slate-900',
            ].join(' ')}
          >
            Developer Flow
          </button>
        </div>
      </div>

      {/* Active workflow body */}
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-medium text-indigo-700">
                {scenario.packageId}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {approved ? 'Completed' : 'Awaiting Approval'}
              </span>
            </div>
            <h3 className="mt-1.5 text-sm font-semibold text-slate-900 sm:text-base">
              {scenario.templateName}
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <FolderOpen className="h-3.5 w-3.5" />
            Local Workspace
          </span>
        </div>

        {/* Natural language input box */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            Task Instruction
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-700">
            “{scenario.instruction}”
          </p>
        </div>

        {/* Execution Plan */}
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            AI Execution Plan
          </p>
          <ul className="space-y-1.5">
            {scenario.steps.map((step, index) => {
              const effectiveStatus = approved ? 'done' : step.status;
              return (
                <li
                  key={step.label}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-white px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {effectiveStatus === 'done' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : effectiveStatus === 'awaiting' ? (
                      <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
                    ) : (
                      <Clock className="h-4 w-4 shrink-0 text-slate-300" />
                    )}
                    <span className="truncate font-medium text-slate-800">
                      {index + 1}. {step.label}
                    </span>
                  </div>
                  <span
                    className={[
                      'shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                      effectiveStatus === 'done'
                        ? 'bg-emerald-50 text-emerald-700'
                        : effectiveStatus === 'awaiting'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-500',
                    ].join(' ')}
                  >
                    {effectiveStatus === 'done'
                      ? 'Done'
                      : effectiveStatus === 'awaiting'
                        ? 'Gate'
                        : 'Next'}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Permission Gate */}
        <div
          className={[
            'rounded-xl border p-3 transition-colors',
            approved
              ? 'border-emerald-200 bg-emerald-50/70'
              : 'border-indigo-200 bg-indigo-50/60',
          ].join(' ')}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                {approved ? 'Permission Granted — Execution Complete' : scenario.approvalAction}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600">
                {approved
                  ? 'All 4 steps finished cleanly and logged to workspace history.'
                  : scenario.approvalDetail}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setApproved((prev) => !prev)}
              className={[
                'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                approved
                  ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                  : 'bg-navy-900 text-white hover:bg-indigo-950',
              ].join(' ')}
            >
              <Play className="h-3 w-3" />
              {approved ? 'Reset Preview' : 'Approve & Run'}
            </button>
          </div>
        </div>

        {/* Activity log */}
        <div className="rounded-xl bg-navy-900 p-3 font-mono text-[11px] text-slate-300">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
            <Terminal className="h-3 w-3 text-indigo-400" />
            Activity Log
          </div>
          {scenario.logs.map((line) => (
            <p key={line} className="truncate leading-relaxed">
              {line}
            </p>
          ))}
          {approved && (
            <p className="truncate leading-relaxed text-emerald-400">
              [14:24:18] Approved by user • Workflow finished with 0 errors
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
