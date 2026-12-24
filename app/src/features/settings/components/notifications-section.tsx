import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Lock, Save } from "lucide-react";
import {
  evaluateNotifications,
  getNotificationPreferences,
  NotificationCategory,
  NotificationPreferenceItem,
  updateNotificationPreferences,
} from "@/features/notifications/api/notifications-api";
import { queryKeys } from "@/lib/query-keys";
import { useI18n } from "@/lib/i18n/i18n-context";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
  StatusBadge,
} from "@/components/ui";

interface NotificationsSectionProps {
  onFeedback: (msg: { type: "success" | "error"; message: string }) => void;
}

const CATEGORY_TITLES: Record<NotificationCategory, string> = {
  security: "Security & Vault Integrity",
  budget: "Budget Thresholds",
  bill: "Bills & Scheduled Obligations",
  savings: "Savings Goal Milestones",
  report: "Periodic Summary Reports",
  system: "System & Backup Notices",
};

export const NotificationsSection: React.FC<NotificationsSectionProps> = ({
  onFeedback,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [localPrefs, setLocalPrefs] = useState<NotificationPreferenceItem[]>([]);

  const { data: prefs = [], isLoading } = useQuery({
    queryKey: ["settings", "notification-preferences"],
    queryFn: getNotificationPreferences,
  });

  useEffect(() => {
    if (prefs.length > 0) {
      setLocalPrefs(prefs);
    }
  }, [prefs]);

  const updateMutation = useMutation({
    mutationFn: () => updateNotificationPreferences(localPrefs),
    onSuccess: (saved) => {
      setLocalPrefs(saved);
      queryClient.setQueryData(["settings", "notification-preferences"], saved);
      onFeedback({ type: "success", message: t("Notification preferences saved.") });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Failed to update notification settings."),
      });
    },
  });

  const handleToggle = (category: NotificationCategory, field: "in_app" | "desktop_push") => {
    setLocalPrefs((prev) =>
      prev.map((item) => {
        if (item.category !== category) return item;
        const currentVal =
          field === "desktop_push" ? (item.desktop_push ?? item.email) : item.in_app;
        return {
          ...item,
          [field]: !currentVal,
          ...(field === "desktop_push" ? { email: !currentVal } : {}),
        };
      })
    );
  };

  const handleField = (
    category: NotificationCategory,
    field: "quiet_hours_start" | "quiet_hours_end",
    val: string
  ) => {
    setLocalPrefs((prev) =>
      prev.map((item) => (item.category === category ? { ...item, [field]: val || null } : item))
    );
  };

  if (isLoading) {
    return <Skeleton className="h-72" />;
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        updateMutation.mutate();
      }}
      className="space-y-5"
    >
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="w-4 h-4 text-[var(--accent-text)]" />
            {t("Delivery Channels")}
          </CardTitle>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {t("Control in-app drawer alerts, OS desktop push notifications, and quiet hours per category.")}
          </p>
        </CardHeader>

        <CardContent className="space-y-3">
          {localPrefs.map((pref) => {
            const isSecurityLocked = pref.locked || pref.category === "security";
            return (
              <div
                key={pref.id || pref.category}
                className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3.5"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[var(--text)]">
                      {CATEGORY_TITLES[pref.category] ? t(CATEGORY_TITLES[pref.category]) : pref.category}
                    </span>
                    {isSecurityLocked && (
                      <StatusBadge tone="negative" icon={<Lock className="w-3 h-3" />}>
                        {t("Security notifications are locked to active")}
                      </StatusBadge>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pref.in_app}
                      disabled={isSecurityLocked}
                      onChange={() => handleToggle(pref.category, "in_app")}
                      className="rounded border-[var(--border)] accent-[var(--accent)] w-4 h-4 disabled:opacity-60"
                    />
                    <span>{t("In-App")}</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pref.desktop_push ?? pref.email}
                      onChange={() => handleToggle(pref.category, "desktop_push")}
                      className="rounded border-[var(--border)] accent-[var(--accent)] w-4 h-4"
                    />
                    <span>{t("OS Push")}</span>
                  </label>

                  <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <span>{t("Quiet:")}</span>
                    <input
                      type="time"
                      value={pref.quiet_hours_start ?? ""}
                      onChange={(e) =>
                        handleField(pref.category, "quiet_hours_start", e.target.value)
                      }
                      aria-label={t("{category} quiet start", { category: t(pref.category) })}
                      className="px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] font-mono"
                    />
                    <span>–</span>
                    <input
                      type="time"
                      value={pref.quiet_hours_end ?? ""}
                      onChange={(e) =>
                        handleField(pref.category, "quiet_hours_end", e.target.value)
                      }
                      aria-label={t("{category} quiet end", { category: t(pref.category) })}
                      className="px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] font-mono"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          variant="primary"
          size="md"
          loading={updateMutation.isPending}
          leftIcon={<Save className="w-4 h-4" />}
        >
          {updateMutation.isPending ? t("Saving...") : t("Save Preferences")}
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={() =>
            void evaluateNotifications().then((res) => {
              queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
              queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unreadCount });
              onFeedback({
                type: "success",
                message: t("Evaluated alert rules ({count} new alert(s)).", {
                  count: res.created_count,
                }),
              });
            })
          }
          leftIcon={<Bell className="w-4 h-4 text-[var(--accent-text)]" />}
        >
          {t("Evaluate Alerts Now")}
        </Button>
      </div>
    </form>
  );
};
