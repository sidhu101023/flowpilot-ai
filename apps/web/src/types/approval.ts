export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface ApprovalRequest {
  id: string;
  executionId: string;
  workflowId: string;
  workflowName: string;
  stepId: string;
  stepTitle: string;
  userId: string;
  actionSummary: string;
  reason: string;
  affectedPaths: string[];
  permissionRequired: string;
  riskLevel: 'medium' | 'high';
  isDestructive: boolean;
  consequences: string[];
  status: ApprovalStatus;
  requestedAt: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface ApprovalDecisionPayload {
  decision: 'approved' | 'rejected';
  note?: string;
  destructiveConfirmed?: boolean;
}
