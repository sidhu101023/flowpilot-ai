export type NotificationType =
  | 'workflow_completed'
  | 'workflow_failed'
  | 'approval_required'
  | 'workflow_waiting'
  | 'security_event';

export interface PortalNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  actionUrl?: string;
  executionId?: string;
  workflowId?: string;
}
