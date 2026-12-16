import { Cloud, Cpu, Layers } from 'lucide-react';
import { SelectionCard } from '@/components/common/SelectionCard';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import {
  AI_EXECUTION_LOCATIONS,
  AI_PROVIDER_OPTIONS,
  LANGUAGE_OPTIONS,
} from '@/constants/onboardingOptions';
import type {
  AiExecutionLocation,
  AiProviderId,
  ExecutionPreferences,
  OnboardingData,
} from '@/types/onboarding';

const LOCATION_ICONS: Record<AiExecutionLocation, typeof Cpu> = {
  local: Cpu,
  cloud: Cloud,
  hybrid: Layers,
};

interface StepAiPreferencesProps {
  data: OnboardingData;
  onChange: (patch: Partial<OnboardingData>) => void;
}

export function StepAiPreferences({ data, onChange }: StepAiPreferencesProps) {
  const toggleExecutionPref = (key: keyof ExecutionPreferences) => {
    onChange({
      executionPreferences: {
        ...data.executionPreferences,
        [key]: !data.executionPreferences[key],
      },
    });
  };

  return (
    <div className="space-y-6">
      <AlertBanner variant="info" title="No API key required right now">
        You can skip provider keys during onboarding. Provider credentials and model routing
        can be configured anytime in Settings once your workspace is live.
      </AlertBanner>

      {/* Local vs Cloud AI Preference */}
      <div className="space-y-2.5">
        <p className="text-sm font-medium text-slate-800">
          Local AI or Cloud AI preference
        </p>
        <div
          role="radiogroup"
          aria-label="Local AI or Cloud AI preference"
          className="grid gap-3 sm:grid-cols-3"
        >
          {AI_EXECUTION_LOCATIONS.map((loc) => {
            const Icon = LOCATION_ICONS[loc.id];
            return (
              <SelectionCard
                key={loc.id}
                title={loc.title}
                description={loc.description}
                icon={<Icon className="h-4 w-4" />}
                selected={data.aiExecutionLocation === loc.id}
                onSelect={() => onChange({ aiExecutionLocation: loc.id })}
                selectionMode="single"
              />
            );
          })}
        </div>
      </div>

      {/* Preferred Provider & Language */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="ai-provider"
            className="block text-sm font-medium text-slate-700"
          >
            Preferred AI provider{' '}
            <span className="text-xs font-normal text-slate-400">(optional)</span>
          </label>
          <select
            id="ai-provider"
            value={data.preferredProvider}
            onChange={(e) =>
              onChange({ preferredProvider: e.target.value as AiProviderId })
            }
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 hover:border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
          >
            {AI_PROVIDER_OPTIONS.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-500">
            {
              AI_PROVIDER_OPTIONS.find((p) => p.id === data.preferredProvider)
                ?.description
            }
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="preferred-language"
            className="block text-sm font-medium text-slate-700"
          >
            Language preference
          </label>
          <select
            id="preferred-language"
            value={data.language}
            onChange={(e) => onChange({ language: e.target.value })}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 hover:border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
          >
            {LANGUAGE_OPTIONS.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-500">
            Used for workflow plans, generated summaries, and UI copy.
          </p>
        </div>
      </div>

      {/* Basic Workflow Execution Preferences */}
      <div className="space-y-2.5">
        <p className="text-sm font-medium text-slate-800">
          Basic workflow execution preferences
        </p>
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
          {(
            [
              {
                key: 'requireApprovalForSensitiveActions',
                title: 'Require explicit approval for sensitive actions',
                desc: 'Pause before modifying files, overwriting docs, or running terminal commands.',
              },
              {
                key: 'previewExecutionPlanBeforeRun',
                title: 'Preview AI execution plan before starting',
                desc: 'Inspect generated multi-step plans before the agent executes step 1.',
              },
              {
                key: 'saveDetailedActivityLogs',
                title: 'Save detailed execution activity logs',
                desc: 'Maintain an auditable history of actions, outputs, and approvals.',
              },
              {
                key: 'desktopNotifications',
                title: 'Enable desktop completion notifications',
                desc: 'Get notified when a long-running workflow finishes or requests approval.',
              },
            ] as Array<{
              key: keyof ExecutionPreferences;
              title: string;
              desc: string;
            }>
          ).map((item) => {
            const checked = data.executionPreferences[item.key];
            return (
              <label
                key={item.key}
                className="flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors hover:bg-white"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleExecutionPref(item.key)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="flex-1">
                  <span className="block text-xs font-semibold text-slate-900 sm:text-sm">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">{item.desc}</span>
                </span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
