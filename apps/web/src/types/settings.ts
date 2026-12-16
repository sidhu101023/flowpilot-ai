export type AiProviderKey =
  | 'google_gemini'
  | 'groq'
  | 'openrouter'
  | 'ollama_local'
  | 'openai'
  | 'anthropic';

export interface AiProviderConfig {
  id: AiProviderKey;
  name: string;
  description: string;
  executionMode: 'cloud' | 'local';
  models: string[];
  selectedModel: string;
  status: 'connected' | 'configured' | 'not_configured' | 'unavailable';
  requiresApiKey: boolean;
  hasKeyConfigured: boolean;
}

export interface ActiveSessionInfo {
  id: string;
  device: string;
  location: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface IntegrationInfo {
  id: string;
  name: string;
  category: string;
  description: string;
  status: 'connected' | 'available' | 'coming_soon';
  connectedAccount?: string;
}

export interface UserSettings {
  profile: {
    fullName: string;
    email: string;
    avatarDataUrl?: string;
    roleLabel: string;
    bio?: string;
  };
  preferences: {
    theme: 'light';
    language: string;
    compactMode: boolean;
    defaultWorkflowView: 'grid' | 'list';
    previewPlanBeforeRun: boolean;
    requireApprovalForSensitiveActions: boolean;
  };
  aiSettings: {
    selectedProvider: AiProviderKey;
    selectedModel: string;
    executionLocation: 'local' | 'cloud' | 'hybrid';
    providers: AiProviderConfig[];
  };
  notifications: {
    workflowCompletion: boolean;
    executionFailure: boolean;
    approvalRequired: boolean;
    securityAlerts: boolean;
    desktopNotifications: boolean;
  };
  security: {
    lastPasswordChangeAt?: string;
    activeSessions: ActiveSessionInfo[];
  };
  integrations: IntegrationInfo[];
}
