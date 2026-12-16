export type WorkflowAudience = 'student' | 'developer' | 'all';

export type PermissionTier = 'read-only' | 'approval-gated' | 'sandboxed';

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
