import type {
  AdminAuditEventType,
  AdminAuditLog,
  AdminExecutionRecord,
  AdminGlobalSearchResult,
  AdminIntegration,
  AdminNotification,
  AdminOverviewData,
  AdminUserDetails,
  AdminUserRecord,
  AdminWorkflowRecord,
  OrganizationDetails,
  OrganizationRecord,
  OrganizationStatus,
  OrganizationType,
  PermissionAction,
  PermissionModule,
  PlatformRole,
  PlatformSettings,
  RolePermissionMatrix,
  SystemHealthSnapshot,
  TrendBucket,
  WorkflowPublicationStatus,
} from '@/types/admin';
import type { PermissionTier } from '@/types/workflow';
import { authService } from '@/services/api/authService';
import { DEFAULT_PLATFORM_SETTINGS } from '@/services/mock/adminMockData';
import {
  readAdminStore,
  updateAdminStore,
  type AdminStoreState,
} from '@/services/mock/adminMockStore';
import { API_CONFIG, ApiClientError, apiRequest } from './client';

function delay(ms = 140): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function getActorOrThrow(store: AdminStoreState): {
  userId: string;
  fullName: string;
  email: string;
  role: PlatformRole;
} {
  const session = authService.getRestoredSession();
  if (!session?.user) {
    throw new ApiClientError({
      code: 'UNAUTHORIZED',
      message: 'Authentication required.',
      status: 401,
    });
  }
  if (session.user.role !== 'admin') {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'Administrator privileges are required for this operation.',
      status: 403,
    });
  }

  const directoryUser = store.users.find(
    (u) =>
      u.id === session.user.id ||
      u.email.toLowerCase() === session.user.email.toLowerCase()
  );
  const roleId = directoryUser?.roleId ?? session.user.platformRoleId ?? 'super_admin';
  const role =
    store.roles.find((r) => r.id === roleId) ??
    store.roles.find((r) => r.id === 'super_admin')!;

  if (!role.grantsAdminPortal) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'Your current platform role does not grant Admin Portal access.',
      status: 403,
    });
  }

  return {
    userId: session.user.id,
    fullName: session.user.fullName,
    email: session.user.email,
    role,
  };
}

function assertPermission(
  store: AdminStoreState,
  module: PermissionModule,
  action: PermissionAction
) {
  const actor = getActorOrThrow(store);
  const allowed = actor.role.permissions[module]?.[action] === true;
  if (!allowed) {
    throw new ApiClientError({
      code: 'PERMISSION_DENIED',
      message: `Your role (${actor.role.name}) lacks "${action}" permission for ${module.replace('_', ' ')}.`,
      status: 403,
    });
  }
  return actor;
}

function buildAuditRecord(params: {
  actorId: string;
  actorName: string;
  actorEmail: string;
  action: AdminAuditEventType;
  actionLabel: string;
  resourceType: AdminAuditLog['resourceType'];
  resourceId?: string;
  resourceName: string;
  result: AdminAuditLog['result'];
  details: string;
  metadata?: Record<string, string | number | boolean>;
}): AdminAuditLog {
  return {
    id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    actorId: params.actorId,
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    action: params.action,
    actionLabel: params.actionLabel,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    resourceName: params.resourceName,
    timestamp: new Date().toISOString(),
    result: params.result,
    details: params.details,
    metadata: params.metadata,
    immutable: true,
  };
}

function countActiveSuperAdmins(users: AdminUserRecord[], excludeUserId?: string): number {
  return users.filter(
    (u) =>
      u.roleId === 'super_admin' &&
      u.status === 'active' &&
      u.id !== excludeUserId
  ).length;
}

function buildTrendSeries(
  executions: AdminExecutionRecord[],
  granularity: 'daily' | 'weekly' | 'monthly'
): TrendBucket[] {
  const buckets: Array<{ label: string; startMs: number; endMs: number }> = [];
  const now = new Date();

  if (granularity === 'daily') {
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - offset);
      const startMs = d.getTime();
      const endMs = startMs + 86400_000;
      buckets.push({
        label: d.toLocaleDateString(undefined, { weekday: 'short' }),
        startMs,
        endMs,
      });
    }
  } else if (granularity === 'weekly') {
    for (let w = 3; w >= 0; w -= 1) {
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      end.setDate(end.getDate() - w * 7);
      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      buckets.push({
        label: w === 0 ? 'This Wk' : `Wk -${w}`,
        startMs: start.getTime(),
        endMs: end.getTime() + 1,
      });
    }
  } else {
    for (let m = 5; m >= 0; m -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const nextMonth = new Date(now.getFullYear(), now.getMonth() - m + 1, 1);
      buckets.push({
        label: d.toLocaleDateString(undefined, { month: 'short' }),
        startMs: d.getTime(),
        endMs: nextMonth.getTime(),
      });
    }
  }

  return buckets.map((bucket) => {
    let completed = 0;
    let failed = 0;
    let active = 0;
    for (const exec of executions) {
      const t = new Date(exec.startTime).getTime();
      if (t >= bucket.startMs && t < bucket.endMs) {
        if (exec.status === 'completed') completed += 1;
        else if (exec.status === 'failed') failed += 1;
        else if (
          exec.status === 'running' ||
          exec.status === 'waiting_approval' ||
          exec.status === 'queued'
        ) {
          active += 1;
        }
      }
    }
    return { label: bucket.label, completed, failed, active };
  });
}

function buildRegistrationGrowth(
  users: AdminUserRecord[]
): Array<{ label: string; count: number }> {
  const now = new Date();
  const buckets: Array<{ label: string; startMs: number; endMs: number; count: number }> = [];
  for (let w = 5; w >= 0; w -= 1) {
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    end.setDate(end.getDate() - w * 7);
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    buckets.push({
      label: w === 0 ? 'Current' : `${w}w ago`,
      startMs: start.getTime(),
      endMs: end.getTime() + 1,
      count: 0,
    });
  }

  for (const user of users) {
    const t = new Date(user.registrationDate).getTime();
    const bucket = buckets.find((b) => t >= b.startMs && t < b.endMs);
    if (bucket) bucket.count += 1;
  }

  return buckets.map(({ label, count }) => ({ label, count }));
}

export interface AdminService {
  getCurrentActorPermissions(): Promise<{ role: PlatformRole; userId: string }>;
  listAdminNotifications(): Promise<AdminNotification[]>;
  markAdminNotificationRead(id: string): Promise<void>;
  markAllAdminNotificationsRead(): Promise<void>;
  searchAdminPortal(query: string): Promise<AdminGlobalSearchResult[]>;

  getOverview(): Promise<AdminOverviewData>;

  listUsers(): Promise<AdminUserRecord[]>;
  getUserDetails(userId: string): Promise<AdminUserDetails>;
  updateUser(
    userId: string,
    patch: { fullName?: string; roleId?: string; organizationId?: string }
  ): Promise<AdminUserRecord>;
  setUserStatus(
    userId: string,
    status: 'active' | 'suspended'
  ): Promise<AdminUserRecord>;

  listOrganizations(): Promise<OrganizationRecord[]>;
  getOrganizationDetails(orgId: string): Promise<OrganizationDetails>;
  createOrganization(payload: {
    name: string;
    type: OrganizationType;
    description: string;
    adminUserId: string;
  }): Promise<OrganizationRecord>;
  updateOrganization(
    orgId: string,
    patch: {
      name?: string;
      type?: OrganizationType;
      description?: string;
      adminUserId?: string;
    }
  ): Promise<OrganizationRecord>;
  setOrganizationStatus(
    orgId: string,
    status: OrganizationStatus
  ): Promise<OrganizationRecord>;

  listWorkflows(): Promise<AdminWorkflowRecord[]>;
  publishNewWorkflow(payload: {
    name: string;
    description: string;
    category: string;
    version: string;
    permissionTier: PermissionTier;
    stepsCount: number;
    ringsPackageId?: string;
  }): Promise<AdminWorkflowRecord>;
  updateWorkflowMetadata(
    workflowId: string,
    patch: {
      name?: string;
      description?: string;
      category?: string;
      version?: string;
      changelog?: string;
      permissionTier?: PermissionTier;
      ringsPackageId?: string;
    }
  ): Promise<AdminWorkflowRecord>;
  setWorkflowPublicationStatus(
    workflowId: string,
    status: WorkflowPublicationStatus,
    reason?: string
  ): Promise<AdminWorkflowRecord>;

  listExecutions(): Promise<AdminExecutionRecord[]>;
  getExecutionDetails(executionId: string): Promise<AdminExecutionRecord>;
  cancelExecution(executionId: string, reason?: string): Promise<AdminExecutionRecord>;

  listIntegrations(): Promise<AdminIntegration[]>;
  toggleIntegration(integrationId: string, enabled: boolean): Promise<AdminIntegration>;
  configureIntegration(
    integrationId: string,
    payload: {
      endpointUrl?: string;
      modelName?: string;
      secretInput?: string;
      clearSecret?: boolean;
      config?: Record<string, string | number | boolean>;
    }
  ): Promise<AdminIntegration>;

  listRoles(): Promise<PlatformRole[]>;
  createRole(payload: {
    name: string;
    description: string;
    grantsAdminPortal: boolean;
    permissions: RolePermissionMatrix;
  }): Promise<PlatformRole>;
  updateRolePermissions(
    roleId: string,
    payload: {
      name?: string;
      description?: string;
      grantsAdminPortal?: boolean;
      permissions: RolePermissionMatrix;
    }
  ): Promise<PlatformRole>;
  assignRoleToUser(userId: string, roleId: string): Promise<AdminUserRecord>;

  listAuditLogs(): Promise<AdminAuditLog[]>;
  exportAuditLogs(
    logs: AdminAuditLog[],
    format: 'json' | 'csv'
  ): { filename: string; content: string; mimeType: string };

  getSystemHealth(): Promise<SystemHealthSnapshot>;

  getPlatformSettings(): Promise<PlatformSettings>;
  updatePlatformSettings(nextSettings: PlatformSettings): Promise<PlatformSettings>;
  resetPlatformSettings(): Promise<PlatformSettings>;
}

const mockAdminService: AdminService = {
  async getCurrentActorPermissions() {
    const store = readAdminStore();
    const actor = getActorOrThrow(store);
    return { role: actor.role, userId: actor.userId };
  },

  async listAdminNotifications() {
    const store = readAdminStore();
    getActorOrThrow(store);
    return store.notifications;
  },

  async markAdminNotificationRead(id) {
    updateAdminStore((curr) => ({
      ...curr,
      notifications: curr.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }));
  },

  async markAllAdminNotificationsRead() {
    updateAdminStore((curr) => ({
      ...curr,
      notifications: curr.notifications.map((n) => ({ ...n, read: true })),
    }));
  },

  async searchAdminPortal(query) {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const store = readAdminStore();
    getActorOrThrow(store);

    const results: AdminGlobalSearchResult[] = [];

    for (const u of store.users) {
      if (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.organizationName ?? '').toLowerCase().includes(q)
      ) {
        results.push({
          id: `usr-${u.id}`,
          kind: 'user',
          title: u.fullName,
          subtitle: `User • ${u.email} (${u.roleName})`,
          to: `/admin/users?search=${encodeURIComponent(u.email)}`,
        });
      }
    }

    for (const org of store.organizations) {
      if (
        org.name.toLowerCase().includes(q) ||
        org.type.toLowerCase().includes(q)
      ) {
        results.push({
          id: `org-${org.id}`,
          kind: 'organization',
          title: org.name,
          subtitle: `Organization • ${org.type} (${org.status})`,
          to: `/admin/organizations?orgId=${encodeURIComponent(org.id)}`,
        });
      }
    }

    for (const wf of store.workflows) {
      if (
        wf.name.toLowerCase().includes(q) ||
        wf.category.toLowerCase().includes(q)
      ) {
        results.push({
          id: `wf-${wf.id}`,
          kind: 'workflow',
          title: wf.name,
          subtitle: `Workflow v${wf.version} • ${wf.publicationStatus}`,
          to: `/admin/workflows?search=${encodeURIComponent(wf.name)}`,
        });
      }
    }

    for (const exec of store.executions) {
      if (
        exec.id.toLowerCase().includes(q) ||
        exec.workflowName.toLowerCase().includes(q) ||
        exec.executedByName.toLowerCase().includes(q)
      ) {
        results.push({
          id: `exec-${exec.id}`,
          kind: 'execution',
          title: `${exec.workflowName} (${exec.id})`,
          subtitle: `Execution • ${exec.executedByName} • ${exec.status}`,
          to: `/admin/executions?executionId=${encodeURIComponent(exec.id)}`,
        });
      }
    }

    for (const log of store.auditLogs) {
      if (
        log.id.toLowerCase().includes(q) ||
        log.actionLabel.toLowerCase().includes(q) ||
        log.resourceName.toLowerCase().includes(q)
      ) {
        results.push({
          id: `aud-${log.id}`,
          kind: 'audit',
          title: `${log.actionLabel} — ${log.resourceName}`,
          subtitle: `Audit • ${log.actorName}`,
          to: `/admin/audit-logs?search=${encodeURIComponent(log.id)}`,
        });
      }
    }

    return results.slice(0, 12);
  },

  async getOverview() {
    await delay();
    const store = readAdminStore();
    getActorOrThrow(store);

    const activeUsers = store.users.filter((u) => u.status === 'active').length;
    const publishedWorkflows = store.workflows.filter(
      (w) => w.publicationStatus === 'published'
    ).length;
    const activeExecutions = store.executions.filter(
      (e) =>
        e.status === 'running' ||
        e.status === 'queued' ||
        e.status === 'waiting_approval'
    ).length;
    const successfulExecutions = store.executions.filter(
      (e) => e.status === 'completed'
    ).length;
    const failedExecutions = store.executions.filter(
      (e) => e.status === 'failed'
    ).length;
    const cancelledExecutions = store.executions.filter(
      (e) => e.status === 'cancelled'
    ).length;
    const pendingApprovals = store.executions.reduce(
      (sum, e) => sum + e.approvals.filter((a) => a.status === 'pending').length,
      0
    );

    const pendingActions: AdminOverviewData['pendingActions'] = [];
    if (pendingApprovals > 0) {
      pendingActions.push({
        id: 'pa-approvals',
        title: `${pendingApprovals} execution${pendingApprovals > 1 ? 's' : ''} awaiting safety approval`,
        description:
          'Users have paused workflows waiting for human-in-the-loop approval decisions.',
        severity: 'warning',
        to: '/admin/executions?status=waiting_approval',
        actionLabel: 'Inspect Queue',
      });
    }
    if (failedExecutions > 0) {
      pendingActions.push({
        id: 'pa-failed',
        title: `${failedExecutions} failed execution${failedExecutions > 1 ? 's' : ''} require review`,
        description: 'Inspect execution logs and error summaries for root cause.',
        severity: 'danger',
        to: '/admin/executions?status=failed',
        actionLabel: 'Review Failures',
      });
    }
    const pendingUsers = store.users.filter((u) => u.status === 'pending').length;
    if (pendingUsers > 0) {
      pendingActions.push({
        id: 'pa-pending-users',
        title: `${pendingUsers} pending user account${pendingUsers > 1 ? 's' : ''}`,
        description: 'Review recently registered accounts awaiting activation.',
        severity: 'info',
        to: '/admin/users?status=pending',
        actionLabel: 'Manage Users',
      });
    }
    const disabledWorkflows = store.workflows.filter(
      (w) => w.publicationStatus === 'disabled'
    ).length;
    if (disabledWorkflows > 0) {
      pendingActions.push({
        id: 'pa-disabled-wf',
        title: `${disabledWorkflows} disabled workflow template${disabledWorkflows > 1 ? 's' : ''}`,
        description: 'Templates flagged by security or compatibility review.',
        severity: 'info',
        to: '/admin/workflows?status=disabled',
        actionLabel: 'Review Workflows',
      });
    }

    return {
      dataSourceMode: 'mock',
      kpis: {
        totalUsers: store.users.length,
        activeUsers,
        totalOrganizations: store.organizations.length,
        publishedWorkflows,
        activeExecutions,
        successfulExecutions,
        failedExecutions,
        pendingApprovals,
      },
      executionTrends: {
        daily: buildTrendSeries(store.executions, 'daily'),
        weekly: buildTrendSeries(store.executions, 'weekly'),
        monthly: buildTrendSeries(store.executions, 'monthly'),
      },
      registrationGrowth: buildRegistrationGrowth(store.users),
      successVsFailure: {
        completed: successfulExecutions,
        failed: failedExecutions,
        cancelled: cancelledExecutions,
        activeOrWaiting: activeExecutions,
      },
      recentUsers: [...store.users]
        .sort(
          (a, b) =>
            new Date(b.registrationDate).getTime() -
            new Date(a.registrationDate).getTime()
        )
        .slice(0, 5),
      recentExecutions: [...store.executions]
        .sort(
          (a, b) =>
            new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
        )
        .slice(0, 5),
      healthSummary: {
        overallStatus: 'healthy',
        frontendStatus: 'healthy',
        backendStatus: 'not_configured',
        note: 'Frontend UI active in Phase 1 mock store mode. Backend API telemetry awaits FastAPI connection.',
      },
      pendingActions,
    };
  },

  async listUsers() {
    await delay();
    const store = readAdminStore();
    assertPermission(store, 'users', 'view');
    return store.users;
  },

  async getUserDetails(userId) {
    await delay(100);
    const store = readAdminStore();
    assertPermission(store, 'users', 'view');
    const user = store.users.find((u) => u.id === userId);
    if (!user) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'User record not found.',
        status: 404,
      });
    }

    const recentWorkflows = store.workflows
      .filter((w) => w.createdByEmail.toLowerCase() === user.email.toLowerCase())
      .map((w) => ({
        id: w.id,
        name: w.name,
        category: w.category,
        status: w.publicationStatus,
        executionCount: w.totalExecutions,
        lastExecutedAt: w.updatedAt,
      }));

    const recentExecutions = store.executions
      .filter((e) => e.executedById === user.id || e.executedByEmail === user.email)
      .map((e) => ({
        id: e.id,
        workflowName: e.workflowName,
        status: e.status,
        startedAt: e.startTime,
        durationMs: e.durationMs,
      }));

    const recentAuditEvents = store.auditLogs
      .filter(
        (a) =>
          a.actorId === user.id ||
          a.resourceId === user.id ||
          a.actorEmail.toLowerCase() === user.email.toLowerCase()
      )
      .slice(0, 10);

    return {
      ...user,
      recentWorkflows,
      recentExecutions,
      recentAuditEvents,
    };
  },

  async updateUser(userId, patch) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'users', 'edit');
    const target = store.users.find((u) => u.id === userId);
    if (!target) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'User not found.',
        status: 404,
      });
    }

    const nextRoleId = patch.roleId ?? target.roleId;
    const roleChanged = nextRoleId !== target.roleId;

    if (roleChanged && !actor.role.permissions.users.manage) {
      throw new ApiClientError({
        code: 'PERMISSION_DENIED',
        message: 'Changing user roles requires "Manage" permission on User Management.',
        status: 403,
      });
    }

    if (
      target.roleId === 'super_admin' &&
      nextRoleId !== 'super_admin' &&
      countActiveSuperAdmins(store.users, target.id) === 0
    ) {
      throw new ApiClientError({
        code: 'LAST_SUPER_ADMIN_PROTECTED',
        message: 'Cannot remove the last active Super Admin from the platform.',
        status: 409,
      });
    }

    const nextRole = store.roles.find((r) => r.id === nextRoleId);
    if (!nextRole) {
      throw new ApiClientError({
        code: 'INVALID_ROLE',
        message: 'Selected role does not exist.',
        status: 400,
      });
    }

    const nextOrg = patch.organizationId
      ? store.organizations.find((o) => o.id === patch.organizationId)
      : patch.organizationId === ''
        ? undefined
        : store.organizations.find((o) => o.id === target.organizationId);

    let updated: AdminUserRecord = {
      ...target,
      fullName: patch.fullName?.trim() || target.fullName,
      roleId: nextRole.id,
      roleName: nextRole.name,
      accountRole: nextRole.grantsAdminPortal ? 'admin' : 'user',
      organizationId:
        patch.organizationId === '' ? undefined : nextOrg?.id ?? target.organizationId,
      organizationName:
        patch.organizationId === ''
          ? undefined
          : nextOrg?.name ?? target.organizationName,
    };

    updateAdminStore((curr) => {
      const nextUsers = curr.users.map((u) => (u.id === userId ? updated : u));
      const nextOrgs = curr.organizations.map((o) => ({
        ...o,
        totalMembers: nextUsers.filter((u) => u.organizationId === o.id).length,
      }));
      const log = buildAuditRecord({
        actorId: actor.userId,
        actorName: actor.fullName,
        actorEmail: actor.email,
        action: roleChanged ? 'role_changed' : 'user_updated',
        actionLabel: roleChanged ? 'User Role Changed' : 'User Profile Updated',
        resourceType: 'user',
        resourceId: updated.id,
        resourceName: updated.fullName,
        result: 'success',
        details: roleChanged
          ? `Updated ${updated.fullName} role from ${target.roleName} to ${nextRole.name}.`
          : `Updated account details for ${updated.fullName}.`,
      });
      return {
        ...curr,
        users: nextUsers,
        organizations: nextOrgs,
        auditLogs: [log, ...curr.auditLogs],
      };
    });

    return updated;
  },

  async setUserStatus(userId, status) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'users', 'manage');
    const target = store.users.find((u) => u.id === userId);
    if (!target) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'User not found.',
        status: 404,
      });
    }

    if (target.id === actor.userId && status === 'suspended') {
      throw new ApiClientError({
        code: 'SELF_SUSPEND_BLOCKED',
        message: 'You cannot suspend your own active administrator account.',
        status: 409,
      });
    }

    if (
      status === 'suspended' &&
      target.roleId === 'super_admin' &&
      countActiveSuperAdmins(store.users, target.id) === 0
    ) {
      throw new ApiClientError({
        code: 'LAST_SUPER_ADMIN_PROTECTED',
        message: 'Cannot suspend the last active Super Admin.',
        status: 409,
      });
    }

    const updated: AdminUserRecord = { ...target, status };

    updateAdminStore((curr) => ({
      ...curr,
      users: curr.users.map((u) => (u.id === userId ? updated : u)),
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: status === 'suspended' ? 'user_suspended' : 'user_reactivated',
          actionLabel:
            status === 'suspended' ? 'User Suspended' : 'User Activated',
          resourceType: 'user',
          resourceId: target.id,
          resourceName: target.fullName,
          result: status === 'suspended' ? 'warning' : 'success',
          details:
            status === 'suspended'
              ? `Suspended account ${target.email}.`
              : `Activated account ${target.email}.`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return updated;
  },

  async listOrganizations() {
    await delay();
    const store = readAdminStore();
    assertPermission(store, 'organizations', 'view');
    return store.organizations;
  },

  async getOrganizationDetails(orgId) {
    await delay(100);
    const store = readAdminStore();
    assertPermission(store, 'organizations', 'view');
    const org = store.organizations.find((o) => o.id === orgId);
    if (!org) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Organization not found.',
        status: 404,
      });
    }

    const members = store.users.filter((u) => u.organizationId === org.id);
    const workflows = store.workflows.filter((w) => w.organizationId === org.id);
    const activity = store.auditLogs
      .filter(
        (a) =>
          a.resourceId === org.id ||
          members.some((m) => m.id === a.actorId)
      )
      .slice(0, 15);

    return {
      ...org,
      totalMembers: members.length || org.totalMembers,
      members,
      workflows,
      activity,
    };
  },

  async createOrganization(payload) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'organizations', 'create');
    const adminUser = store.users.find((u) => u.id === payload.adminUserId);
    if (!adminUser) {
      throw new ApiClientError({
        code: 'INVALID_ADMIN',
        message: 'Selected organization administrator does not exist.',
        status: 400,
      });
    }

    const created: OrganizationRecord = {
      id: `org-${Date.now().toString(36)}`,
      name: payload.name.trim(),
      type: payload.type,
      description: payload.description.trim(),
      adminUserId: adminUser.id,
      adminName: adminUser.fullName,
      adminEmail: adminUser.email,
      totalMembers: 1,
      activeWorkflows: 0,
      totalExecutions: 0,
      createdAt: new Date().toISOString(),
      status: 'active',
    };

    updateAdminStore((curr) => ({
      ...curr,
      organizations: [created, ...curr.organizations],
      users: curr.users.map((u) =>
        u.id === adminUser.id
          ? { ...u, organizationId: created.id, organizationName: created.name }
          : u
      ),
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'org_created',
          actionLabel: 'Organization Created',
          resourceType: 'organization',
          resourceId: created.id,
          resourceName: created.name,
          result: 'success',
          details: `Created ${created.type} organization "${created.name}" with admin ${created.adminName}.`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return created;
  },

  async updateOrganization(orgId, patch) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'organizations', 'edit');
    const target = store.organizations.find((o) => o.id === orgId);
    if (!target) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Organization not found.',
        status: 404,
      });
    }

    const adminUser = patch.adminUserId
      ? store.users.find((u) => u.id === patch.adminUserId)
      : undefined;

    const updated: OrganizationRecord = {
      ...target,
      name: patch.name?.trim() || target.name,
      type: patch.type ?? target.type,
      description: patch.description?.trim() ?? target.description,
      adminUserId: adminUser?.id ?? target.adminUserId,
      adminName: adminUser?.fullName ?? target.adminName,
      adminEmail: adminUser?.email ?? target.adminEmail,
    };

    updateAdminStore((curr) => ({
      ...curr,
      organizations: curr.organizations.map((o) => (o.id === orgId ? updated : o)),
      users: curr.users.map((u) =>
        u.organizationId === orgId
          ? { ...u, organizationName: updated.name }
          : u
      ),
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'org_updated',
          actionLabel: 'Organization Updated',
          resourceType: 'organization',
          resourceId: updated.id,
          resourceName: updated.name,
          result: 'success',
          details: `Updated organization "${updated.name}" metadata/admin.`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return updated;
  },

  async setOrganizationStatus(orgId, status) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'organizations', 'manage');
    const target = store.organizations.find((o) => o.id === orgId);
    if (!target) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Organization not found.',
        status: 404,
      });
    }

    const updated: OrganizationRecord = { ...target, status };

    updateAdminStore((curr) => ({
      ...curr,
      organizations: curr.organizations.map((o) => (o.id === orgId ? updated : o)),
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'org_status_changed',
          actionLabel:
            status === 'active'
              ? 'Organization Activated'
              : 'Organization Deactivated',
          resourceType: 'organization',
          resourceId: updated.id,
          resourceName: updated.name,
          result: status === 'inactive' ? 'warning' : 'success',
          details: `Set organization "${updated.name}" status to ${status}.`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return updated;
  },

  async listWorkflows() {
    await delay();
    const store = readAdminStore();
    assertPermission(store, 'workflows', 'view');
    return store.workflows;
  },

  async publishNewWorkflow(payload) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'workflows', 'create');
    const now = new Date().toISOString();

    const created: AdminWorkflowRecord = {
      id: `tpl-${Date.now().toString(36)}`,
      name: payload.name.trim(),
      description: payload.description.trim(),
      category: payload.category,
      createdBy: actor.fullName,
      createdByEmail: actor.email,
      organizationId: 'org-fp-core',
      organizationName: 'FlowPilot Core',
      version: payload.version.trim() || '1.0.0',
      installations: 0,
      totalExecutions: 0,
      successfulExecutions: 0,
      successRate: 100,
      publicationStatus: 'published',
      permissionTier: payload.permissionTier,
      stepsCount: payload.stepsCount,
      ringsPackageId: payload.ringsPackageId?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
      versionHistory: [
        {
          version: payload.version.trim() || '1.0.0',
          changelog: 'Initial published workflow template.',
          publishedAt: now,
          publishedBy: actor.fullName,
        },
      ],
    };

    updateAdminStore((curr) => ({
      ...curr,
      workflows: [created, ...curr.workflows],
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'workflow_published',
          actionLabel: 'Workflow Published',
          resourceType: 'workflow',
          resourceId: created.id,
          resourceName: created.name,
          result: 'success',
          details: `Published new template "${created.name}" v${created.version}.`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return created;
  },

  async updateWorkflowMetadata(workflowId, patch) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'workflows', 'edit');
    const target = store.workflows.find((w) => w.id === workflowId);
    if (!target) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Workflow template not found.',
        status: 404,
      });
    }

    const now = new Date().toISOString();
    const nextVersion = patch.version?.trim() || target.version;
    const versionChanged = nextVersion !== target.version;

    const updated: AdminWorkflowRecord = {
      ...target,
      name: patch.name?.trim() || target.name,
      description: patch.description?.trim() || target.description,
      category: patch.category ?? target.category,
      version: nextVersion,
      permissionTier: patch.permissionTier ?? target.permissionTier,
      ringsPackageId:
        patch.ringsPackageId !== undefined
          ? patch.ringsPackageId.trim() || undefined
          : target.ringsPackageId,
      updatedAt: now,
      versionHistory: versionChanged
        ? [
            {
              version: nextVersion,
              changelog: patch.changelog?.trim() || 'Updated template metadata and version.',
              publishedAt: now,
              publishedBy: actor.fullName,
            },
            ...target.versionHistory,
          ]
        : target.versionHistory,
    };

    updateAdminStore((curr) => ({
      ...curr,
      workflows: curr.workflows.map((w) => (w.id === workflowId ? updated : w)),
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'workflow_updated',
          actionLabel: 'Workflow Metadata Updated',
          resourceType: 'workflow',
          resourceId: updated.id,
          resourceName: updated.name,
          result: 'success',
          details: `Updated metadata for "${updated.name}" (v${updated.version}).`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return updated;
  },

  async setWorkflowPublicationStatus(workflowId, status, reason) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'workflows', 'manage');
    const target = store.workflows.find((w) => w.id === workflowId);
    if (!target) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Workflow template not found.',
        status: 404,
      });
    }

    const updated: AdminWorkflowRecord = {
      ...target,
      publicationStatus: status,
      disableReason: status === 'disabled' ? reason?.trim() || 'Disabled by administrator' : undefined,
      updatedAt: new Date().toISOString(),
    };

    const actionMap: Record<
      WorkflowPublicationStatus,
      { action: AdminAuditEventType; label: string; result: AdminAuditLog['result'] }
    > = {
      published: {
        action: 'workflow_published',
        label: 'Workflow Published',
        result: 'success',
      },
      unpublished: {
        action: 'workflow_unpublished',
        label: 'Workflow Unpublished',
        result: 'warning',
      },
      disabled: {
        action: 'workflow_disabled',
        label: 'Workflow Disabled',
        result: 'warning',
      },
      draft: {
        action: 'workflow_updated',
        label: 'Workflow Moved to Draft',
        result: 'success',
      },
    };

    const meta = actionMap[status];

    updateAdminStore((curr) => ({
      ...curr,
      workflows: curr.workflows.map((w) => (w.id === workflowId ? updated : w)),
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: meta.action,
          actionLabel: meta.label,
          resourceType: 'workflow',
          resourceId: updated.id,
          resourceName: updated.name,
          result: meta.result,
          details:
            status === 'disabled' && reason
              ? `Disabled "${updated.name}": ${reason}`
              : `Changed publication status of "${updated.name}" to ${status}.`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return updated;
  },

  async listExecutions() {
    await delay();
    const store = readAdminStore();
    assertPermission(store, 'executions', 'view');
    return store.executions;
  },

  async getExecutionDetails(executionId) {
    await delay(100);
    const store = readAdminStore();
    assertPermission(store, 'executions', 'view');
    const found = store.executions.find((e) => e.id === executionId);
    if (!found) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Execution record not found.',
        status: 404,
      });
    }
    return found;
  },

  async cancelExecution(executionId, reason) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'executions', 'manage');
    const target = store.executions.find((e) => e.id === executionId);
    if (!target) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Execution not found.',
        status: 404,
      });
    }
    if (
      target.status !== 'running' &&
      target.status !== 'queued' &&
      target.status !== 'waiting_approval'
    ) {
      throw new ApiClientError({
        code: 'INVALID_STATE',
        message: `Execution in "${target.status}" state cannot be cancelled.`,
        status: 409,
      });
    }

    const now = new Date().toISOString();
    const cancelReason =
      reason?.trim() || `Cancelled by administrator (${actor.fullName}).`;

    const updated: AdminExecutionRecord = {
      ...target,
      status: 'cancelled',
      endedAt: now,
      durationMs: Math.max(
        1000,
        Date.now() - new Date(target.startTime).getTime()
      ),
      errorMessage: cancelReason,
      steps: target.steps.map((s) =>
        s.status === 'running' || s.status === 'waiting_approval' || s.status === 'pending'
          ? { ...s, status: 'skipped' }
          : s
      ),
      logs: [
        ...target.logs,
        {
          id: `log-${Date.now().toString(36)}`,
          timestamp: now,
          level: 'warning',
          message: cancelReason,
        },
      ],
    };

    updateAdminStore((curr) => ({
      ...curr,
      executions: curr.executions.map((e) => (e.id === executionId ? updated : e)),
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'execution_cancelled',
          actionLabel: 'Execution Cancelled',
          resourceType: 'execution',
          resourceId: updated.id,
          resourceName: `${updated.workflowName} (${updated.id})`,
          result: 'warning',
          details: cancelReason,
        }),
        ...curr.auditLogs,
      ],
    }));

    return updated;
  },

  async listIntegrations() {
    await delay();
    const store = readAdminStore();
    assertPermission(store, 'integrations', 'view');
    return store.integrations;
  },

  async toggleIntegration(integrationId, enabled) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'integrations', 'manage');
    const target = store.integrations.find((i) => i.id === integrationId);
    if (!target) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Integration not found.',
        status: 404,
      });
    }

    if (enabled && target.requiresSecret && !target.hasSecretConfigured) {
      throw new ApiClientError({
        code: 'CONFIGURATION_REQUIRED',
        message: `Configure credentials for ${target.name} before enabling it.`,
        status: 400,
      });
    }

    const nextStatus = enabled
      ? target.hasSecretConfigured || !target.requiresSecret
        ? 'configured'
        : 'not_configured'
      : 'disabled';

    const updated: AdminIntegration = {
      ...target,
      enabled,
      status: nextStatus,
      lastSyncAt: enabled ? new Date().toISOString() : target.lastSyncAt,
      lastError: enabled ? undefined : target.lastError,
    };

    updateAdminStore((curr) => ({
      ...curr,
      integrations: curr.integrations.map((i) => (i.id === integrationId ? updated : i)),
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'integration_updated',
          actionLabel: enabled ? 'Integration Enabled' : 'Integration Disabled',
          resourceType: 'integration',
          resourceId: updated.id,
          resourceName: updated.name,
          result: 'success',
          details: `${enabled ? 'Enabled' : 'Disabled'} ${updated.name} integration.`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return updated;
  },

  async configureIntegration(integrationId, payload) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'integrations', 'edit');
    const target = store.integrations.find((i) => i.id === integrationId);
    if (!target) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Integration not found.',
        status: 404,
      });
    }

    // Security guarantee: NEVER persist or return raw secrets in frontend store
    const trimmedSecret = payload.secretInput?.trim() ?? '';
    const hasSecretConfigured = payload.clearSecret
      ? false
      : trimmedSecret.length > 0
        ? true
        : target.hasSecretConfigured;

    const maskedCredentialHint = payload.clearSecret
      ? undefined
      : trimmedSecret.length > 0
        ? `••••${trimmedSecret.slice(-4)}`
        : target.maskedCredentialHint;

    const nextStatus = target.enabled
      ? target.requiresSecret && !hasSecretConfigured
        ? 'not_configured'
        : 'configured'
      : target.requiresSecret && !hasSecretConfigured
        ? 'not_configured'
        : target.status === 'not_configured' && (!target.requiresSecret || hasSecretConfigured)
          ? 'configured'
          : target.status;

    const updated: AdminIntegration = {
      ...target,
      endpointUrl:
        payload.endpointUrl !== undefined
          ? payload.endpointUrl.trim() || undefined
          : target.endpointUrl,
      modelName:
        payload.modelName !== undefined
          ? payload.modelName.trim() || undefined
          : target.modelName,
      hasSecretConfigured,
      maskedCredentialHint,
      status: nextStatus,
      lastSyncAt: new Date().toISOString(),
      lastError: undefined,
      config: {
        ...target.config,
        ...(payload.config ?? {}),
      },
    };

    updateAdminStore((curr) => ({
      ...curr,
      integrations: curr.integrations.map((i) => (i.id === integrationId ? updated : i)),
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'integration_updated',
          actionLabel: 'Integration Configured',
          resourceType: 'integration',
          resourceId: updated.id,
          resourceName: updated.name,
          result: 'success',
          details: `Updated configuration for ${updated.name}${trimmedSecret ? ' (credentials updated securely)' : ''}.`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return updated;
  },

  async listRoles() {
    await delay();
    const store = readAdminStore();
    assertPermission(store, 'users', 'view');
    return store.roles;
  },

  async createRole(payload) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'users', 'manage');
    const name = payload.name.trim();
    if (!name) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Role name is required.',
        status: 400,
      });
    }
    if (store.roles.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
      throw new ApiClientError({
        code: 'DUPLICATE_ROLE',
        message: 'A role with this name already exists.',
        status: 409,
      });
    }

    const now = new Date().toISOString();
    const created: PlatformRole = {
      id: `role-${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}-${Date.now().toString(36).slice(-3)}`,
      name,
      description: payload.description.trim(),
      isSystem: false,
      grantsAdminPortal: payload.grantsAdminPortal,
      permissions: payload.permissions,
      createdAt: now,
      updatedAt: now,
    };

    updateAdminStore((curr) => ({
      ...curr,
      roles: [...curr.roles, created],
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'role_created',
          actionLabel: 'Custom Role Created',
          resourceType: 'role',
          resourceId: created.id,
          resourceName: created.name,
          result: 'success',
          details: `Created custom role "${created.name}".`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return created;
  },

  async updateRolePermissions(roleId, payload) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'users', 'manage');
    const target = store.roles.find((r) => r.id === roleId);
    if (!target) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Role not found.',
        status: 404,
      });
    }

    if (roleId === 'super_admin') {
      if (payload.grantsAdminPortal === false || !payload.permissions.users.manage) {
        throw new ApiClientError({
          code: 'SUPER_ADMIN_IMMUTABLE',
          message:
            'Super Admin must retain Admin Portal access and user governance permissions.',
          status: 409,
        });
      }
    }

    const updated: PlatformRole = {
      ...target,
      name: target.isSystem ? target.name : payload.name?.trim() || target.name,
      description: payload.description?.trim() ?? target.description,
      grantsAdminPortal:
        roleId === 'super_admin'
          ? true
          : payload.grantsAdminPortal ?? target.grantsAdminPortal,
      permissions: payload.permissions,
      updatedAt: new Date().toISOString(),
    };

    updateAdminStore((curr) => ({
      ...curr,
      roles: curr.roles.map((r) => (r.id === roleId ? updated : r)),
      users: curr.users.map((u) =>
        u.roleId === roleId
          ? {
              ...u,
              roleName: updated.name,
              accountRole: updated.grantsAdminPortal ? 'admin' : 'user',
            }
          : u
      ),
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'role_updated',
          actionLabel: 'Role Permissions Updated',
          resourceType: 'role',
          resourceId: updated.id,
          resourceName: updated.name,
          result: 'success',
          details: `Updated permission matrix for role "${updated.name}".`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return updated;
  },

  async assignRoleToUser(userId, roleId) {
    return this.updateUser(userId, { roleId });
  },

  async listAuditLogs() {
    await delay();
    const store = readAdminStore();
    assertPermission(store, 'audit_logs', 'view');
    return store.auditLogs;
  },

  exportAuditLogs(logs, format) {
    const timestamp = new Date().toISOString().slice(0, 10);
    if (format === 'csv') {
      const headers = [
        'Event ID',
        'Timestamp',
        'Actor Name',
        'Actor Email',
        'Action',
        'Resource Type',
        'Resource Name',
        'IP Address',
        'Result',
        'Details',
      ];
      const escapeCsv = (val: string) =>
        `"${val.replace(/"/g, '""')}"`;
      const rows = logs.map((l) =>
        [
          l.id,
          l.timestamp,
          l.actorName,
          l.actorEmail,
          l.actionLabel,
          l.resourceType,
          l.resourceName,
          l.ipAddress ?? '',
          l.result,
          l.details,
        ]
          .map(escapeCsv)
          .join(',')
      );
      return {
        filename: `flowpilot-admin-audit-${timestamp}.csv`,
        content: [headers.join(','), ...rows].join('\n'),
        mimeType: 'text/csv;charset=utf-8',
      };
    }

    return {
      filename: `flowpilot-admin-audit-${timestamp}.json`,
      content: JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          immutableNotice:
            'FlowPilot AI administrative audit logs are append-only and immutable.',
          count: logs.length,
          entries: logs,
        },
        null,
        2
      ),
      mimeType: 'application/json',
    };
  },

  async getSystemHealth() {
    await delay(180);
    const store = readAdminStore();
    getActorOrThrow(store);

    const runningExecutions = store.executions.filter(
      (e) => e.status === 'running'
    ).length;
    const failedJobs = store.executions.filter((e) => e.status === 'failed').length;
    const pendingJobs = store.executions.filter(
      (e) => e.status === 'queued' || e.status === 'waiting_approval'
    ).length;

    const recentErrors: SystemHealthSnapshot['recentErrors'] = [
      ...store.executions
        .filter((e) => e.status === 'failed' && e.errorMessage)
        .map((e) => ({
          id: `err-${e.id}`,
          source: `Workflow Execution (${e.id})`,
          message: e.errorMessage!,
          timestamp: e.endedAt ?? e.startTime,
        })),
      ...store.integrations
        .filter((i) => i.lastError)
        .map((i) => ({
          id: `err-${i.id}`,
          source: `Integration (${i.name})`,
          message: i.lastError!,
          timestamp: i.lastSyncAt ?? new Date().toISOString(),
        })),
    ].slice(0, 8);

    return {
      checkedAt: new Date().toISOString(),
      isLiveTelemetry: false,
      backendReachable: false,
      notice:
        'Live infrastructure telemetry (CPU, memory, disk, database, Docker containers, and background queue workers) is unavailable because the FastAPI monitoring endpoint (/api/v1/admin/system-health) is not connected in Phase 1 mock mode.',
      application: [
        {
          id: 'app-web',
          name: 'Web Application (React / Vite)',
          category: 'application',
          status: 'healthy',
          summary: 'Client UI active and responsive in browser.',
        },
        {
          id: 'app-api',
          name: 'FastAPI Backend Service',
          category: 'application',
          status: 'not_configured',
          summary: `Running in mock mode (${API_CONFIG.authMode}). Switch VITE_AUTH_MODE=fastapi to probe ${API_CONFIG.baseUrl}.`,
        },
      ],
      infrastructure: [
        {
          id: 'infra-db',
          name: 'PostgreSQL Database',
          category: 'infrastructure',
          status: 'unavailable',
          summary: 'Database connectivity telemetry unavailable until backend API is connected.',
        },
        {
          id: 'infra-docker',
          name: 'Docker Containers',
          category: 'infrastructure',
          status: 'unavailable',
          summary: 'Container runtime inspection requires backend host monitoring endpoint.',
        },
        {
          id: 'infra-worker',
          name: 'Background Agent Workers',
          category: 'infrastructure',
          status: 'unavailable',
          summary: 'Worker heartbeat endpoint not configured.',
        },
        {
          id: 'infra-queue',
          name: 'Execution Job Queue',
          category: 'infrastructure',
          status: 'unavailable',
          summary: 'Queue broker telemetry unavailable in mock mode.',
        },
      ],
      resources: [
        {
          id: 'res-cpu',
          label: 'CPU Usage',
          status: 'unavailable',
          note: 'Host telemetry endpoint not connected.',
        },
        {
          id: 'res-mem',
          label: 'Memory Usage',
          status: 'unavailable',
          note: 'Host telemetry endpoint not connected.',
        },
        {
          id: 'res-disk',
          label: 'Disk Usage',
          status: 'unavailable',
          note: 'Host telemetry endpoint not connected.',
        },
      ],
      workflowEngine: {
        runningExecutions,
        failedJobs,
        pendingJobs,
        queueStatus: 'not_configured',
        queueNote:
          'Counts reflect persisted portal records; live background worker queue telemetry awaits backend connection.',
      },
      recentErrors,
    };
  },

  async getPlatformSettings() {
    await delay();
    const store = readAdminStore();
    assertPermission(store, 'system_settings', 'view');
    return store.settings;
  },

  async updatePlatformSettings(nextSettings) {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'system_settings', 'manage');
    const now = new Date().toISOString();
    const saved: PlatformSettings = {
      ...nextSettings,
      updatedAt: now,
      updatedBy: actor.fullName,
    };

    updateAdminStore((curr) => ({
      ...curr,
      settings: saved,
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'settings_updated',
          actionLabel: 'Platform Settings Updated',
          resourceType: 'settings',
          resourceName: 'Global Platform Configuration',
          result: saved.system.maintenanceMode ? 'warning' : 'success',
          details: `Updated platform settings${saved.system.maintenanceMode ? ' (Maintenance Mode ENABLED)' : ''}.`,
        }),
        ...curr.auditLogs,
      ],
    }));

    return saved;
  },

  async resetPlatformSettings() {
    await delay();
    const store = readAdminStore();
    const actor = assertPermission(store, 'system_settings', 'manage');
    const now = new Date().toISOString();
    const reset: PlatformSettings = {
      ...DEFAULT_PLATFORM_SETTINGS,
      updatedAt: now,
      updatedBy: actor.fullName,
    };

    updateAdminStore((curr) => ({
      ...curr,
      settings: reset,
      auditLogs: [
        buildAuditRecord({
          actorId: actor.userId,
          actorName: actor.fullName,
          actorEmail: actor.email,
          action: 'settings_updated',
          actionLabel: 'Platform Settings Reset',
          resourceType: 'settings',
          resourceName: 'Global Platform Configuration',
          result: 'warning',
          details: 'Reset platform settings to default configuration.',
        }),
        ...curr.auditLogs,
      ],
    }));

    return reset;
  },
};

const fastApiAdminService: AdminService = {
  async getCurrentActorPermissions() {
    const res = await apiRequest<{ role: PlatformRole; userId: string }>(
      '/admin/me/permissions'
    );
    return res.data;
  },
  async listAdminNotifications() {
    const res = await apiRequest<AdminNotification[]>('/admin/notifications');
    return res.data;
  },
  async markAdminNotificationRead(id) {
    await apiRequest(`/admin/notifications/${id}/read`, { method: 'POST' });
  },
  async markAllAdminNotificationsRead() {
    await apiRequest('/admin/notifications/read-all', { method: 'POST' });
  },
  async searchAdminPortal(query) {
    const res = await apiRequest<AdminGlobalSearchResult[]>(
      `/admin/search?q=${encodeURIComponent(query)}`
    );
    return res.data;
  },
  async getOverview() {
    const res = await apiRequest<AdminOverviewData>('/admin/overview');
    return { ...res.data, dataSourceMode: 'fastapi' };
  },
  async listUsers() {
    const res = await apiRequest<AdminUserRecord[]>('/admin/users');
    return res.data;
  },
  async getUserDetails(userId) {
    const res = await apiRequest<AdminUserDetails>(`/admin/users/${userId}`);
    return res.data;
  },
  async updateUser(userId, patch) {
    const res = await apiRequest<AdminUserRecord>(`/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.data;
  },
  async setUserStatus(userId, status) {
    const res = await apiRequest<AdminUserRecord>(`/admin/users/${userId}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    return res.data;
  },
  async listOrganizations() {
    const res = await apiRequest<OrganizationRecord[]>('/admin/organizations');
    return res.data;
  },
  async getOrganizationDetails(orgId) {
    const res = await apiRequest<OrganizationDetails>(`/admin/organizations/${orgId}`);
    return res.data;
  },
  async createOrganization(payload) {
    const res = await apiRequest<OrganizationRecord>('/admin/organizations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  async updateOrganization(orgId, patch) {
    const res = await apiRequest<OrganizationRecord>(`/admin/organizations/${orgId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.data;
  },
  async setOrganizationStatus(orgId, status) {
    const res = await apiRequest<OrganizationRecord>(
      `/admin/organizations/${orgId}/status`,
      {
        method: 'POST',
        body: JSON.stringify({ status }),
      }
    );
    return res.data;
  },
  async listWorkflows() {
    const res = await apiRequest<AdminWorkflowRecord[]>('/admin/workflows');
    return res.data;
  },
  async publishNewWorkflow(payload) {
    const res = await apiRequest<AdminWorkflowRecord>('/admin/workflows', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  async updateWorkflowMetadata(workflowId, patch) {
    const res = await apiRequest<AdminWorkflowRecord>(`/admin/workflows/${workflowId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.data;
  },
  async setWorkflowPublicationStatus(workflowId, status, reason) {
    const res = await apiRequest<AdminWorkflowRecord>(
      `/admin/workflows/${workflowId}/status`,
      {
        method: 'POST',
        body: JSON.stringify({ status, reason }),
      }
    );
    return res.data;
  },
  async listExecutions() {
    const res = await apiRequest<AdminExecutionRecord[]>('/admin/executions');
    return res.data;
  },
  async getExecutionDetails(executionId) {
    const res = await apiRequest<AdminExecutionRecord>(
      `/admin/executions/${executionId}`
    );
    return res.data;
  },
  async cancelExecution(executionId, reason) {
    const res = await apiRequest<AdminExecutionRecord>(
      `/admin/executions/${executionId}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
    return res.data;
  },
  async listIntegrations() {
    const res = await apiRequest<AdminIntegration[]>('/admin/integrations');
    return res.data;
  },
  async toggleIntegration(integrationId, enabled) {
    const res = await apiRequest<AdminIntegration>(
      `/admin/integrations/${integrationId}/toggle`,
      {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      }
    );
    return res.data;
  },
  async configureIntegration(integrationId, payload) {
    const res = await apiRequest<AdminIntegration>(
      `/admin/integrations/${integrationId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },
  async listRoles() {
    const res = await apiRequest<PlatformRole[]>('/admin/roles');
    return res.data;
  },
  async createRole(payload) {
    const res = await apiRequest<PlatformRole>('/admin/roles', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  async updateRolePermissions(roleId, payload) {
    const res = await apiRequest<PlatformRole>(`/admin/roles/${roleId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  async assignRoleToUser(userId, roleId) {
    const res = await apiRequest<AdminUserRecord>(`/admin/users/${userId}/role`, {
      method: 'POST',
      body: JSON.stringify({ roleId }),
    });
    return res.data;
  },
  async listAuditLogs() {
    const res = await apiRequest<AdminAuditLog[]>('/admin/audit-logs');
    return res.data;
  },
  exportAuditLogs: mockAdminService.exportAuditLogs,
  async getSystemHealth() {
    try {
      const start = performance.now();
      const res = await apiRequest<SystemHealthSnapshot>('/admin/system-health');
      const elapsed = Math.round(performance.now() - start);
      return {
        ...res.data,
        backendReachable: true,
        application: res.data.application.map((item) =>
          item.id === 'app-api' && item.responseTimeMs === undefined
            ? { ...item, responseTimeMs: elapsed }
            : item
        ),
      };
    } catch (err) {
      return {
        checkedAt: new Date().toISOString(),
        isLiveTelemetry: false,
        backendReachable: false,
        notice:
          err instanceof Error
            ? `Monitoring endpoint unavailable: ${err.message}`
            : 'Backend monitoring endpoint unreachable.',
        application: [
          {
            id: 'app-web',
            name: 'Web Application (React / Vite)',
            category: 'application',
            status: 'healthy',
            summary: 'Client UI active.',
          },
          {
            id: 'app-api',
            name: 'FastAPI Backend Service',
            category: 'application',
            status: 'unavailable',
            summary: `Failed to reach ${API_CONFIG.baseUrl}/admin/system-health.`,
          },
        ],
        infrastructure: [
          {
            id: 'infra-db',
            name: 'PostgreSQL Database',
            category: 'infrastructure',
            status: 'unavailable',
            summary: 'Unavailable while backend monitoring endpoint is unreachable.',
          },
          {
            id: 'infra-docker',
            name: 'Docker Containers',
            category: 'infrastructure',
            status: 'unavailable',
            summary: 'Unavailable while backend monitoring endpoint is unreachable.',
          },
          {
            id: 'infra-worker',
            name: 'Background Agent Workers',
            category: 'infrastructure',
            status: 'unavailable',
            summary: 'Unavailable while backend monitoring endpoint is unreachable.',
          },
          {
            id: 'infra-queue',
            name: 'Execution Job Queue',
            category: 'infrastructure',
            status: 'unavailable',
            summary: 'Unavailable while backend monitoring endpoint is unreachable.',
          },
        ],
        resources: [
          {
            id: 'res-cpu',
            label: 'CPU Usage',
            status: 'unavailable',
            note: 'Monitoring endpoint unreachable.',
          },
          {
            id: 'res-mem',
            label: 'Memory Usage',
            status: 'unavailable',
            note: 'Monitoring endpoint unreachable.',
          },
          {
            id: 'res-disk',
            label: 'Disk Usage',
            status: 'unavailable',
            note: 'Monitoring endpoint unreachable.',
          },
        ],
        workflowEngine: {
          runningExecutions: 0,
          failedJobs: 0,
          pendingJobs: 0,
          queueStatus: 'unavailable',
          queueNote: 'Monitoring endpoint unreachable.',
        },
        recentErrors: [],
      };
    }
  },
  async getPlatformSettings() {
    const res = await apiRequest<PlatformSettings>('/admin/settings');
    return res.data;
  },
  async updatePlatformSettings(nextSettings) {
    const res = await apiRequest<PlatformSettings>('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(nextSettings),
    });
    return res.data;
  },
  async resetPlatformSettings() {
    const res = await apiRequest<PlatformSettings>('/admin/settings/reset', {
      method: 'POST',
    });
    return res.data;
  },
};

export const adminService: AdminService =
  API_CONFIG.authMode === 'fastapi' ? fastApiAdminService : mockAdminService;
