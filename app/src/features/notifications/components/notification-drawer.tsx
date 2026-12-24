import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  CheckCheck,
  AlertTriangle,
  AlertCircle,
  Info,
  ShieldAlert,
  PiggyBank,
  Receipt,
  Check,
} from "lucide-react";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NotificationItem,
} from "../api/notifications-api";
import { queryKeys } from "@/lib/query-keys";
import { Button, DrawerShell, EmptyState, Skeleton, StatusBadge } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";
import { cn } from "@/lib/utils";

interface NotificationDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unreadCount: number;
}

type FilterCategory = "all" | "unread" | "budget" | "bill" | "savings" | "security";

const FILTERS: Array<{ id: FilterCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "budget", label: "Budgets" },
  { id: "bill", label: "Bills" },
  { id: "savings", label: "Savings" },
  { id: "security", label: "Security" },
];

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  open,
  onOpenChange,
  unreadCount,
}) => {
  const { t } = useI18n();
  const [filter, setFilter] = useState<FilterCategory>("all");
  const queryClient = useQueryClient();

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: queryKeys.notifications.list({
      unread: filter === "unread" ? true : undefined,
      category: ["budget", "bill", "savings", "security"].includes(filter) ? filter : undefined,
    }),
    queryFn: () =>
      getNotifications({
        unread: filter === "unread" ? true : undefined,
        category: ["budget", "bill", "savings", "security"].includes(filter) ? filter : undefined,
      }),
    enabled: open,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unreadCount });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unreadCount });
    },
  });

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "budget":
        return <AlertTriangle className="w-4 h-4 text-[var(--warning)]" />;
      case "bill":
        return <Receipt className="w-4 h-4 text-[var(--accent-text)]" />;
      case "savings":
        return <PiggyBank className="w-4 h-4 text-[var(--positive)]" />;
      case "security":
        return <ShieldAlert className="w-4 h-4 text-[var(--negative)]" />;
      default:
        return <Info className="w-4 h-4 text-[var(--text-muted)]" />;
    }
  };

  const getSeverityBadge = (severity: string) => {
    if (severity === "critical") {
      return (
        <StatusBadge tone="negative" icon={<AlertCircle className="w-3 h-3" />}>
          {t("Critical")}
        </StatusBadge>
      );
    }
    if (severity === "warning") {
      return (
        <StatusBadge tone="warning" icon={<AlertTriangle className="w-3 h-3" />}>
          {t("Warning")}
        </StatusBadge>
      );
    }
    return (
      <StatusBadge tone="accent" icon={<Info className="w-3 h-3" />}>
        {t("Info")}
      </StatusBadge>
    );
  };

  const formatTimestamp = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  return (
    <DrawerShell
      open={open}
      onOpenChange={onOpenChange}
      icon={<Bell className="w-4 h-4" />}
      title={
        <span className="inline-flex items-center gap-2">
          <span>{t("Notifications")}</span>
          {unreadCount > 0 && (
            <StatusBadge tone="accent">{t("{count} new", { count: unreadCount })}</StatusBadge>
          )}
        </span>
      }
      description={t("Financial alerts, budget thresholds, and reminders")}
      headerActions={
        unreadCount > 0 ? (
          <Button
            variant="ghost"
            size="xs"
            leftIcon={<CheckCheck className="w-3.5 h-3.5" />}
            disabled={markAllReadMutation.isPending}
            onClick={() => markAllReadMutation.mutate()}
          >
            {t("Mark all read")}
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {/* Filter Bar */}
        <div
          role="group"
          aria-label={t("Filter notifications")}
          className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-[var(--border)]"
        >
          {FILTERS.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.id)}
                className={cn(
                  "px-2.5 py-1 rounded-[var(--radius-sm)] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer",
                  active
                    ? "bg-[var(--accent)] text-[var(--on-accent)] font-semibold"
                    : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)]"
                )}
              >
                {t(item.label)}
              </button>
            );
          })}
        </div>

        {/* List */}
        {isLoading ? (
          <div className="space-y-3 py-2">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={<Bell className="w-5 h-5" />}
            title={t("You are all caught up")}
            description={
              filter === "unread"
                ? t("No unread notifications at this time.")
                : t("No notifications match this filter.")
            }
            dashed
          />
        ) : (
          <div className="space-y-2.5">
            {notifications.map((notif: NotificationItem) => (
              <article
                key={notif.id}
                className={cn(
                  "p-3.5 rounded-[var(--radius-lg)] border transition-colors",
                  notif.read_at
                    ? "bg-[var(--surface)] border-[var(--border-subtle)] opacity-75"
                    : "bg-[var(--surface-raised)] border-[var(--border)] hover:border-[var(--border-strong)]"
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]"
                  >
                    {getCategoryIcon(notif.category)}
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="text-xs font-semibold text-[var(--text)] truncate">
                        {notif.title}
                      </span>
                      {getSeverityBadge(notif.severity)}
                      {!notif.read_at && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0"
                          title={t("Unread")}
                        />
                      )}
                    </div>

                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">{notif.body}</p>

                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--text-faint)]">
                      <span className="font-mono">{formatTimestamp(notif.created_at)}</span>
                      {!notif.read_at && (
                        <button
                          type="button"
                          onClick={() => markReadMutation.mutate(notif.id)}
                          disabled={markReadMutation.isPending}
                          className="inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3 h-3" />
                          {t("Mark read")}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </DrawerShell>
  );
};
