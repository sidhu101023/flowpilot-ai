import {
  BookOpen,
  Cpu,
  FileText,
  FolderKanban,
  SearchCheck,
  Terminal,
  Workflow,
} from 'lucide-react';
import { SelectionCard } from '@/components/common/SelectionCard';
import {
  WORKFLOW_INTEREST_OPTIONS,
  type InterestOption,
} from '@/constants/onboardingOptions';
import type { WorkflowInterestId } from '@/types/onboarding';

const INTEREST_ICONS: Record<InterestOption['iconName'], typeof BookOpen> = {
  BookOpen,
  Terminal,
  Cpu,
  FileText,
  FolderKanban,
  SearchCheck,
  Workflow,
};

interface StepInterestsProps {
  selectedInterests: WorkflowInterestId[];
  onToggle: (interestId: WorkflowInterestId) => void;
}

export function StepInterests({ selectedInterests, onToggle }: StepInterestsProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Select all workflow areas you would like to see first.</span>
        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700">
          {selectedInterests.length} selected
        </span>
      </div>

      <div
        role="group"
        aria-label="Workflow interests"
        className="grid gap-3.5 sm:grid-cols-2"
      >
        {WORKFLOW_INTEREST_OPTIONS.map((option) => {
          const Icon = INTEREST_ICONS[option.iconName];
          const isSelected = selectedInterests.includes(option.id);
          return (
            <SelectionCard
              key={option.id}
              title={option.title}
              description={option.description}
              icon={<Icon className="h-5 w-5" />}
              selected={isSelected}
              onSelect={() => onToggle(option.id)}
              selectionMode="multiple"
            />
          );
        })}
      </div>
    </div>
  );
}
