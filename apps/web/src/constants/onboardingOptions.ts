import type {
  AiExecutionLocation,
  AiProviderId,
  OnboardingData,
  OnboardingStepMeta,
  ProfessionalRoleId,
  WorkflowInterestId,
} from '@/types/onboarding';

export const ONBOARDING_STEPS: OnboardingStepMeta[] = [
  {
    stepNumber: 1,
    id: 'personal-info',
    title: 'Personal Information',
    shortLabel: 'Profile',
    description: 'Tell us a bit about yourself so we can personalize your workspace.',
  },
  {
    stepNumber: 2,
    id: 'professional-profile',
    title: 'Professional Profile',
    shortLabel: 'Role',
    description: 'What best describes you?',
  },
  {
    stepNumber: 3,
    id: 'interests',
    title: 'Interests & Preferences',
    shortLabel: 'Interests',
    description: 'Select the workflow categories you want to explore first.',
  },
  {
    stepNumber: 4,
    id: 'workflow-requirements',
    title: 'Workflow Requirements',
    shortLabel: 'Goals',
    description: 'What tasks would you like FlowPilot AI to automate?',
  },
  {
    stepNumber: 5,
    id: 'ai-preferences',
    title: 'AI Preferences',
    shortLabel: 'AI Setup',
    description: 'Choose your preferred execution mode and safety defaults. No API key needed now.',
  },
  {
    stepNumber: 6,
    id: 'completion',
    title: 'Workspace Ready',
    shortLabel: 'Finish',
    description: 'Review your setup and launch your FlowPilot workspace.',
  },
];

export interface RoleOption {
  id: ProfessionalRoleId;
  title: string;
  description: string;
  iconName: 'GraduationCap' | 'Code2' | 'BrainCircuit' | 'Briefcase' | 'Building2' | 'Sparkles';
}

export const PROFESSIONAL_ROLE_OPTIONS: RoleOption[] = [
  {
    id: 'college_student',
    title: 'College Student',
    description: 'Organize coursework, assignments, study notes, and weekly academic reports.',
    iconName: 'GraduationCap',
  },
  {
    id: 'software_developer',
    title: 'Software Developer',
    description: 'Automate project scaffolding, repository hygiene, docs, and release summaries.',
    iconName: 'Code2',
  },
  {
    id: 'ai_ml_engineer',
    title: 'AI/ML Engineer',
    description: 'Streamline experiment logs, dataset prep, evaluation reports, and repo workflows.',
    iconName: 'BrainCircuit',
  },
  {
    id: 'freelancer',
    title: 'Freelancer',
    description: 'Standardize client deliverables, weekly updates, proposals, and folder structures.',
    iconName: 'Briefcase',
  },
  {
    id: 'working_professional',
    title: 'Working Professional',
    description: 'Reduce repetitive desktop routines, report drafting, and file organization.',
    iconName: 'Building2',
  },
  {
    id: 'other',
    title: 'Other',
    description: 'Customize FlowPilot AI around your own personal or team desktop workflows.',
    iconName: 'Sparkles',
  },
];

export interface InterestOption {
  id: WorkflowInterestId;
  title: string;
  description: string;
  iconName:
    | 'BookOpen'
    | 'Terminal'
    | 'Cpu'
    | 'FileText'
    | 'FolderKanban'
    | 'SearchCheck'
    | 'Workflow';
}

export const WORKFLOW_INTEREST_OPTIONS: InterestOption[] = [
  {
    id: 'education_learning',
    title: 'Education and Learning',
    description: 'Assignment trackers, lecture note summaries, and exam prep packs.',
    iconName: 'BookOpen',
  },
  {
    id: 'programming_development',
    title: 'Programming and Development',
    description: 'Project initialization, linting checks, and commit changelogs.',
    iconName: 'Terminal',
  },
  {
    id: 'ai_machine_learning',
    title: 'AI and Machine Learning',
    description: 'Model evaluation logs, prompt testing, and benchmark reports.',
    iconName: 'Cpu',
  },
  {
    id: 'documentation_reports',
    title: 'Documentation and Reports',
    description: 'README updates, weekly status digests, and structured Markdown docs.',
    iconName: 'FileText',
  },
  {
    id: 'file_folder_management',
    title: 'File and Folder Management',
    description: 'Smart desktop sorting, archive cleanup, and naming conventions.',
    iconName: 'FolderKanban',
  },
  {
    id: 'research_productivity',
    title: 'Research and Productivity',
    description: 'Paper synthesis, citation organization, and daily focus briefs.',
    iconName: 'SearchCheck',
  },
  {
    id: 'business_automation',
    title: 'Business Automation',
    description: 'Client onboarding folders, invoice logs, and recurring summaries.',
    iconName: 'Workflow',
  },
];

export const TASK_EXAMPLE_SUGGESTIONS: string[] = [
  'I want to organize my college assignments, generate weekly reports and manage project documentation.',
  'Automatically scaffold new TypeScript repositories with READMEs, test folders, and weekly dev progress summaries.',
  'Sort downloaded research PDFs by course or topic and produce structured study guides every Friday.',
  'Scan project directories to refresh API documentation and generate clean release changelogs with approval gates.',
];

export const AI_PROVIDER_OPTIONS: Array<{
  id: AiProviderId;
  label: string;
  description: string;
}> = [
  {
    id: 'decide_later',
    label: 'Configure later in Settings',
    description: 'Start with recommended defaults and connect a provider whenever ready.',
  },
  {
    id: 'openai',
    label: 'OpenAI (GPT models)',
    description: 'Strong general reasoning and structured tool planning.',
  },
  {
    id: 'anthropic',
    label: 'Anthropic (Claude models)',
    description: 'Ideal for long-context codebases and technical documentation.',
  },
  {
    id: 'google_gemini',
    label: 'Google Gemini',
    description: 'Fast multimodal reasoning across documents and repositories.',
  },
  {
    id: 'ollama_local',
    label: 'Ollama (Local Models)',
    description: 'Run open-weights models privately on your own workstation.',
  },
  {
    id: 'azure_openai',
    label: 'Azure OpenAI',
    description: 'Enterprise-managed endpoints for organization workspaces.',
  },
];

export const AI_EXECUTION_LOCATIONS: Array<{
  id: AiExecutionLocation;
  title: string;
  description: string;
}> = [
  {
    id: 'hybrid',
    title: 'Hybrid (Recommended)',
    description: 'Use fast local execution for file ops and cloud reasoning when needed.',
  },
  {
    id: 'local',
    title: 'Local AI First',
    description: 'Keep prompts and context on your machine using local models.',
  },
  {
    id: 'cloud',
    title: 'Cloud AI',
    description: 'Use hosted frontier models for complex multi-step planning.',
  },
];

export const LANGUAGE_OPTIONS: string[] = [
  'English',
  'Spanish',
  'French',
  'German',
  'Hindi',
  'Japanese',
  'Portuguese',
  'Mandarin Chinese',
];

export function detectDefaultTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function createInitialOnboardingData(fullName = ''): OnboardingData {
  return {
    fullName,
    avatarDataUrl: '',
    country: '',
    timezone: detectDefaultTimezone(),
    professionalRole: '',
    interests: [],
    automationGoals: '',
    additionalTaskNotes: '',
    preferredProvider: 'decide_later',
    aiExecutionLocation: 'hybrid',
    language: 'English',
    executionPreferences: {
      requireApprovalForSensitiveActions: true,
      previewExecutionPlanBeforeRun: true,
      saveDetailedActivityLogs: true,
      desktopNotifications: false,
    },
  };
}
