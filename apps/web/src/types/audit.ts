export type AuditActionType =
  | 'execution_started'
  | 'execution_completed'
  | 'execution_failed'
  | 'execution_cancelled'
  | 'approval_granted'
  | 'approval_rejected'
  | 'workflow_created'
  | 'workflow_updated'
  | 'workflow_deleted'
  | 'workflow_exported'
  | 'file_uploaded'
  | 'folder_created'
  | 'security_event';

export type AuditStatus = 'success' | 'warning' | 'failure' | 'blocked';

export interface AuditLogEntry {
  id: string;
  userId: string;
  timestamp: string;
  workflowId?: string;
  workflowName: string;
  executionId?: string;
  action: AuditActionType;
  actionLabel: string;
  description: string;
  status: AuditStatus;
  actor: string;
  metadata?: Record<string, string | number | boolean>;
  immutable: true;
}
