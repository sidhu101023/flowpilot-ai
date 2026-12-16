import type { ExecutionLogEntry, ExecutionStatus, ExecutionStep } from './execution';
import type { PermissionTier } from './workflow';

export type PermissionModule =
  | 'users'
  | 'organizations'
  | 'workflows'
  | 'executions'
  | 'integrations'
  | 'audit_logs'
  | 'system_settings';

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'manage';

export type RolePermissionMatrix = Record<
  PermissionModule,
  Record<PermissionAction, boolean>
>;

export type SystemRoleId = 'super_admin' | 'org_admin' | 'manager' | 'member';

export interface PlatformRole {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  grantsAdminPortal: boolean;
  permissions: RolePermissionMatrix;
  createdAt: string;
  updatedAt: string;
}

export type AdminUserStatus = 'active' | 'suspended' | 'pending';

export interface AdminUserRecord {
  id: string;
  fullName: string;
  email: string;
  roleId: string;
  roleName: string;
  accountRole: 'user' | 'admin';
  organizationId?: string;
  organizationName?: string;
  registrationDate: string;
  lastActiveAt?: string;
  status: AdminUserStatus;
  workflowsCount: number;
  executionsCount: number;
}

export interface AdminUserDetails extends AdminUserRecord {
  recentWorkflows: Array<{
    id: string;
    name: string;
    category: string;
    status: string;
    executionCount: number;
    lastExecutedAt?: string;
  }>;
  recentExecutions: Array<{
    id: string;
    workflowName: string;
    status: ExecutionStatus;
    startedAt: string;
    durationMs?: number;
  }>;
  recentAuditEvents: AdminAuditLog[];
}

export type OrganizationType = 'College' | 'Company' | 'Team';
export type OrganizationStatus = 'active' | 'inactive';

export interface OrganizationRecord {
  id: string;
  name: string;
  type: OrganizationType;
  description: string;
  adminUserId: string;
  adminName: string;
  adminEmail: string;
  totalMembers: number;
  activeWorkflows: number;
  totalExecutions: number;
  createdAt: string;
  status: OrganizationStatus;
}

export interface OrganizationDetails extends OrganizationRecord {
  members: AdminUserRecord[];
  workflows: AdminWorkflowRecord[];
  activity: AdminAuditLog[];
}

export type WorkflowPublicationStatus =
  | 'published'
  | 'unpublished'
  | 'disabled'
  | 'draft';

export interface WorkflowVersionRecord {
  version: string;
  changelog: string;
  publishedAt: string;
  publishedBy: string;
}

export interface AdminWorkflowRecord {
  id: string;
  name: string;
  description: string;
  category: string;
  createdBy: string;
  createdByEmail: string;
  organizationId?: string;
  organizationName?: string;
  version: string;
  installations: number;
  totalExecutions: number;
  successfulExecutions: number;
  successRate: number;
  publicationStatus: WorkflowPublicationStatus;
  permissionTier: PermissionTier;
  stepsCount: number;
  ringsPackageId?: string;
  disableReason?: string;
  createdAt: string;
  updatedAt: string;
  versionHistory: WorkflowVersionRecord[];
}

export interface AdminExecutionApproval {
  id: string;
  stepTitle: string;
  actionSummary: string;
  permissionRequired: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  decidedAt?: string;
  decidedBy?: string;
  decisionNote?: string;
  isDestructive?: boolean;
}

export interface AdminExecutionRecord {
  id: string;
  workflowId: string;
  workflowName: string;
  executedById: string;
  executedByName: string;
  executedByEmail: string;
  organizationId?: string;
  organizationName: string;
  startTime: string;
  endedAt?: string;
  durationMs?: number;
  status: ExecutionStatus;
  progressPercent: number;
  currentStepId?: string;
  triggerSource: 'manual' | 'scheduled';
  steps: ExecutionStep[];
  logs: ExecutionLogEntry[];
  approvals: AdminExecutionApproval[];
  errorMessage?: string;
  outputSummary?: string;
}

export type IntegrationCategory =
  | 'AI Providers'
  | 'Local AI Models'
  | 'File System Tools'
  | 'Desktop Applications'
  | 'External APIs'
  | 'Rings Integration';

export type IntegrationStatus =
  | 'connected'
  | 'configured'
  | 'not_configured'
  | 'disabled'
  | 'error';

export interface AdminIntegration {
  id: string;
  name: string;
  category: IntegrationCategory;
  description: string;
  enabled: boolean;
  status: IntegrationStatus;
  endpointUrl?: string;
  modelName?: string;
  supportedTools: string[];
  requiresSecret: boolean;
  hasSecretConfigured: boolean;
  maskedCredentialHint?: string;
  lastSyncAt?: string;
  lastError?: string;
  config: Record<string, string | number | boolean>;
}

export type AdminAuditEventType =
  | 'user_login'
  | 'user_logout'
  | 'account_created'
  | 'user_updated'
  | 'user_suspended'
  | 'user_reactivated'
  | 'role_changed'
  | 'role_created'
  | 'role_updated'
  | 'org_created'
  | 'org_updated'
  | 'org_status_changed'
  | 'workflow_published'
  | 'workflow_unpublished'
  | 'workflow_disabled'
  | 'workflow_updated'
  | 'workflow_installed'
  | 'workflow_executed'
  | 'approval_granted'
  | 'approval_rejected'
  | 'execution_cancelled'
  | 'integration_updated'
  | 'settings_updated'
  | 'security_event';

export type AuditResultStatus = 'success' | 'failure' | 'blocked' | 'warning';

export interface AdminAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  action: AdminAuditEventType;
  actionLabel: string;
  resourceType:
    | 'user'
    | 'organization'
    | 'workflow'
    | 'execution'
    | 'integration'
    | 'role'
    | 'settings'
    | 'session';
  resourceId?: string;
  resourceName: string;
  timestamp: string;
  ipAddress?: string;
  result: AuditResultStatus;
  details: string;
  metadata?: Record<string, string | number | boolean>;
  immutable: true;
}

export type HealthState = 'healthy' | 'degraded' | 'unavailable' | 'not_configured';

export interface ServiceHealthItem {
  id: string;
  name: string;
  category: 'application' | 'infrastructure' | 'workflow_engine';
  status: HealthState;
  summary: string;
  responseTimeMs?: number;
  details?: string;
}

export interface ResourceMetric {
  id: string;
  label: string;
  valuePercent?: number;
  usedLabel?: string;
  totalLabel?: string;
  status: HealthState;
  note: string;
}

export interface SystemHealthSnapshot {
  checkedAt: string;
  isLiveTelemetry: boolean;
  backendReachable: boolean;
  notice: string;
  application: ServiceHealthItem[];
  infrastructure: ServiceHealthItem[];
  resources: ResourceMetric[];
  workflowEngine: {
    runningExecutions: number;
    failedJobs: number;
    pendingJobs: number;
    queueStatus: HealthState;
    queueNote: string;
  };
  recentErrors: Array<{
    id: string;
    source: string;
    message: string;
    timestamp: string;
  }>;
}

export interface PlatformSettings {
  general: {
    platformName: string;
    platformDescription: string;
    logoPreset: 'default' | 'minimal' | 'monogram';
    customLogoUrl: string;
    defaultLanguage: string;
    timezone: string;
  };
  users: {
    registrationEnabled: boolean;
    defaultRoleId: string;
    requireEmailVerification: boolean;
    minPasswordLength: number;
    autoSuspendInactiveDays: number;
  };
  workflows: {
    maxConcurrentExecutions: number;
    maxDailyExecutionsPerUser: number;
    executionTimeoutSec: number;
    allowedCategories: string[];
  };
  security: {
    sessionTimeoutMinutes: number;
    maxConcurrentSessions: number;
    requireMfaForAdmins: boolean;
    allowOAuthLogin: boolean;
    requireApprovalForDestructive: boolean;
    requireApprovalForExternalApi: boolean;
    defaultPermissionTier: PermissionTier;
  };
  system: {
    maintenanceMode: boolean;
    maintenanceMessage: string;
    platformBannerEnabled: boolean;
    platformBannerText: string;
    maxUploadSizeMb: number;
    maxWorkflowSteps: number;
  };
  updatedAt: string;
  updatedBy: string;
}

export interface TrendBucket {
  label: string;
  completed: number;
  failed: number;
  active: number;
}

export interface AdminOverviewData {
  dataSourceMode: 'mock' | 'fastapi';
  kpis: {
    totalUsers: number;
    activeUsers: number;
    totalOrganizations: number;
    publishedWorkflows: number;
    activeExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    pendingApprovals: number;
  };
  executionTrends: {
    daily: TrendBucket[];
    weekly: TrendBucket[];
    monthly: TrendBucket[];
  };
  registrationGrowth: Array<{ label: string; count: number }>;
  successVsFailure: {
    completed: number;
    failed: number;
    cancelled: number;
    activeOrWaiting: number;
  };
  recentUsers: AdminUserRecord[];
  recentExecutions: AdminExecutionRecord[];
  healthSummary: {
    overallStatus: HealthState;
    frontendStatus: HealthState;
    backendStatus: HealthState;
    note: string;
  };
  pendingActions: Array<{
    id: string;
    title: string;
    description: string;
    severity: 'warning' | 'info' | 'danger';
    to: string;
    actionLabel: string;
  }>;
}

export interface AdminGlobalSearchResult {
  id: string;
  kind: 'user' | 'organization' | 'workflow' | 'execution' | 'audit';
  title: string;
  subtitle: string;
  to: string;
}

export interface AdminNotification {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'danger';
  createdAt: string;
  read: boolean;
  to?: string;
}
