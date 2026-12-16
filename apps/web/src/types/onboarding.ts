export type ProfessionalRoleId =
  | 'college_student'
  | 'software_developer'
  | 'ai_ml_engineer'
  | 'freelancer'
  | 'working_professional'
  | 'other';

export type WorkflowInterestId =
  | 'education_learning'
  | 'programming_development'
  | 'ai_machine_learning'
  | 'documentation_reports'
  | 'file_folder_management'
  | 'research_productivity'
  | 'business_automation';

export type AiExecutionLocation = 'local' | 'cloud' | 'hybrid';

export type AiProviderId =
  | 'decide_later'
  | 'openai'
  | 'anthropic'
  | 'google_gemini'
  | 'ollama_local'
  | 'azure_openai';

export interface ExecutionPreferences {
  requireApprovalForSensitiveActions: boolean;
  previewExecutionPlanBeforeRun: boolean;
  saveDetailedActivityLogs: boolean;
  desktopNotifications: boolean;
}

export interface OnboardingData {
  // Step 1 — Personal Information
  fullName: string;
  avatarDataUrl: string;
  country: string;
  timezone: string;

  // Step 2 — Professional Profile
  professionalRole: ProfessionalRoleId | '';

  // Step 3 — Interests and Preferences
  interests: WorkflowInterestId[];

  // Step 4 — Workflow Requirements
  automationGoals: string;
  additionalTaskNotes: string;

  // Step 5 — AI Preferences
  preferredProvider: AiProviderId;
  aiExecutionLocation: AiExecutionLocation;
  language: string;
  executionPreferences: ExecutionPreferences;
}

export interface OnboardingStepMeta {
  stepNumber: number;
  id: string;
  title: string;
  shortLabel: string;
  description: string;
}
