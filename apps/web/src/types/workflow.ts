export type WorkflowAudience = 'student' | 'developer' | 'all';

export type PermissionTier = 'read-only' | 'approval-gated' | 'sandboxed';

export type WorkflowStatus = 'active' | 'draft' | 'paused' | 'archived';

export type WorkflowCategory =
  | 'File & Folder Management'
  | 'Documentation & Reports'
  | 'Code Documentation'
  | 'Project Setup'
  | 'Education & Coursework'
  | 'Research & Productivity'
  | 'AI & ML Workflows';

export type WorkflowPermissionScope =
  | 'fs:read'
  | 'fs:write'
  | 'fs:delete'
  | 'exec:command'
  | 'ai:reason'
  | 'net:fetch';

export interface WorkflowPermission {
  id: string;
  scope: WorkflowPermissionScope;
  label: string;
  description: string;
  riskLevel: 'low' | 'medium' | 'high';
  requiresApproval: boolean;
  targetPath?: string;
}

export type WorkflowStepActionType =
  | 'discover'
  | 'plan'
  | 'read'
  | 'transform'
  | 'write'
  | 'delete'
  | 'command'
  | 'verify';

export interface WorkflowStepConfig {
  id: string;
  order: number;
  title: string;
  description: string;
  actionType: WorkflowStepActionType;
  requiresApproval: boolean;
  isDestructive?: boolean;
  estimatedDurationSec?: number;
  adaptationHint?: string;
}

export interface WorkflowInputField {
  name: string;
  label: string;
  type: 'text' | 'textarea' | 'path' | 'select' | 'boolean';
  required: boolean;
  defaultValue?: string;
  placeholder?: string;
  description?: string;
  options?: string[];
}

export interface WorkflowAdaptationPolicy {
  handleMissingFiles: 'ask_user' | 'skip_with_warning' | 'fail';
  adaptFolderStructure: boolean;
  adaptInputFormats: boolean;
  autoRecoveryAttempts: number;
}

export interface WorkflowTemplate {
  id: string;
  slug: string;
  title: string;
  summary: string;
  audience: WorkflowAudience;
  category: string;
  permissionTier: PermissionTier;
  stepsCount: number;
  estimatedTimeSaved: string;
  sampleInstruction: string;
  ringsPackageId?: string;
}

export interface MarketplaceTemplate extends WorkflowTemplate {
  description: string;
  version: string;
  tags: string[];
  steps: WorkflowStepConfig[];
  permissions: WorkflowPermission[];
  inputSchema: WorkflowInputField[];
  defaultInputs: Record<string, string>;
}

export interface UserWorkflow {
  id: string;
  userId: string;
  name: string;
  description: string;
  category: WorkflowCategory | string;
  version: string;
  status: WorkflowStatus;
  sourceType: 'template' | 'ai_generated' | 'custom';
  templateId?: string;
  ringsPackageId?: string;
  naturalLanguagePrompt?: string;
  createdAt: string;
  updatedAt: string;
  lastExecutedAt?: string;
  executionCount: number;
  isPinned?: boolean;
  isDemoPlan?: boolean;
  scheduleLabel?: string;
  steps: WorkflowStepConfig[];
  permissions: WorkflowPermission[];
  inputSchema: WorkflowInputField[];
  defaultInputs: Record<string, string>;
  adaptationPolicy: WorkflowAdaptationPolicy;
}

export interface CreateWorkflowPayload {
  name: string;
  description: string;
  category: string;
  sourceType: 'template' | 'ai_generated' | 'custom';
  templateId?: string;
  naturalLanguagePrompt?: string;
  scheduleLabel?: string;
  isDemoPlan?: boolean;
  steps: WorkflowStepConfig[];
  permissions: WorkflowPermission[];
  inputSchema: WorkflowInputField[];
  defaultInputs: Record<string, string>;
  adaptationPolicy?: WorkflowAdaptationPolicy;
}

export interface AiWorkflowPlanRequest {
  prompt: string;
  category: string;
  selectedResourcePaths: string[];
}

export interface AiWorkflowPlanResponse {
  isDemoFallback: boolean;
  providerLabel: string;
  proposedName: string;
  proposedDescription: string;
  proposedCategory: string;
  scheduleLabel?: string;
  steps: WorkflowStepConfig[];
  permissions: WorkflowPermission[];
  inputSchema: WorkflowInputField[];
  defaultInputs: Record<string, string>;
  adaptationNotes: string[];
}
