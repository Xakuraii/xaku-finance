import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Building2,
  CheckCircle2,
  AlertCircle,
  HardDriveDownload,
  Shield,
  ShieldCheck,
  User,
} from "lucide-react";
import { ProfileSection } from "../components/profile-section";
import { WorkspaceSection } from "../components/workspace-section";
import { SecuritySection } from "../components/security-section";
import { BackupSection } from "../components/backup-section";
import { PrivacySection } from "../components/privacy-section";
import { NotificationsSection } from "../components/notifications-section";
import { DataExportDialog } from "@/features/privacy/components/data-export-dialog";
import { LegacyMigrationDialog } from "@/features/migration/components/legacy-migration-dialog";
import { RestoreBackupDialog } from "@/features/backup/components/restore-backup-dialog";
import { CategoryTagManagerDialog } from "@/features/categories/components/category-tag-manager-dialog";
import { PageHeader } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";
import { cn } from "@/lib/utils";

type SettingsTab =
  | "profile"
  | "workspace"
  | "security"
  | "backup"
  | "privacy"
  | "notifications";

const SETTINGS_NAV: Array<{
  id: SettingsTab;
  label: string;
  subtitle: string;
  Icon: React.ElementType;
}> = [
  { id: "profile", label: "Profile", subtitle: "Local identity & locale", Icon: User },
  {
    id: "workspace",
    label: "Workspace",
    subtitle: "Theme, FX rate & diagnostics",
    Icon: Building2,
  },
  { id: "security", label: "Security", subtitle: "SQLCipher & App Lock", Icon: Shield },
  {
    id: "backup",
    label: "Backup & Restore",
    subtitle: "Snapshots & disaster recovery",
    Icon: HardDriveDownload,
  },
  {
    id: "privacy",
    label: "Privacy & Data",
    subtitle: "Exports, data map & reset",
    Icon: ShieldCheck,
  },
  {
    id: "notifications",
    label: "Notifications",
    subtitle: "Alerts, push & quiet hours",
    Icon: Bell,
  },
];

export const SettingsPage: React.FC = () => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isMigrationOpen, setIsMigrationOpen] = useState(false);
  const [isRestoreOpen, setIsRestoreOpen] = useState(false);
  const [isCategoryTagOpen, setIsCategoryTagOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Settings & Preferences")}
        subtitle={t("Manage your local profile, visual theme, currency conversion rules, encryption lock, encrypted backups, and alert channels.")}
      />

      {feedback && (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-xs",
            feedback.type === "success"
              ? "border-[var(--positive-border)] bg-[var(--positive-bg)] text-[var(--positive)]"
              : "border-[var(--negative-border)] bg-[var(--negative-bg)] text-[var(--negative)]"
          )}
        >
          <div className="flex items-center gap-2 font-medium">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            {t("Dismiss")}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Settings Rail */}
        <aside className="lg:col-span-3">
          <nav
            aria-label={t("Settings sections")}
            className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-2 shadow-[var(--shadow-sm)]"
          >
            {SETTINGS_NAV.map((item) => {
              const Icon = item.Icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={t(item.label)}
                  onClick={() => {
                    setActiveTab(item.id);
                    setFeedback(null);
                  }}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-left transition-colors cursor-pointer shrink-0 lg:w-full",
                    isActive
                      ? "bg-[var(--accent-soft)] text-[var(--text)] font-semibold"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
                  )}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="hidden lg:block absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[var(--accent)]"
                    />
                  )}
                  <Icon
                    aria-hidden="true"
                    className={cn(
                      "w-4 h-4 shrink-0",
                      isActive ? "text-[var(--accent-text)]" : "text-[var(--text-faint)]"
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block text-xs sm:text-[13px] leading-tight whitespace-nowrap">
                      {t(item.label)}
                    </span>
                    <span
                      aria-hidden="true"
                      className="hidden lg:block text-[11px] font-normal text-[var(--text-muted)] truncate mt-0.5"
                    >
                      {t(item.subtitle)}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Settings Workspace */}
        <div className="lg:col-span-9 min-w-0">
          {activeTab === "profile" && <ProfileSection onFeedback={setFeedback} />}
          {activeTab === "workspace" && (
            <WorkspaceSection
              onFeedback={setFeedback}
              onOpenCategories={() => setIsCategoryTagOpen(true)}
              onOpenMigration={() => setIsMigrationOpen(true)}
            />
          )}
          {activeTab === "security" && <SecuritySection onFeedback={setFeedback} />}
          {activeTab === "backup" && (
            <BackupSection
              onFeedback={setFeedback}
              onOpenRestore={() => setIsRestoreOpen(true)}
            />
          )}
          {activeTab === "privacy" && (
            <PrivacySection
              onFeedback={setFeedback}
              onOpenExport={() => setIsExportOpen(true)}
            />
          )}
          {activeTab === "notifications" && <NotificationsSection onFeedback={setFeedback} />}
        </div>
      </div>

      <DataExportDialog
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["privacy", "exports"] });
          setFeedback({
            type: "success",
            message: t("Workspace data export generated successfully."),
          });
        }}
      />

      <LegacyMigrationDialog open={isMigrationOpen} onOpenChange={setIsMigrationOpen} />
      <RestoreBackupDialog open={isRestoreOpen} onOpenChange={setIsRestoreOpen} />
      <CategoryTagManagerDialog open={isCategoryTagOpen} onOpenChange={setIsCategoryTagOpen} />
    </div>
  );
};
