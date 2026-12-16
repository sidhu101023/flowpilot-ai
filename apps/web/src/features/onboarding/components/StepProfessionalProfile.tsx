import {
  BrainCircuit,
  Briefcase,
  Building2,
  Code2,
  GraduationCap,
  Sparkles,
} from 'lucide-react';
import { SelectionCard } from '@/components/common/SelectionCard';
import {
  PROFESSIONAL_ROLE_OPTIONS,
  type RoleOption,
} from '@/constants/onboardingOptions';
import type { ProfessionalRoleId } from '@/types/onboarding';

const ROLE_ICONS: Record<RoleOption['iconName'], typeof GraduationCap> = {
  GraduationCap,
  Code2,
  BrainCircuit,
  Briefcase,
  Building2,
  Sparkles,
};

interface StepProfessionalProfileProps {
  selectedRole: ProfessionalRoleId | '';
  onSelect: (roleId: ProfessionalRoleId) => void;
}

export function StepProfessionalProfile({
  selectedRole,
  onSelect,
}: StepProfessionalProfileProps) {
  return (
    <div role="radiogroup" aria-label="What best describes you?" className="grid gap-3.5 sm:grid-cols-2">
      {PROFESSIONAL_ROLE_OPTIONS.map((option) => {
        const Icon = ROLE_ICONS[option.iconName];
        return (
          <SelectionCard
            key={option.id}
            title={option.title}
            description={option.description}
            icon={<Icon className="h-5 w-5" />}
            selected={selectedRole === option.id}
            onSelect={() => onSelect(option.id)}
            selectionMode="single"
          />
        );
      })}
    </div>
  );
}
