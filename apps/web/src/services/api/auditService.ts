import type { AuditLogEntry } from '@/types/audit';
import { getActiveUserContext, readPortalStore } from '@/services/mock/mockStore';
import { API_CONFIG, apiRequest } from './client';

function delay(ms = 140): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export interface AuditService {
  listAuditLogs(): Promise<AuditLogEntry[]>;
  exportAuditLogsJson(entries: AuditLogEntry[]): string;
}

const mockAuditService: AuditService = {
  async listAuditLogs() {
    await delay(140);
    const { userId } = getActiveUserContext();
    const store = readPortalStore();
    return store.auditLogs.filter((entry) => entry.userId === userId);
  },

  exportAuditLogsJson(entries) {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        immutableNotice:
          'FlowPilot AI audit trail is read-only and cannot be edited by ordinary users.',
        count: entries.length,
        entries,
      },
      null,
      2
    );
  },
};

const fastApiAuditService: AuditService = {
  async listAuditLogs() {
    const res = await apiRequest<AuditLogEntry[]>('/audit');
    return res.data;
  },
  exportAuditLogsJson: mockAuditService.exportAuditLogsJson,
};

export const auditService: AuditService =
  API_CONFIG.authMode === 'fastapi' ? fastApiAuditService : mockAuditService;
