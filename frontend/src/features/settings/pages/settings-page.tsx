import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  User,
  Building,
  Bell,
  Check,
  Save,
  AlertCircle,
  Lock,
  Layers,
  Shield,
  ShieldCheck,
  FileText,
  Download,
  HardDrive,
  RotateCcw,
} from "lucide-react";
import {
  getMe,
  updateMe,
  getWorkspaceSettings,
  updateWorkspaceSettings,
  getWorkspaceSummary,
  UserProfileData,
  WorkspaceSettingsData,
} from "../api/settings-api";
import {
  getNotificationPreferences,
  updateNotificationPreferences,
  NotificationPreferenceItem,
} from "@/features/notifications/api/notifications-api";
import { getDataMap, getExports } from "@/features/privacy/api/privacy-api";
import { ThemeToggle, ThemeMode } from "@/components/theme-toggle";
import { queryKeys } from "@/lib/query-keys";
import { DataExportDialog } from "@/features/privacy/components/data-export-dialog";
import { useWorkspace } from "@/lib/workspace-context";

type SettingsTab = "profile" | "workspace" | "security" | "privacy" | "notifications";

export const SettingsPage: React.FC = () => {
  const { appInfo } = useWorkspace();
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const queryClient = useQueryClient();

  const { data: meData, isLoading: isMeLoading } = useQuery({
    queryKey: queryKeys.settings.me,
    queryFn: getMe,
  });

  const { data: wsData, isLoading: isWsLoading } = useQuery({
    queryKey: queryKeys.settings.workspace,
    queryFn: getWorkspaceSettings,
  });

  const { data: summaryData } = useQuery({
    queryKey: queryKeys.settings.summary,
    queryFn: getWorkspaceSummary,
  });

  const { data: notifPrefs = [], isLoading: isPrefsLoading } = useQuery({
    queryKey: queryKeys.notifications.preferences,
    queryFn: getNotificationPreferences,
  });

  const { data: dataMap = [] } = useQuery({
    queryKey: ["privacy", "data-map"],
    queryFn: getDataMap,
  });

  const { data: exportsList = [] } = useQuery({
    queryKey: ["privacy", "exports"],
    queryFn: getExports,
  });

  const [profileForm, setProfileForm] = useState<Partial<UserProfileData>>({});
  const [wsForm, setWsForm] = useState<Partial<WorkspaceSettingsData>>({});
  const [prefsForm, setPrefsForm] = useState<NotificationPreferenceItem[]>([]);

  useEffect(() => {
    if (meData) {
      setProfileForm({
        display_name: meData.display_name,
        timezone: meData.timezone,
        locale: meData.locale,
        theme: meData.theme,
      });
    }
  }, [meData]);

  useEffect(() => {
    if (wsData) {
      setWsForm({
        name: wsData.name,
        reporting_currency: wsData.reporting_currency,
        timezone: wsData.timezone,
        week_start: wsData.week_start,
      });
    }
  }, [wsData]);

  useEffect(() => {
    if (notifPrefs.length > 0) {
      setPrefsForm([...notifPrefs]);
    }
  }, [notifPrefs]);

  const updateMeMutation = useMutation({
    mutationFn: updateMe,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.me });
      setFeedback({ type: "success", message: "Profile settings saved successfully." });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update profile settings.",
      });
    },
  });

  const updateWsMutation = useMutation({
    mutationFn: updateWorkspaceSettings,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.workspace });
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.summary });
      setFeedback({ type: "success", message: "Workspace settings saved successfully." });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update workspace settings.",
      });
    },
  });

  const updatePrefsMutation = useMutation({
    mutationFn: updateNotificationPreferences,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.preferences });
      setFeedback({ type: "success", message: "Notification preferences saved successfully." });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to update notification preferences.",
      });
    },
  });

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    updateMeMutation.mutate(profileForm);
  };

  const handleWsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    updateWsMutation.mutate(wsForm);
  };

  const handlePrefsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    updatePrefsMutation.mutate(prefsForm);
  };

  const handlePrefToggle = (category: string, field: "in_app" | "email") => {
    setPrefsForm((prev) =>
      prev.map((item) => {
        if (item.category === category) {
          if (category === "security" && field === "in_app") return item;
          return { ...item, [field]: !item[field] };
        }
        return item;
      })
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8 animate-in fade-in duration-150">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">
          Settings & Preferences
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Manage your local profile, workspace defaults, encryption status, and notifications.
        </p>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`p-4 rounded-xl flex items-center justify-between text-sm ${
            feedback.type === "success"
              ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
              : "bg-[var(--negative-bg)] text-[var(--negative)] border border-[var(--negative-border)]"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <Check className="w-4 h-4" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline hover:opacity-80 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3 overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === "profile"
              ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-xs"
              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)]"
          }`}
        >
          <User className="w-4 h-4" />
          <span>Profile</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("workspace")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === "workspace"
              ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-xs"
              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)]"
          }`}
        >
          <Building className="w-4 h-4" />
          <span>Workspace</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("security")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === "security"
              ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-xs"
              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)]"
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>Security</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("privacy")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === "privacy"
              ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-xs"
              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)]"
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Privacy & Data</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("notifications")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === "notifications"
              ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-xs"
              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)]"
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>Notifications</span>
        </button>
      </div>

      {/* TAB CONTENT: PROFILE */}
      {activeTab === "profile" && (
        <form onSubmit={handleProfileSubmit} className="space-y-6 max-w-xl">
          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <User className="w-4 h-4 text-[var(--accent)]" /> Local Profile
            </h2>

            <div>
              <label
                htmlFor="display_name"
                className="block text-xs font-medium text-[var(--text-muted)] mb-1"
              >
                Display Name
              </label>
              <input
                id="display_name"
                type="text"
                value={profileForm.display_name ?? ""}
                onChange={(e) => setProfileForm({ ...profileForm, display_name: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] text-sm focus:outline-hidden focus:border-[var(--accent)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="timezone"
                  className="block text-xs font-medium text-[var(--text-muted)] mb-1"
                >
                  Timezone
                </label>
                <input
                  id="timezone"
                  type="text"
                  value={profileForm.timezone ?? ""}
                  onChange={(e) => setProfileForm({ ...profileForm, timezone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] text-sm focus:outline-hidden focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label
                  htmlFor="locale"
                  className="block text-xs font-medium text-[var(--text-muted)] mb-1"
                >
                  Locale
                </label>
                <input
                  id="locale"
                  type="text"
                  value={profileForm.locale ?? ""}
                  onChange={(e) => setProfileForm({ ...profileForm, locale: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] text-sm focus:outline-hidden focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div className="pt-2">
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-2">
                Color Theme
              </label>
              <ThemeToggle
                value={profileForm.theme as ThemeMode}
                onChange={(theme) => setProfileForm({ ...profileForm, theme })}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={updateMeMutation.isPending || isMeLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold hover:opacity-90 shadow-xs transition-opacity cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{updateMeMutation.isPending ? "Saving..." : "Save Profile"}</span>
          </button>
        </form>
      )}

      {/* TAB CONTENT: WORKSPACE */}
      {activeTab === "workspace" && (
        <div className="space-y-8 max-w-3xl">
          <form onSubmit={handleWsSubmit} className="space-y-6 max-w-xl">
            <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-4">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Building className="w-4 h-4 text-[var(--accent)]" /> Workspace Configuration
              </h2>

              <div>
                <label
                  htmlFor="ws_name"
                  className="block text-xs font-medium text-[var(--text-muted)] mb-1"
                >
                  Workspace Name
                </label>
                <input
                  id="ws_name"
                  type="text"
                  value={wsForm.name ?? ""}
                  onChange={(e) => setWsForm({ ...wsForm, name: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] text-sm focus:outline-hidden focus:border-[var(--accent)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="reporting_currency"
                    className="block text-xs font-medium text-[var(--text-muted)] mb-1"
                  >
                    Reporting Currency
                  </label>
                  <input
                    id="reporting_currency"
                    type="text"
                    value={wsForm.reporting_currency ?? ""}
                    onChange={(e) =>
                      setWsForm({ ...wsForm, reporting_currency: e.target.value.toUpperCase() })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] text-sm focus:outline-hidden focus:border-[var(--accent)] uppercase"
                  />
                  <span className="text-[11px] text-[var(--text-muted)] mt-1 block">
                    Base currency for analytics and net worth.
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="week_start"
                    className="block text-xs font-medium text-[var(--text-muted)] mb-1"
                  >
                    First Day of Week
                  </label>
                  <select
                    id="week_start"
                    value={wsForm.week_start ?? 1}
                    onChange={(e) => setWsForm({ ...wsForm, week_start: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] text-sm focus:outline-hidden focus:border-[var(--accent)]"
                  >
                    <option value={1}>Monday (ISO)</option>
                    <option value={7}>Sunday</option>
                    <option value={6}>Saturday</option>
                  </select>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={updateWsMutation.isPending || isWsLoading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold hover:opacity-90 shadow-xs transition-opacity cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{updateWsMutation.isPending ? "Saving..." : "Save Workspace"}</span>
            </button>
          </form>

          {summaryData && (
            <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-4">
              <h3 className="text-sm font-semibold flex items-center gap-2 text-[var(--text)]">
                <Layers className="w-4 h-4 text-[var(--accent)]" /> Workspace Diagnostics
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl bg-[var(--surface-raised)]/30 border border-[var(--border)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Accounts</span>
                  <span className="text-lg font-bold text-[var(--text)]">
                    {summaryData.accounts_count}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[var(--surface-raised)]/30 border border-[var(--border)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Transactions</span>
                  <span className="text-lg font-bold text-[var(--text)]">
                    {summaryData.transactions_count}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[var(--surface-raised)]/30 border border-[var(--border)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Budgets</span>
                  <span className="text-lg font-bold text-[var(--text)]">
                    {summaryData.budgets_count}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[var(--surface-raised)]/30 border border-[var(--border)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Savings Goals</span>
                  <span className="text-lg font-bold text-[var(--text)]">
                    {summaryData.savings_goals_count}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[var(--surface-raised)]/30 border border-[var(--border)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Ledger Sequence</span>
                  <span className="text-lg font-bold text-[var(--text)]">
                    {summaryData.ledger_seq}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: SECURITY */}
      {activeTab === "security" && (
        <div className="space-y-6 max-w-2xl">
          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[var(--positive)]" /> Local Database
                  Encryption (SQLCipher)
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Your financial ledger is encrypted at rest using SQLCipher with a random 256-bit
                  key protected by your operating system credential store.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shrink-0">
                <Check className="w-3.5 h-3.5" />
                Active
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border)] text-xs">
              <div className="p-3 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)]">
                <span className="text-[11px] text-[var(--text-muted)] block">Cipher Engine</span>
                <span className="font-mono font-semibold text-[var(--text)]">
                  {appInfo?.cipher_version || "SQLCipher 4"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)]">
                <span className="text-[11px] text-[var(--text-muted)] block flex items-center gap-1">
                  <HardDrive className="w-3 h-3" /> Storage Path
                </span>
                <span className="font-mono text-[11px] text-[var(--text)] break-all">
                  {appInfo?.data_dir || "%LOCALAPPDATA%/XakuFinance"}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2 text-[var(--text)]">
                  <Lock className="w-4 h-4 text-[var(--accent)]" /> Optional Application Lock
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                  Disabled by default so you can open XakuFinance immediately. Optional local PIN
                  and password locking will be configurable here alongside portable encrypted
                  backups. Application locking guards UI access on a shared screen and is separate
                  from SQLCipher database encryption.
                </p>
              </div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-muted)] shrink-0">
                Disabled
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: PRIVACY & DATA */}
      {activeTab === "privacy" && (
        <div className="space-y-6 max-w-3xl">
          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Download className="w-4 h-4 text-[var(--accent)]" /> Data Export & Portability
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Export your local financial records in portable JSON or CSV formats. Unencrypted
                  exports should be stored securely.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsExportOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-xs font-semibold hover:opacity-90 shadow-xs transition-opacity cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Data</span>
              </button>
            </div>

            {exportsList.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                <span className="text-xs font-semibold text-[var(--text)] block">
                  Recent Exports
                </span>
                <div className="divide-y divide-[var(--border)]">
                  {exportsList.map((job) => (
                    <div key={job.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-[var(--text)] uppercase">
                          {job.format}
                        </span>
                        <span className="text-[var(--text-muted)] ml-2 capitalize">
                          ({job.scope})
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)] block">
                          {new Date(job.created_at).toLocaleDateString()} •{" "}
                          {(job.file_size_bytes / 1024).toFixed(1)} KB
                        </span>
                      </div>

                      {job.download_url && job.status === "completed" ? (
                        <a
                          href={job.download_url}
                          download
                          className="px-3 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] font-medium text-[var(--text)] flex items-center gap-1 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </a>
                      ) : (
                        <span className="text-[var(--text-muted)] capitalize">{job.status}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <FileText className="w-4 h-4 text-[var(--accent)]" /> Data Transparency Map
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              All financial data resides exclusively on your computer inside your encrypted SQLite
              database.
            </p>

            <div className="space-y-3 pt-2">
              {dataMap.map((item, i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-xl bg-[var(--surface-raised)]/30 border border-[var(--border)] space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text)]">{item.category}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--surface-raised)] text-[var(--text-muted)] font-mono">
                      {item.lawful_basis}
                    </span>
                  </div>
                  <p className="text-[var(--text-muted)] leading-relaxed">{item.description}</p>
                  <div className="pt-1 text-[11px] text-[var(--accent-text)] flex items-center gap-1.5">
                    <strong>Retention:</strong>
                    <span>{item.retention}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-3">
            <h2 className="text-base font-semibold flex items-center gap-2 text-[var(--text)]">
              <RotateCcw className="w-4 h-4 text-[var(--accent)]" /> Local Data Management
            </h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Because XakuFinance runs locally without cloud accounts, you control your database
              directly. Full portable ZIP Backup &amp; Restore and local workspace reset controls
              are wired in the Backup &amp; Recovery milestone.
            </p>
          </div>
        </div>
      )}

      {/* TAB CONTENT: NOTIFICATIONS */}
      {activeTab === "notifications" && (
        <form onSubmit={handlePrefsSubmit} className="space-y-6 max-w-2xl">
          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[var(--accent)]" /> Delivery Channels
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Configure in-app and desktop alerts. Integrity warnings remain active for safety.
                </p>
              </div>
            </div>

            <div className="divide-y divide-[var(--border)]">
              {prefsForm.map((pref) => (
                <div key={pref.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {pref.category === "security" ? (
                      <div className="p-2 rounded-lg bg-[var(--negative-bg)] text-[var(--negative)]">
                        <Lock className="w-4 h-4" />
                      </div>
                    ) : (
                      <div className="p-2 rounded-lg bg-[var(--accent)]/10 text-[var(--accent)]">
                        <Bell className="w-4 h-4" />
                      </div>
                    )}
                    <div>
                      <span className="text-sm font-semibold capitalize text-[var(--text)]">
                        {pref.category === "bill" ? "Bills & Recurring" : pref.category}
                      </span>
                      {pref.category === "security" && (
                        <span className="block text-[11px] text-[var(--negative)] font-medium">
                          Security notifications are locked to active
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-6">
                    <label className="flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pref.in_app}
                        disabled={pref.locked || pref.category === "security"}
                        onChange={() => handlePrefToggle(pref.category, "in_app")}
                        className="rounded border-[var(--border)] text-[var(--accent)] w-4 h-4 disabled:opacity-60"
                      />
                      <span>In-App</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={updatePrefsMutation.isPending || isPrefsLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold hover:opacity-90 shadow-xs transition-opacity cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{updatePrefsMutation.isPending ? "Saving..." : "Save Preferences"}</span>
          </button>
        </form>
      )}

      <DataExportDialog
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["privacy", "exports"] });
          setFeedback({
            type: "success",
            message: "Workspace data export generated successfully.",
          });
        }}
      />
    </div>
  );
};
