export type ExecutionStatus =
  | 'queued'
  | 'running'
  | 'waiting_approval'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ExecutionStepStatus =
  | 'pending'
  | 'running'
  | 'waiting_approval'
  | 'completed'
  | 'failed'
  | 'skipped';

export interface ExecutionStep {
  id: string;
  order: number;
  title: string;
  description: string;
  status: ExecutionStepStatus;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  requiresApproval: boolean;
  isDestructive?: boolean;
  errorMessage?: string;
  recoveryNote?: string;
  adaptationApplied?: string;
  outputSummary?: string;
}

export interface ExecutionLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warning' | 'error' | 'approval' | 'recovery';
  stepId?: string;
  message: string;
  details?: string;
}

export interface GeneratedArtifact {
  id: string;
  name: string;
  path: string;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
}

export interface WorkflowExecution {
  id: string;
  workflowId: string;
  workflowName: string;
  userId: string;
  status: ExecutionStatus;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  progressPercent: number;
  currentStepId?: string;
  triggerSource: 'manual' | 'scheduled';
  inputs: Record<string, string>;
  selectedResourceIds: string[];
  steps: ExecutionStep[];
  logs: ExecutionLogEntry[];
  outputSummary?: string;
  errorMessage?: string;
  generatedFiles: GeneratedArtifact[];
  pendingApprovalId?: string;
  adaptationEvents?: string[];
  isMockExecution?: boolean;
}

export interface StartExecutionPayload {
  workflowId: string;
  inputs: Record<string, string>;
  selectedResourceIds: string[];
  confirmedPermissions: boolean;
}
