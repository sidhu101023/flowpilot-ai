import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { PortalNotification } from '@/types/notification';
import { formatRelativeTime } from '@/utils/formatters';

interface NotificationPanelProps {
  notifications: PortalNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClose: () => void;
}

const ICON_BY_TYPE = {
  workflow_completed: { Icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-50' },
  workflow_failed: { Icon: AlertCircle, color: 'text-rose-600 bg-rose-50' },
  approval_required: { Icon: ShieldAlert, color: 'text-amber-600 bg-amber-50' },
  workflow_waiting: { Icon: Clock, color: 'text-blue-600 bg-blue-50' },
  security_event: { Icon: ShieldCheck, color: 'text-rose-600 bg-rose-50' },
};

export function NotificationPanel({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onClose,
}: NotificationPanelProps) {
  const navigate = useNavigate();
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div
      className="w-80 rounded-2xl border border-slate-200 bg-white shadow-elevated sm:w-96"
      role="region"
      aria-label="Notifications"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-slate-600" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">Notifications</h3>
          {unreadCount > 0 && (
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
              {unreadCount} new
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </button>
        )}
      </div>

      <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
        {notifications.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-slate-500">
            No notifications yet. Activity updates will appear here.
          </div>
        ) : (
          notifications.map((notif) => {
            const { Icon, color } = ICON_BY_TYPE[notif.type];
            return (
              <button
                key={notif.id}
                type="button"
                onClick={() => {
                  if (!notif.read) onMarkRead(notif.id);
                  if (notif.actionUrl) {
                    navigate(notif.actionUrl);
                  }
                  onClose();
                }}
                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                  notif.read ? 'bg-white' : 'bg-blue-50/30'
                }`}
              >
                <span
                  className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${color}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`text-xs font-semibold ${
                        notif.read ? 'text-slate-700' : 'text-slate-900'
                      }`}
                    >
                      {notif.title}
                    </p>
                    {!notif.read && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{notif.message}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {formatRelativeTime(notif.createdAt)}
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
