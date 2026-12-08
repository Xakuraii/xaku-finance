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
  Database,
  ArchiveRestore,
  Trash2,
  FolderTree,
  Activity,
} from "lucide-react";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { openPath } from "@tauri-apps/plugin-opener";
import {
  getMe,
  updateMe,
  getWorkspaceSettings,
  updateWorkspaceSettings,
  getWorkspaceSummary,
  listCurrencies,
  upsertCurrency,
  listExchangeRates,
  upsertExchangeRate,
  getAppLockStatus,
  setAppLock,
  disableAppLock,
  lockAppNow,
  runVaultHealthCheck,
  UserProfileData,
  WorkspaceSettingsData,
  VaultHealthReport,
} from "../api/settings-api";
import {
  getNotificationPreferences,
  updateNotificationPreferences,
  evaluateNotifications,
  NotificationPreferenceItem,
} from "@/features/notifications/api/notifications-api";
import {
  getDataMap,
  getExports,
  getStorageDiagnostics,
  resetLocalData,
} from "@/features/privacy/api/privacy-api";
import { reconcileLedger, ReconciliationReport } from "@/features/transactions/api";
import { isTauriRuntime } from "@/lib/ipc/client";
import { ThemeToggle, ThemeMode } from "@/components/theme-toggle";
import { queryKeys } from "@/lib/query-keys";
import { DataExportDialog } from "@/features/privacy/components/data-export-dialog";
import { LegacyMigrationDialog } from "@/features/migration/components/legacy-migration-dialog";
import { RestoreBackupDialog } from "@/features/backup/components/restore-backup-dialog";
import { CategoryTagManagerDialog } from "@/features/categories/components/category-tag-manager-dialog";
import {
  BackupSettings,
  createBackup,
  deleteBackup,
  getBackupSettings,
  listBackups,
  runScheduledBackupIfDue,
  updateBackupSettings,
} from "@/features/backup/api/backup-api";
import { useWorkspace } from "@/lib/workspace-context";

type SettingsTab = "profile" | "workspace" | "security" | "backups" | "privacy" | "notifications";

export const SettingsPage: React.FC = () => {
  const { appInfo } = useWorkspace();
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isMigrationOpen, setIsMigrationOpen] = useState(false);
  const [isRestoreOpen, setIsRestoreOpen] = useState(false);
  const [isCategoryTagOpen, setIsCategoryTagOpen] = useState(false);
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
  const [currForm, setCurrForm] = useState({ code: "", name: "", symbol: "", minor_unit: 2 });
  const [rateForm, setRateForm] = useState({
    base_currency: "USD",
    quote_currency: "KHR",
    rate: "4100",
    effective_date: new Date().toISOString().slice(0, 10),
  });
  const [lockMode, setLockMode] = useState<"pin" | "password">("pin");
  const [lockSecret, setLockSecret] = useState("");
  const [lockCurrentSecret, setLockCurrentSecret] = useState("");
  const [resetPhrase, setResetPhrase] = useState("");
  const [reconResult, setReconResult] = useState<ReconciliationReport | null>(null);
  const [healthReport, setHealthReport] = useState<VaultHealthReport | null>(null);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [backupPassphrase, setBackupPassphrase] = useState("");
  const [backupPassphraseConfirm, setBackupPassphraseConfirm] = useState("");
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [backupScheduleForm, setBackupScheduleForm] = useState<Partial<BackupSettings>>({});

  const { data: currencies = [] } = useQuery({
    queryKey: ["settings", "currencies"],
    queryFn: () => listCurrencies(false),
    enabled: isTauriRuntime(),
  });

  const { data: exchangeRates = [] } = useQuery({
    queryKey: ["settings", "exchange-rates"],
    queryFn: () => listExchangeRates(),
    enabled: isTauriRuntime(),
  });

  const { data: appLock } = useQuery({
    queryKey: ["settings", "app-lock"],
    queryFn: getAppLockStatus,
    enabled: isTauriRuntime(),
  });

  const { data: storageDiag } = useQuery({
    queryKey: ["settings", "storage-diagnostics"],
    queryFn: getStorageDiagnostics,
    enabled: isTauriRuntime(),
  });

  const { data: backupsList = [] } = useQuery({
    queryKey: ["backups", "list"],
    queryFn: listBackups,
    enabled: isTauriRuntime(),
  });

  const { data: backupSettings } = useQuery({
    queryKey: ["backups", "settings"],
    queryFn: getBackupSettings,
    enabled: isTauriRuntime(),
  });

  useEffect(() => {
    if (backupSettings) {
      setBackupScheduleForm(backupSettings);
    }
  }, [backupSettings]);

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

  const handlePrefToggle = (category: string, field: "in_app" | "email" | "desktop_push") => {
    setPrefsForm((prev) =>
      prev.map((item) => {
        if (item.category === category) {
          if (category === "security" && field === "in_app") return item;
          const nextVal = !item[field];
          if (field === "desktop_push" || field === "email") {
            return { ...item, desktop_push: nextVal, email: nextVal };
          }
          return { ...item, [field]: nextVal };
        }
        return item;
      })
    );
  };

  const handlePrefField = (
    category: string,
    field: "quiet_hours_start" | "quiet_hours_end",
    value: string
  ) => {
    setPrefsForm((prev) =>
      prev.map((item) =>
        item.category === category ? { ...item, [field]: value || null } : item
      )
    );
  };

  const addCurrencyMutation = useMutation({
    mutationFn: () =>
      upsertCurrency({
        code: currForm.code,
        name: currForm.name,
        symbol: currForm.symbol,
        minor_unit: Number(currForm.minor_unit),
        is_active: true,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings", "currencies"] });
      setCurrForm({ code: "", name: "", symbol: "", minor_unit: 2 });
      setFeedback({ type: "success", message: "Currency saved to local registry." });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to save currency.",
      });
    },
  });

  const addRateMutation = useMutation({
    mutationFn: () => upsertExchangeRate({ ...rateForm, source: "manual" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings", "exchange-rates"] });
      setFeedback({ type: "success", message: "Exchange rate recorded in local ledger." });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to save exchange rate.",
      });
    },
  });

  const setLockMutation = useMutation({
    mutationFn: () =>
      setAppLock({
        secret: lockSecret,
        mode: lockMode,
        auto_lock_minutes: 15,
        current_secret: lockCurrentSecret || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings", "app-lock"] });
      setLockSecret("");
      setLockCurrentSecret("");
      setFeedback({ type: "success", message: "Application lock configured." });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to configure application lock.",
      });
    },
  });

  const disableLockMutation = useMutation({
    mutationFn: () => disableAppLock(lockCurrentSecret || undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings", "app-lock"] });
      setLockCurrentSecret("");
      setFeedback({ type: "success", message: "Application lock disabled." });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to disable application lock.",
      });
    },
  });

  const handleCreatePortableBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!isTauriRuntime()) {
      setFeedback({
        type: "error",
        message: "Creating portable encrypted backups requires the desktop runtime.",
      });
      return;
    }
    if (backupPassphrase.trim().length < 8) {
      setFeedback({
        type: "error",
        message: "Backup passphrase must be at least 8 characters.",
      });
      return;
    }
    if (backupPassphrase !== backupPassphraseConfirm) {
      setFeedback({
        type: "error",
        message: "Backup passphrase confirmation does not match.",
      });
      return;
    }

    try {
      const today = new Date().toISOString().slice(0, 10);
      const selected = await saveFileDialog({
        title: "Save Encrypted Portable Backup (.zip)",
        defaultPath: `xakufinance_backup_${today}.zip`,
        filters: [{ name: "XakuFinance Encrypted Backup", extensions: ["zip"] }],
      });
      if (!selected) return;

      setIsCreatingBackup(true);
      const created = await createBackup({
        destinationPath: selected,
        passphrase: backupPassphrase.trim(),
        backupType: "manual",
      });
      setBackupPassphrase("");
      setBackupPassphraseConfirm("");
      queryClient.invalidateQueries({ queryKey: ["backups", "list"] });
      setFeedback({
        type: "success",
        message: `Portable encrypted backup verified and saved to ${created.file_path}`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to create encrypted backup.",
      });
    } finally {
      setIsCreatingBackup(false);
    }
  };

  const updateBackupSettingsMutation = useMutation({
    mutationFn: () =>
      updateBackupSettings({
        auto_enabled: backupScheduleForm.auto_enabled,
        frequency: backupScheduleForm.frequency,
        backup_on_exit: backupScheduleForm.backup_on_exit,
        retention_count: backupScheduleForm.retention_count,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["backups"] });
      setFeedback({ type: "success", message: "Automatic backup schedule saved." });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update backup schedule.",
      });
    },
  });

  const deleteBackupMutation = useMutation({
    mutationFn: (id: string) => deleteBackup(id, true),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["backups", "list"] });
      setFeedback({ type: "success", message: "Backup archive deleted." });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to delete backup.",
      });
    },
  });

  const handleVerifyLedger = async () => {
    try {
      const rep = await reconcileLedger();
      setReconResult(rep);
      setFeedback({
        type: rep.balanced ? "success" : "error",
        message: rep.balanced
          ? `Ledger verified: ${rep.checked_entries} entries & ${rep.checked_postings} postings balanced with 0 drift.`
          : `Ledger drift detected: ${rep.drift_details.join("; ")}`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to verify ledger.",
      });
    }
  };

  const handleRunHealthCheck = async () => {
    try {
      setIsCheckingHealth(true);
      const report = await runVaultHealthCheck();
      setHealthReport(report);
      setFeedback({
        type: report.ok ? "success" : "error",
        message: report.ok
          ? `Vault health check passed (${report.cipher_version}, schema v${report.schema_version}, WAL ${report.journal_mode}).`
          : "Vault health check detected an integrity or foreign-key anomaly.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to run vault health check.",
      });
    } finally {
      setIsCheckingHealth(false);
    }
  };

  const resetMutation = useMutation({
    mutationFn: () => resetLocalData(resetPhrase),
    onSuccess: () => {
      setResetPhrase("");
      queryClient.clear();
      setFeedback({
        type: "success",
        message: "Local database cleared. Reload or initialize a fresh workspace.",
      });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to reset local data.",
      });
    },
  });

  return (
    <div className="settings-page space-y-6">
      {/* Page Title */}
      <div className="workspace-page-header">
        <div>
        <h1 className="workspace-page-title">
          Settings & Preferences
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Manage your local profile, workspace defaults, encryption status, and notifications.
        </p>
        </div>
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
      <div className="settings-layout">
      <nav aria-label="Settings sections" className="settings-nav">
        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          aria-current={activeTab === "profile" ? "page" : undefined}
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
          aria-current={activeTab === "workspace" ? "page" : undefined}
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
          aria-current={activeTab === "security" ? "page" : undefined}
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
          onClick={() => setActiveTab("backups")}
          aria-current={activeTab === "backups" ? "page" : undefined}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === "backups"
              ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-xs"
              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)]"
          }`}
        >
          <ArchiveRestore className="w-4 h-4" />
          <span>Backup & Restore</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("privacy")}
          aria-current={activeTab === "privacy" ? "page" : undefined}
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
          aria-current={activeTab === "notifications" ? "page" : undefined}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === "notifications"
              ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-xs"
              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)]"
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>Notifications</span>
        </button>
      </nav>
      <div className="settings-content">

      {/* TAB CONTENT: PROFILE */}
      {activeTab === "profile" && (
        <form onSubmit={handleProfileSubmit} className="space-y-6">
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
        <div className="space-y-8">
          <form onSubmit={handleWsSubmit} className="space-y-6">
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

          {/* Currencies & Exchange Rates Management */}
          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Currencies &amp; Exchange Rates
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Configure active currencies (USD, KHR, and custom ISO codes) and historical FX rates.
              </p>
            </div>

            {currencies.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {currencies.map((c) => (
                  <span
                    key={c.code}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-mono text-[var(--text)]"
                  >
                    <span className="font-bold text-gold">{c.symbol}</span>
                    <span>{c.code}</span>
                    <span className="text-[10px] text-muted">({c.minor_unit} dp)</span>
                  </span>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs">
              <input
                type="text"
                placeholder="EUR"
                maxLength={3}
                value={currForm.code}
                onChange={(e) => setCurrForm({ ...currForm, code: e.target.value.toUpperCase() })}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] uppercase font-mono"
              />
              <input
                type="text"
                placeholder="Euro"
                value={currForm.name}
                onChange={(e) => setCurrForm({ ...currForm, name: e.target.value })}
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)]"
              />
              <input
                type="text"
                placeholder="Symbol (€)"
                value={currForm.symbol}
                onChange={(e) => setCurrForm({ ...currForm, symbol: e.target.value })}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)]"
              />
              <select
                aria-label="Decimal places"
                value={currForm.minor_unit}
                onChange={(e) =>
                  setCurrForm({ ...currForm, minor_unit: Number.parseInt(e.target.value, 10) })
                }
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)]"
              >
                <option value={0}>0 decimals</option>
                <option value={2}>2 decimals</option>
                <option value={3}>3 decimals</option>
                <option value={4}>4 decimals</option>
              </select>
              <button
                type="button"
                disabled={addCurrencyMutation.isPending}
                onClick={() => addCurrencyMutation.mutate()}
                className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--on-accent)] font-semibold cursor-pointer disabled:opacity-50"
              >
                Save Currency
              </button>
            </div>

            <div className="border-t border-[var(--border)] pt-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <input
                  type="text"
                  placeholder="Base (USD)"
                  maxLength={3}
                  value={rateForm.base_currency}
                  onChange={(e) =>
                    setRateForm({ ...rateForm, base_currency: e.target.value.toUpperCase() })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] uppercase font-mono"
                />
                <input
                  type="text"
                  placeholder="Quote (KHR)"
                  maxLength={3}
                  value={rateForm.quote_currency}
                  onChange={(e) =>
                    setRateForm({ ...rateForm, quote_currency: e.target.value.toUpperCase() })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] uppercase font-mono"
                />
                <input
                  type="text"
                  placeholder="Rate (4100)"
                  value={rateForm.rate}
                  onChange={(e) => setRateForm({ ...rateForm, rate: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] font-mono"
                />
                <input
                  type="date"
                  value={rateForm.effective_date}
                  onChange={(e) => setRateForm({ ...rateForm, effective_date: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)]"
                />
                <button
                  type="button"
                  disabled={addRateMutation.isPending}
                  onClick={() => addRateMutation.mutate()}
                  className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface)] font-semibold text-[var(--text)] cursor-pointer"
                >
                  Save FX Rate
                </button>
              </div>

              {exchangeRates.length > 0 && (
                <div className="text-[11px] font-mono text-muted flex flex-wrap gap-2">
                  {exchangeRates.slice(0, 6).map((r) => (
                    <span
                      key={r.id}
                      className="px-2 py-0.5 rounded bg-[var(--surface-raised)] border border-[var(--border)]"
                    >
                      1 {r.base_currency} = {r.rate} {r.quote_currency} ({r.effective_date})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Categories & Tags Manager */}
          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
                <FolderTree className="w-4 h-4 text-[var(--accent)]" />
                Categories &amp; Tags Taxonomy
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Create, rename, recolor, and archive income/expense categories or transaction tags.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsCategoryTagOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface)] text-xs font-semibold text-[var(--text)] cursor-pointer shrink-0"
            >
              Manage Categories &amp; Tags
            </button>
          </div>
        </div>
      )}

      {/* TAB CONTENT: SECURITY */}
      {activeTab === "security" && (
        <div className="space-y-6">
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

          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2 text-[var(--text)]">
                  <Lock className="w-4 h-4 text-[var(--accent)]" /> Optional Application Lock
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                  Disabled by default so you can open XakuFinance immediately. Set a local PIN or
                  password with Argon2id hashing to guard shared screens.
                </p>
              </div>
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium border shrink-0 ${
                  appLock?.enabled
                    ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                    : "bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-muted)]"
                }`}
              >
                {appLock?.enabled ? `Enabled (${appLock.mode})` : "Disabled"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pt-2 border-t border-[var(--border)]">
              <select
                value={lockMode}
                onChange={(e) => setLockMode(e.target.value as "pin" | "password")}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)]"
              >
                <option value="pin">Numeric PIN (4+ digits)</option>
                <option value="password">Password (6+ chars)</option>
              </select>
              <input
                type="password"
                placeholder={lockMode === "pin" ? "New PIN" : "New password"}
                value={lockSecret}
                onChange={(e) => setLockSecret(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)]"
              />
              {appLock?.enabled && (
                <input
                  type="password"
                  placeholder="Current PIN/password"
                  value={lockCurrentSecret}
                  onChange={(e) => setLockCurrentSecret(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)]"
                />
              )}
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                disabled={!lockSecret || setLockMutation.isPending}
                onClick={() => setLockMutation.mutate()}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--on-accent)] font-semibold cursor-pointer disabled:opacity-50"
              >
                {appLock?.enabled ? "Update Lock Secret" : "Enable App Lock"}
              </button>
              {appLock?.enabled && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      void lockAppNow().then(() =>
                        queryClient.invalidateQueries({ queryKey: ["settings", "app-lock"] })
                      )
                    }
                    className="px-3.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] font-medium cursor-pointer"
                  >
                    Lock Screen Now
                  </button>
                  <button
                    type="button"
                    disabled={disableLockMutation.isPending}
                    onClick={() => disableLockMutation.mutate()}
                    className="px-3.5 py-1.5 rounded-lg border border-[var(--negative-border)] text-[var(--negative)] font-medium cursor-pointer"
                  >
                    Disable Lock
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text)]">
                  Storage Maintenance &amp; Ledger Integrity
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Run a real-time double-entry zero-sum check or full SQLCipher integrity scan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isCheckingHealth}
                  onClick={handleRunHealthCheck}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface)] text-xs font-semibold text-[var(--text)] cursor-pointer disabled:opacity-50"
                >
                  <Activity className="w-3.5 h-3.5 text-[var(--accent)]" />
                  {isCheckingHealth ? "Scanning..." : "Vault Health Check"}
                </button>
                <button
                  type="button"
                  onClick={handleVerifyLedger}
                  className="px-3.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface)] text-xs font-semibold text-[var(--text)] cursor-pointer"
                >
                  Verify Ledger Integrity
                </button>
              </div>
            </div>
            {storageDiag && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <div className="p-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                  <span className="text-[10px] text-muted block">Schema</span>
                  v{storageDiag.schema_version}
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                  <span className="text-[10px] text-muted block">DB Size</span>
                  {(storageDiag.db_size_bytes / 1024).toFixed(1)} KB
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                  <span className="text-[10px] text-muted block">Entries</span>
                  {reconResult?.checked_entries ?? storageDiag.checked_entries}
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                  <span className="text-[10px] text-muted block">Status</span>
                  {(reconResult?.balanced ?? storageDiag.ledger_balanced) ? "Balanced" : "Drift"}
                </div>
              </div>
            )}
            {healthReport && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono pt-1">
                <div className="p-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                  <span className="text-[10px] text-muted block">SQLite Integrity</span>
                  {healthReport.integrity_ok ? "PRAGMA ok" : "Failed"}
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                  <span className="text-[10px] text-muted block">Foreign Keys</span>
                  {healthReport.foreign_keys_ok ? "Valid" : "Violations"}
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                  <span className="text-[10px] text-muted block">Journal Mode</span>
                  {healthReport.journal_mode.toUpperCase()}
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                  <span className="text-[10px] text-muted block">Cipher</span>
                  {healthReport.cipher_version}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT: BACKUP & RESTORE */}
      {activeTab === "backups" && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreatePortableBackup}
            className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[var(--accent)]" /> Create Portable Encrypted
                  Backup (.zip)
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Packages your SQLCipher database and integrity manifest into a portable ZIP
                  encrypted with an Argon2id key derived from your passphrase. You can restore this
                  file on another computer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRestoreOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface)] text-xs font-semibold text-[var(--text)] cursor-pointer shrink-0"
              >
                <ArchiveRestore className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Restore Backup</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="backup-passphrase"
                  className="block text-xs font-medium text-[var(--text-muted)] mb-1"
                >
                  Encryption Passphrase (min 8 chars)
                </label>
                <input
                  id="backup-passphrase"
                  type="password"
                  value={backupPassphrase}
                  onChange={(e) => setBackupPassphrase(e.target.value)}
                  placeholder="Enter strong backup passphrase"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-sm text-[var(--text)]"
                />
              </div>
              <div>
                <label
                  htmlFor="backup-passphrase-confirm"
                  className="block text-xs font-medium text-[var(--text-muted)] mb-1"
                >
                  Confirm Passphrase
                </label>
                <input
                  id="backup-passphrase-confirm"
                  type="password"
                  value={backupPassphraseConfirm}
                  onChange={(e) => setBackupPassphraseConfirm(e.target.value)}
                  placeholder="Re-enter passphrase"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-sm text-[var(--text)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isCreatingBackup}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isCreatingBackup ? "Encrypting & Verifying..." : "Create & Verify Portable Backup"}
              </span>
            </button>
          </form>

          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Automatic Local Backup Schedule
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Scheduled local backups remain encrypted with your device credential store and prune
                automatically to your retention limit.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="flex items-center gap-2 p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={backupScheduleForm.auto_enabled ?? true}
                  onChange={(e) =>
                    setBackupScheduleForm({ ...backupScheduleForm, auto_enabled: e.target.checked })
                  }
                />
                <span className="font-medium text-[var(--text)]">Enable Auto Backups</span>
              </label>

              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Frequency</label>
                <select
                  value={backupScheduleForm.frequency ?? "daily"}
                  onChange={(e) =>
                    setBackupScheduleForm({
                      ...backupScheduleForm,
                      frequency: e.target.value as "daily" | "weekly" | "monthly",
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text)]"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Retain Last N Backups
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={backupScheduleForm.retention_count ?? 10}
                  onChange={(e) =>
                    setBackupScheduleForm({
                      ...backupScheduleForm,
                      retention_count: Number(e.target.value) || 1,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-mono text-[var(--text)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={updateBackupSettingsMutation.isPending}
                onClick={() => updateBackupSettingsMutation.mutate()}
                className="px-3.5 py-2 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                Save Schedule
              </button>
              <button
                type="button"
                onClick={() =>
                  void runScheduledBackupIfDue().then((created) => {
                    queryClient.invalidateQueries({ queryKey: ["backups"] });
                    setFeedback({
                      type: "success",
                      message: created
                        ? `Created scheduled backup at ${created.file_path}`
                        : "Scheduled backup check complete (up to date).",
                    });
                  })
                }
                className="px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-medium text-[var(--text)] cursor-pointer"
              >
                Run Scheduled Backup Check
              </button>
            </div>
          </div>

          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] shadow-xs space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text)]">Backup History</h3>
            {backupsList.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No verified backups recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {backupsList.map((b) => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--text)] capitalize">
                          {b.backup_type.replace("_", " ")}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-muted)]">
                          {b.is_portable ? "Portable Argon2id" : "Local Keystore"}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--positive-bg)] text-[var(--positive)]">
                          {b.verification_status}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono truncate mt-0.5">
                        {new Date(b.created_at).toLocaleString()} · {(b.file_size_bytes / 1024).toFixed(1)} KB · {b.file_path}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteBackupMutation.mutate(b.id)}
                      className="p-1.5 rounded-lg border border-[var(--border)] text-[var(--negative)] hover:bg-[var(--negative-bg)] cursor-pointer shrink-0"
                      title="Delete backup"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT: PRIVACY & DATA */}
      {activeTab === "privacy" && (
        <div className="space-y-6">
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

                      {job.file_path && job.status === "completed" ? (
                        <button
                          type="button"
                          onClick={() => void openPath(job.file_path!)}
                          className="px-3 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] font-medium text-[var(--text)] flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Open File</span>
                        </button>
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
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Database className="w-4 h-4 text-[var(--accent)]" /> Migrate from XakuFinance
                  0.1.0
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Import a verified <span className="font-mono">xakufinance-legacy-export-v1</span>{" "}
                  JSON archive exported from XakuFinance 0.1.0 with full balance and ledger parity
                  checks. Your current vault is backed up first.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMigrationOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface)] text-xs font-semibold text-[var(--text)] cursor-pointer shrink-0"
              >
                <Database className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Import 0.1.0 Data</span>
              </button>
            </div>
          </div>

          <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--negative-border)] shadow-xs space-y-3">
            <h2 className="text-base font-semibold flex items-center gap-2 text-[var(--negative)]">
              <RotateCcw className="w-4 h-4" /> Local Data Reset
            </h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Permanently wipe all local accounts, transactions, budgets, and settings from this
              computer. Export a backup before resetting. Type <strong className="font-mono text-[var(--text)]">RESET</strong> to confirm.
            </p>
            <div className="flex items-center gap-2 max-w-sm">
              <input
                type="text"
                placeholder="Type RESET"
                value={resetPhrase}
                onChange={(e) => setResetPhrase(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-mono text-[var(--text)]"
              />
              <button
                type="button"
                disabled={resetPhrase.trim() !== "RESET" || resetMutation.isPending}
                onClick={() => resetMutation.mutate()}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--negative)] text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                Wipe Local Vault
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: NOTIFICATIONS */}
      {activeTab === "notifications" && (
        <form onSubmit={handlePrefsSubmit} className="space-y-6">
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

                  <div className="flex flex-wrap items-center gap-4">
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
                    <label className="flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pref.desktop_push ?? pref.email}
                        onChange={() => handlePrefToggle(pref.category, "desktop_push")}
                        className="rounded border-[var(--border)] text-[var(--accent)] w-4 h-4"
                      />
                      <span>OS Push</span>
                    </label>
                    <div className="flex items-center gap-1 text-[11px] text-muted">
                      <span>Quiet:</span>
                      <input
                        type="time"
                        value={pref.quiet_hours_start ?? ""}
                        onChange={(e) =>
                          handlePrefField(pref.category, "quiet_hours_start", e.target.value)
                        }
                        aria-label={`${pref.category} quiet start`}
                        className="px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)]"
                      />
                      <span>–</span>
                      <input
                        type="time"
                        value={pref.quiet_hours_end ?? ""}
                        onChange={(e) =>
                          handlePrefField(pref.category, "quiet_hours_end", e.target.value)
                        }
                        aria-label={`${pref.category} quiet end`}
                        className="px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={updatePrefsMutation.isPending || isPrefsLoading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold hover:opacity-90 shadow-xs transition-opacity cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{updatePrefsMutation.isPending ? "Saving..." : "Save Preferences"}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void evaluateNotifications().then((res) => {
                  queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
                  queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unreadCount });
                  setFeedback({
                    type: "success",
                    message: `Evaluated alert rules (${res.created_count} new alert(s)).`,
                  });
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-sm font-medium text-[var(--text)] cursor-pointer"
            >
              <Bell className="w-4 h-4 text-[var(--accent)]" />
              <span>Evaluate Alerts Now</span>
            </button>
          </div>
        </form>
      )}

      </div>
      </div>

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

      <LegacyMigrationDialog open={isMigrationOpen} onOpenChange={setIsMigrationOpen} />
      <RestoreBackupDialog open={isRestoreOpen} onOpenChange={setIsRestoreOpen} />
      <CategoryTagManagerDialog open={isCategoryTagOpen} onOpenChange={setIsCategoryTagOpen} />
    </div>
  );
};
