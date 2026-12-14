import { ipcInvoke } from "@/lib/ipc/client";

export type NotificationCategory =
  | "security"
  | "budget"
  | "bill"
  | "savings"
  | "report"
  | "system";

export type NotificationSeverity = "info" | "warning" | "critical";

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  body: string;
  data: Record<string, unknown>;
  dedupe_key: string;
  read_at: string | null;
  created_at: string;
}

export interface NotificationPreferenceItem {
  id: string;
  category: NotificationCategory;
  in_app: boolean;
  desktop_push?: boolean;
  email: boolean;
  threshold_percent?: string | number | null;
  quiet_hours_start?: string | null;
  quiet_hours_end?: string | null;
  digest?: string;
  locked: boolean;
  updated_at: string;
}

export interface GetNotificationsParams {
  unread?: boolean;
  category?: string;
  limit?: number;
}

interface RustNotificationPreference {
  id: string;
  category: NotificationCategory;
  in_app: boolean;
  desktop_push: boolean;
  threshold_percent?: string | null;
  quiet_hours_start?: string | null;
  quiet_hours_end?: string | null;
  digest?: string;
  locked: boolean;
  updated_at: string;
}

function mapPreference(p: RustNotificationPreference): NotificationPreferenceItem {
  return {
    id: p.id,
    category: p.category,
    in_app: p.in_app,
    desktop_push: p.desktop_push,
    email: p.desktop_push,
    threshold_percent: p.threshold_percent ?? null,
    quiet_hours_start: p.quiet_hours_start ?? null,
    quiet_hours_end: p.quiet_hours_end ?? null,
    digest: p.digest,
    locked: p.locked,
    updated_at: p.updated_at,
  };
}

export async function getNotifications(
  params?: GetNotificationsParams
): Promise<NotificationItem[]> {
  return ipcInvoke<NotificationItem[]>("list_notifications", { params: params ?? {} });
}

export async function getUnreadCount(): Promise<{ unread_count: number }> {
  const unread_count = await ipcInvoke<number>("get_unread_count");
  return { unread_count };
}

export async function markNotificationRead(id: string): Promise<{ success: boolean }> {
  const success = await ipcInvoke<boolean>("mark_notification_read", { notificationId: id });
  return { success };
}

export async function markAllNotificationsRead(): Promise<{ updated_count: number }> {
  const updated_count = await ipcInvoke<number>("mark_all_notifications_read");
  return { updated_count };
}

export async function getNotificationPreferences(): Promise<NotificationPreferenceItem[]> {
  const rows = await ipcInvoke<RustNotificationPreference[]>("get_notification_preferences");
  return rows.map(mapPreference);
}

export async function updateNotificationPreferences(
  preferences: Partial<NotificationPreferenceItem>[]
): Promise<NotificationPreferenceItem[]> {
  const payload = preferences.map((p) => ({
    category: p.category,
    in_app: p.in_app,
    desktop_push: p.desktop_push ?? p.email,
    threshold_percent:
      p.threshold_percent !== undefined && p.threshold_percent !== null
        ? String(p.threshold_percent)
        : null,
    quiet_hours_start: p.quiet_hours_start,
    quiet_hours_end: p.quiet_hours_end,
    digest: p.digest,
  }));
  const rows = await ipcInvoke<RustNotificationPreference[]>("update_notification_preferences", {
    preferences: payload,
  });
  return rows.map(mapPreference);
}

export async function evaluateNotifications(): Promise<{
  evaluated_at: string;
  created_count: number;
}> {
  return ipcInvoke("evaluate_notifications");
}
