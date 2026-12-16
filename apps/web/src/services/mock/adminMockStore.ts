import type {
  AdminAuditEventType,
  AdminAuditLog,
  AdminExecutionRecord,
  AdminIntegration,
  AdminNotification,
  AdminUserRecord,
  AdminWorkflowRecord,
  OrganizationRecord,
  PlatformRole,
  PlatformSettings,
} from '@/types/admin';
import {
  DEFAULT_PLATFORM_SETTINGS,
  INITIAL_ADMIN_EXECUTIONS,
  INITIAL_ADMIN_WORKFLOWS,
  INITIAL_AUDIT_LOGS,
  INITIAL_INTEGRATIONS,
  INITIAL_ORGANIZATIONS,
  INITIAL_ROLES,
  INITIAL_USERS,
} from './adminMockData';

export interface AdminStoreState {
  users: AdminUserRecord[];
  organizations: OrganizationRecord[];
  workflows: AdminWorkflowRecord[];
  executions: AdminExecutionRecord[];
  integrations: AdminIntegration[];
  roles: PlatformRole[];
  auditLogs: AdminAuditLog[];
  settings: PlatformSettings;
  notifications: AdminNotification[];
}

const ADMIN_STORAGE_KEY = 'flowpilot.phase2.admin.platform';

function createInitialNotifications(): AdminNotification[] {
  const now = Date.now();
  return [
    {
      id: 'adm-notif-1',
      title: 'Pending Safety Approval',
      message:
        'Execution exec-9041 (Coursework & Assignment Organizer) is waiting for user approval.',
      severity: 'warning',
      createdAt: new Date(now - 24 * 60_000).toISOString(),
      read: false,
      to: '/admin/executions',
    },
    {
      id: 'adm-notif-2',
      title: 'Workflow Execution Failed',
      message:
        'Execution exec-9038 (ML Dataset Deduplicator & Cleaner) failed on schema validation.',
      severity: 'danger',
      createdAt: new Date(now - 6 * 3600_000).toISOString(),
      read: false,
      to: '/admin/executions',
    },
    {
      id: 'adm-notif-3',
      title: 'Integration Configuration Notice',
      message:
        'External REST & Webhook APIs integration is not configured on the backend yet.',
      severity: 'info',
      createdAt: new Date(now - 18 * 3600_000).toISOString(),
      read: true,
      to: '/admin/integrations',
    },
  ];
}

function createInitialAdminState(): AdminStoreState {
  return {
    users: INITIAL_USERS,
    organizations: INITIAL_ORGANIZATIONS,
    workflows: INITIAL_ADMIN_WORKFLOWS,
    executions: INITIAL_ADMIN_EXECUTIONS,
    integrations: INITIAL_INTEGRATIONS,
    roles: INITIAL_ROLES,
    auditLogs: INITIAL_AUDIT_LOGS,
    settings: DEFAULT_PLATFORM_SETTINGS,
    notifications: createInitialNotifications(),
  };
}

export function readAdminStore(): AdminStoreState {
  try {
    const raw = window.localStorage.getItem(ADMIN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AdminStoreState>;
      const fallback = createInitialAdminState();
      return {
        users: parsed.users ?? fallback.users,
        organizations: parsed.organizations ?? fallback.organizations,
        workflows: parsed.workflows ?? fallback.workflows,
        executions: parsed.executions ?? fallback.executions,
        integrations: parsed.integrations ?? fallback.integrations,
        roles: parsed.roles ?? fallback.roles,
        auditLogs: parsed.auditLogs ?? fallback.auditLogs,
        settings: parsed.settings ?? fallback.settings,
        notifications: parsed.notifications ?? fallback.notifications,
      };
    }
  } catch {
    // Fallback to initial seeded state
  }

  const seeded = createInitialAdminState();
  writeAdminStore(seeded);
  return seeded;
}

export function writeAdminStore(state: AdminStoreState): void {
  try {
    window.localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function updateAdminStore(
  updater: (current: AdminStoreState) => AdminStoreState
): AdminStoreState {
  const current = readAdminStore();
  const next = updater(current);
  writeAdminStore(next);
  return next;
}

export function findAdminDirectoryUserByEmail(
  email: string
): { user: AdminUserRecord; role: PlatformRole | undefined } | null {
  const normalized = email.trim().toLowerCase();
  const store = readAdminStore();
  const user = store.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) return null;
  const role = store.roles.find((r) => r.id === user.roleId);
  return { user, role };
}

export function syncUserRegistrationToAdminStore(params: {
  id: string;
  fullName: string;
  email: string;
}): void {
  const now = new Date().toISOString();
  updateAdminStore((curr) => {
    const exists = curr.users.some(
      (u) => u.email.toLowerCase() === params.email.trim().toLowerCase()
    );
    const defaultRole =
      curr.roles.find((r) => r.id === curr.settings.users.defaultRoleId) ??
      curr.roles.find((r) => r.id === 'member');
    const roleId = defaultRole?.id ?? 'member';
    const roleName = defaultRole?.name ?? 'Member';
    const accountRole: 'user' | 'admin' = defaultRole?.grantsAdminPortal
      ? 'admin'
      : 'user';

    const nextUsers = exists
      ? curr.users
      : [
          {
            id: params.id,
            fullName: params.fullName,
            email: params.email.trim().toLowerCase(),
            roleId,
            roleName,
            accountRole,
            registrationDate: now,
            lastActiveAt: now,
            status: 'active' as const,
            workflowsCount: 0,
            executionsCount: 0,
          },
          ...curr.users,
        ];

    const logEntry: AdminAuditLog = {
      id: `aud-${Date.now().toString(36)}`,
      actorId: params.id,
      actorName: params.fullName,
      actorEmail: params.email.trim().toLowerCase(),
      action: 'account_created',
      actionLabel: 'Account Created',
      resourceType: 'user',
      resourceId: params.id,
      resourceName: params.fullName,
      timestamp: now,
      result: 'success',
      details: `Registered new account (${params.email.trim().toLowerCase()}).`,
      immutable: true,
    };

    return {
      ...curr,
      users: nextUsers,
      auditLogs: [logEntry, ...curr.auditLogs],
    };
  });
}

export function appendAuthAuditToAdminStore(params: {
  actorId: string;
  actorName: string;
  actorEmail: string;
  action: Extract<AdminAuditEventType, 'user_login' | 'user_logout'>;
  details: string;
}): void {
  const now = new Date().toISOString();
  updateAdminStore((curr) => ({
    ...curr,
    users: curr.users.map((u) =>
      u.email.toLowerCase() === params.actorEmail.toLowerCase()
        ? { ...u, lastActiveAt: now }
        : u
    ),
    auditLogs: [
      {
        id: `aud-${Date.now().toString(36)}`,
        actorId: params.actorId,
        actorName: params.actorName,
        actorEmail: params.actorEmail,
        action: params.action,
        actionLabel: params.action === 'user_login' ? 'User Sign In' : 'User Sign Out',
        resourceType: 'session',
        resourceName: 'Authentication Session',
        timestamp: now,
        result: 'success',
        details: params.details,
        immutable: true,
      },
      ...curr.auditLogs,
    ],
  }));
}
