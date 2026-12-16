import { Sparkles } from 'lucide-react';
import { TASK_EXAMPLE_SUGGESTIONS } from '@/constants/onboardingOptions';
import type { OnboardingData } from '@/types/onboarding';

interface StepWorkflowRequirementsProps {
  data: OnboardingData;
  onChange: (patch: Partial<OnboardingData>) => void;
  goalsError?: string | null;
  onClearError: () => void;
}

export function StepWorkflowRequirements({
  data,
  onChange,
  goalsError,
  onClearError,
}: StepWorkflowRequirementsProps) {
  const applySuggestion = (suggestion: string) => {
    onChange({ automationGoals: suggestion });
    onClearError();
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <label
          htmlFor="automation-goals"
          className="block text-sm font-medium text-slate-700"
        >
          Primary tasks to automate <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="automation-goals"
          rows={4}
          value={data.automationGoals}
          onChange={(e) => {
            onChange({ automationGoals: e.target.value });
            onClearError();
          }}
          placeholder="Example: I want to organize my college assignments, generate weekly reports and manage project documentation."
          className={[
            'w-full rounded-xl border bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none',
            goalsError
              ? 'border-rose-300 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
              : 'border-slate-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15',
          ].join(' ')}
        />
        {goalsError ? (
          <p className="text-xs font-medium text-rose-600">{goalsError}</p>
        ) : (
          <p className="text-xs text-slate-500">
            Describe your recurring tasks in natural language. We&apos;ll recommend matching
            workflow templates.
          </p>
        )}
      </div>

      {/* Example Suggestions */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
          Example suggestions (click to populate)
        </div>
        <div className="grid gap-2">
          {TASK_EXAMPLE_SUGGESTIONS.map((suggestion) => {
            const isActive = data.automationGoals.trim() === suggestion;
            return (
              <button
                key={suggestion}
                type="button"
                onClick={() => applySuggestion(suggestion)}
                className={[
                  'rounded-xl border px-3.5 py-2.5 text-left text-xs leading-relaxed transition-colors',
                  isActive
                    ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950'
                    : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-slate-300 hover:bg-slate-100/70',
                ].join(' ')}
              >
                “{suggestion}”
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional task description */}
      <div className="space-y-1.5">
        <label
          htmlFor="additional-task-notes"
          className="block text-sm font-medium text-slate-700"
        >
          Additional task description or folder conventions{' '}
          <span className="text-xs font-normal text-slate-400">(optional)</span>
        </label>
        <textarea
          id="additional-task-notes"
          rows={2}
          value={data.additionalTaskNotes}
          onChange={(e) => onChange({ additionalTaskNotes: e.target.value })}
          placeholder="Optional: e.g., Keep reports in Markdown under ~/Workspace/Reports and always ask before deleting files."
          className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
        />
      </div>
    </div>
  );
}
