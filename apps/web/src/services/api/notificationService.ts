import type { PortalNotification } from '@/types/notification';
import { getActiveUserContext, readPortalStore, updatePortalStore } from '@/services/mock/mockStore';
import { API_CONFIG, apiRequest } from './client';

function delay(ms = 100): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export interface NotificationService {
  listNotifications(): Promise<PortalNotification[]>;
  markAsRead(notificationId: string): Promise<void>;
  markAllAsRead(): Promise<void>;
}

const mockNotificationService: NotificationService = {
  async listNotifications() {
    await delay(100);
    const { userId } = getActiveUserContext();
    const store = readPortalStore();
    return store.notifications.filter((n) => n.userId === userId);
  },

  async markAsRead(notificationId) {
    await delay(80);
    const { userId } = getActiveUserContext();
    updatePortalStore((curr) => ({
      ...curr,
      notifications: curr.notifications.map((n) =>
        n.id === notificationId && n.userId === userId ? { ...n, read: true } : n
      ),
    }));
  },

  async markAllAsRead() {
    await delay(100);
    const { userId } = getActiveUserContext();
    updatePortalStore((curr) => ({
      ...curr,
      notifications: curr.notifications.map((n) =>
        n.userId === userId ? { ...n, read: true } : n
      ),
    }));
  },
};

const fastApiNotificationService: NotificationService = {
  async listNotifications() {
    const res = await apiRequest<PortalNotification[]>('/notifications');
    return res.data;
  },
  async markAsRead(notificationId) {
    await apiRequest(`/notifications/${notificationId}/read`, { method: 'POST' });
  },
  async markAllAsRead() {
    await apiRequest('/notifications/read-all', { method: 'POST' });
  },
};

export const notificationService: NotificationService =
  API_CONFIG.authMode === 'fastapi'
    ? fastApiNotificationService
    : mockNotificationService;
