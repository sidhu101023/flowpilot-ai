import { authService } from '@/services/api/authService';
import { loadOnboardingDraft } from '@/services/api/onboardingService';
import type { ApprovalRequest } from '@/types/approval';
import type { AuditLogEntry } from '@/types/audit';
import type { WorkflowExecution } from '@/types/execution';
import type { PortalNotification } from '@/types/notification';
import type { UserSettings } from '@/types/settings';
import type { UserWorkflow } from '@/types/workflow';
import type { WorkspaceConnection, WorkspaceItem } from '@/types/workspace';
import { createSeededPortalState } from './portalMockData';

export interface PortalStoreState {
  workflows: UserWorkflow[];
  executions: WorkflowExecution[];
  approvals: ApprovalRequest[];
  workspaceConnection: WorkspaceConnection;
  workspaceItems: WorkspaceItem[];
  auditLogs: AuditLogEntry[];
  notifications: PortalNotification[];
  settings: UserSettings;
}

const STORAGE_PREFIX = 'flowpilot.phase2.portal';

export function getActiveUserContext(): {
  userId: string;
  email: string;
  fullName: string;
} {
  const session = authService.getRestoredSession();
  if (!session?.user) {
    throw new Error('Authentication required.');
  }
  return {
    userId: session.user.id,
    email: session.user.email,
    fullName: session.user.fullName,
  };
}

function getStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}.${userId}`;
}

export function readPortalStore(): PortalStoreState {
  const { userId, email, fullName } = getActiveUserContext();
  const key = getStorageKey(userId);

  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      return JSON.parse(raw) as PortalStoreState;
    }
  } catch {
    // Fallback to seeding
  }

  const onboarding = loadOnboardingDraft(fullName).data;
  const seeded = createSeededPortalState(userId, email, fullName, onboarding);
  writePortalStore(seeded, userId);
  return seeded;
}

export function writePortalStore(state: PortalStoreState, explicitUserId?: string): void {
  const userId = explicitUserId ?? getActiveUserContext().userId;
  try {
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function updatePortalStore(
  updater: (current: PortalStoreState) => PortalStoreState
): PortalStoreState {
  const current = readPortalStore();
  const next = updater(current);
  writePortalStore(next);
  return next;
}
