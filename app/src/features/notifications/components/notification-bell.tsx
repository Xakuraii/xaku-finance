import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { getUnreadCount } from "../api/notifications-api";
import { NotificationDrawer } from "./notification-drawer";
import { queryKeys } from "@/lib/query-keys";
import { useI18n } from "@/lib/i18n/i18n-context";

export const NotificationBell: React.FC = () => {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);

  const { data } = useQuery({
    queryKey: queryKeys.notifications.unreadCount,
    queryFn: getUnreadCount,
    refetchOnWindowFocus: true,
  });

  const unreadCount = data?.unread_count ?? 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={
          unreadCount === 1
            ? t("1 unread notification")
            : unreadCount > 1
              ? t("{count} unread notifications", { count: unreadCount })
              : t("Notifications")
        }
        title={t("Notifications")}
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -top-1 -right-1 flex items-center justify-center min-w-4 h-4 px-1 rounded-full text-[10px] font-bold bg-[var(--negative)] text-white leading-none shadow-xs"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      <NotificationDrawer
        open={isOpen}
        onOpenChange={setIsOpen}
        unreadCount={unreadCount}
      />
    </>
  );
};
