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
import { adminService } from '@/services/api/adminService';
import type {
  AdminNotification,
  PermissionAction,
  PermissionModule,
  PlatformRole,
} from '@/types/admin';

interface AdminContextValue {
  adminRole: PlatformRole | null;
  notifications: AdminNotification[];
  unreadCount: number;
  isMetaLoading: boolean;
  hasPermission: (module: PermissionModule, action: PermissionAction) => boolean;
  refreshAdminMeta: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AdminContext = createContext<AdminContextValue | undefined>(undefined);

export function AdminProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const [adminRole, setAdminRole] = useState<PlatformRole | null>(null);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [isMetaLoading, setIsMetaLoading] = useState(false);

  const isAdmin = isAuthenticated && user?.role === 'admin';

  const refreshAdminMeta = useCallback(async () => {
    if (!isAdmin) {
      setAdminRole(null);
      setNotifications([]);
      return;
    }
    setIsMetaLoading(true);
    try {
      const [permData, notifData] = await Promise.all([
        adminService.getCurrentActorPermissions(),
        adminService.listAdminNotifications(),
      ]);
      setAdminRole(permData.role);
      setNotifications(notifData);
    } catch {
      // Quiet fallback; page-level guards handle unauthorized states
    } finally {
      setIsMetaLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void refreshAdminMeta();
  }, [refreshAdminMeta]);

  const hasPermission = useCallback(
    (module: PermissionModule, action: PermissionAction): boolean => {
      if (!adminRole) return false;
      return adminRole.permissions[module]?.[action] === true;
    },
    [adminRole]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    await adminService.markAdminNotificationRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await adminService.markAllAdminNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value = useMemo<AdminContextValue>(
    () => ({
      adminRole,
      notifications,
      unreadCount,
      isMetaLoading,
      hasPermission,
      refreshAdminMeta,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [
      adminRole,
      notifications,
      unreadCount,
      isMetaLoading,
      hasPermission,
      refreshAdminMeta,
      markNotificationRead,
      markAllNotificationsRead,
    ]
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdminContext(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error('useAdminContext must be used within an AdminProvider');
  }
  return ctx;
}
