import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/hooks/useAuth';
import { approvalService } from '@/services/api/approvalService';
import { notificationService } from '@/services/api/notificationService';
import type { ApprovalRequest } from '@/types/approval';
import type { PortalNotification } from '@/types/notification';

interface PortalContextValue {
  notifications: PortalNotification[];
  unreadCount: number;
  pendingApprovals: ApprovalRequest[];
  pendingApprovalsCount: number;
  refreshPortalMeta: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const PortalContext = createContext<PortalContextValue | undefined>(undefined);

export function PortalProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<ApprovalRequest[]>([]);

  const refreshPortalMeta = useCallback(async () => {
    if (!isAuthenticated || !user?.onboardingCompleted) {
      setNotifications([]);
      setPendingApprovals([]);
      return;
    }
    try {
      const [notifs, approvals] = await Promise.all([
        notificationService.listNotifications(),
        approvalService.listApprovals('pending'),
      ]);
      setNotifications(notifs);
      setPendingApprovals(approvals);
    } catch {
      // Fail quietly for background badge refresh
    }
  }, [isAuthenticated, user?.onboardingCompleted]);

  useEffect(() => {
    void refreshPortalMeta();
  }, [refreshPortalMeta]);

  const markNotificationRead = useCallback(async (id: string) => {
    await notificationService.markAsRead(id);
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await notificationService.markAllAsRead();
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value = useMemo<PortalContextValue>(
    () => ({
      notifications,
      unreadCount,
      pendingApprovals,
      pendingApprovalsCount: pendingApprovals.length,
      refreshPortalMeta,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [
      notifications,
      unreadCount,
      pendingApprovals,
      refreshPortalMeta,
      markNotificationRead,
      markAllNotificationsRead,
    ]
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortalMeta(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    throw new Error('usePortalMeta must be used within a PortalProvider');
  }
  return ctx;
}
