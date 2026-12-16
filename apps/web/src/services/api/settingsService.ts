import type { AiProviderKey, UserSettings } from '@/types/settings';
import { getActiveUserContext, readPortalStore, updatePortalStore } from '@/services/mock/mockStore';
import { authService } from './authService';
import { API_CONFIG, ApiClientError, apiRequest } from './client';

function delay(ms = 180): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export interface SettingsService {
  getSettings(): Promise<UserSettings>;
  updateProfile(patch: Partial<UserSettings['profile']>): Promise<UserSettings>;
  updatePreferences(patch: Partial<UserSettings['preferences']>): Promise<UserSettings>;
  updateNotifications(patch: Partial<UserSettings['notifications']>): Promise<UserSettings>;
  selectAiProvider(
    providerId: AiProviderKey,
    model: string,
    executionLocation: UserSettings['aiSettings']['executionLocation']
  ): Promise<UserSettings>;
  configureProviderKey(providerId: AiProviderKey, apiKeyInput: string): Promise<{
    settings: UserSettings;
    notice: string;
  }>;
  changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }>;
  revokeOtherSessions(): Promise<UserSettings>;
  toggleIntegration(integrationId: string): Promise<UserSettings>;
}

const mockSettingsService: SettingsService = {
  async getSettings() {
    await delay(120);
    const store = readPortalStore();
    const { email, fullName } = getActiveUserContext();
    return {
      ...store.settings,
      profile: {
        ...store.settings.profile,
        email,
        fullName: store.settings.profile.fullName || fullName,
      },
    };
  },

  async updateProfile(patch) {
    await delay(200);
    const { userId } = getActiveUserContext();
    const next = updatePortalStore((curr) => ({
      ...curr,
      settings: {
        ...curr.settings,
        profile: {
          ...curr.settings.profile,
          ...patch,
        },
      },
      auditLogs: [
        {
          id: `aud-${Date.now().toString(36)}`,
          userId,
          timestamp: new Date().toISOString(),
          workflowName: 'Account Settings',
          action: 'security_event',
          actionLabel: 'Profile Updated',
          description: 'Updated user profile details.',
          status: 'success',
          actor: patch.fullName ?? curr.settings.profile.fullName,
          immutable: true,
        },
        ...curr.auditLogs,
      ],
    }));

    authService.updateUserProfile({
      fullName: next.settings.profile.fullName,
      avatarDataUrl: next.settings.profile.avatarDataUrl,
    });

    return next.settings;
  },

  async updatePreferences(patch) {
    await delay(160);
    const next = updatePortalStore((curr) => ({
      ...curr,
      settings: {
        ...curr.settings,
        preferences: {
          ...curr.settings.preferences,
          ...patch,
        },
      },
    }));
    return next.settings;
  },

  async updateNotifications(patch) {
    await delay(160);
    const next = updatePortalStore((curr) => ({
      ...curr,
      settings: {
        ...curr.settings,
        notifications: {
          ...curr.settings.notifications,
          ...patch,
        },
      },
    }));
    return next.settings;
  },

  async selectAiProvider(providerId, model, executionLocation) {
    await delay(180);
    const next = updatePortalStore((curr) => ({
      ...curr,
      settings: {
        ...curr.settings,
        aiSettings: {
          ...curr.settings.aiSettings,
          selectedProvider: providerId,
          selectedModel: model,
          executionLocation,
          providers: curr.settings.aiSettings.providers.map((p) =>
            p.id === providerId ? { ...p, selectedModel: model } : p
          ),
        },
      },
    }));
    return next.settings;
  },

  async configureProviderKey(_providerId, apiKeyInput) {
    await delay(220);
    // Security rule: NEVER persist, log, or echo raw API keys in browser storage or responses.
    if (!apiKeyInput.trim()) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Please enter a valid credential value.',
        status: 400,
      });
    }
    const store = readPortalStore();
    return {
      settings: store.settings,
      notice:
        'Mock mode notice: API keys are never stored in browser storage or returned in frontend responses. Connect the FastAPI backend to securely store encrypted provider keys in server vaults.',
    };
  },

  async changePassword(currentPassword, newPassword) {
    await delay(260);
    if (!currentPassword || !newPassword) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Current and new passwords are required.',
        status: 400,
      });
    }
    return {
      message:
        'Demo mode notice: Password updates require the FastAPI authentication endpoint (/users/me/password). No local credential was stored.',
    };
  },

  async revokeOtherSessions() {
    await delay(220);
    const { userId, fullName } = getActiveUserContext();
    const next = updatePortalStore((curr) => ({
      ...curr,
      settings: {
        ...curr.settings,
        security: {
          ...curr.settings.security,
          activeSessions: curr.settings.security.activeSessions.filter((s) => s.isCurrent),
        },
      },
      auditLogs: [
        {
          id: `aud-${Date.now().toString(36)}`,
          userId,
          timestamp: new Date().toISOString(),
          workflowName: 'Security',
          action: 'security_event',
          actionLabel: 'Sessions Revoked',
          description: 'Revoked non-current active sessions from Security settings.',
          status: 'success',
          actor: fullName,
          immutable: true,
        },
        ...curr.auditLogs,
      ],
    }));
    return next.settings;
  },

  async toggleIntegration(integrationId) {
    await delay(180);
    const next = updatePortalStore((curr) => ({
      ...curr,
      settings: {
        ...curr.settings,
        integrations: curr.settings.integrations.map((intg) => {
          if (intg.id !== integrationId || intg.status === 'coming_soon') return intg;
          return {
            ...intg,
            status: intg.status === 'connected' ? 'available' : 'connected',
            connectedAccount:
              intg.status === 'connected' ? undefined : 'Local Demo Pairing',
          };
        }),
      },
    }));
    return next.settings;
  },
};

const fastApiSettingsService: SettingsService = {
  async getSettings() {
    const res = await apiRequest<UserSettings>('/users/me/settings');
    return res.data;
  },
  async updateProfile(patch) {
    const res = await apiRequest<UserSettings>('/users/me/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.data;
  },
  async updatePreferences(patch) {
    const res = await apiRequest<UserSettings>('/users/me/preferences', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.data;
  },
  async updateNotifications(patch) {
    const res = await apiRequest<UserSettings>('/users/me/notifications', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.data;
  },
  async selectAiProvider(providerId, model, executionLocation) {
    const res = await apiRequest<UserSettings>('/users/me/ai-settings', {
      method: 'PATCH',
      body: JSON.stringify({ providerId, model, executionLocation }),
    });
    return res.data;
  },
  async configureProviderKey(providerId, apiKeyInput) {
    const res = await apiRequest<{ settings: UserSettings; notice: string }>(
      `/users/me/ai-providers/${providerId}/key`,
      {
        method: 'POST',
        body: JSON.stringify({ api_key: apiKeyInput }),
      }
    );
    return res.data;
  },
  async changePassword(currentPassword, newPassword) {
    const res = await apiRequest<{ message: string }>('/users/me/password', {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    });
    return res.data;
  },
  async revokeOtherSessions() {
    const res = await apiRequest<UserSettings>('/users/me/sessions/revoke-others', {
      method: 'POST',
    });
    return res.data;
  },
  async toggleIntegration(integrationId) {
    const res = await apiRequest<UserSettings>(`/users/me/integrations/${integrationId}/toggle`, {
      method: 'POST',
    });
    return res.data;
  },
};

export const settingsService: SettingsService =
  API_CONFIG.authMode === 'fastapi' ? fastApiSettingsService : mockSettingsService;
