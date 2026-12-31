import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  ArchiveRestore,
  Clock,
  FolderOpen,
  HardDriveDownload,
  Lock,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  BackupRecord,
  createBackup,
  deleteBackup,
  getBackupSettings,
  listBackups,
  updateBackupSettings,
} from "@/features/backup/api/backup-api";
import { isTauriRuntime } from "@/lib/ipc/client";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CheckboxField,
  ConfirmDialog,
  Field,
  IconButton,
  SelectInput,
  Skeleton,
  StatusBadge,
  TextInput,
} from "@/components/ui";
import { localDateString } from "@/lib/format";
import { useI18n } from "@/lib/i18n/i18n-context";

interface BackupSectionProps {
  onFeedback: (msg: { type: "success" | "error"; message: string }) => void;
  onOpenRestore: () => void;
}

export const BackupSection: React.FC<BackupSectionProps> = ({
  onFeedback,
  onOpenRestore,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [backupOnExit, setBackupOnExit] = useState(true);
  const [retentionCount, setRetentionCount] = useState(10);
  const [deleteTarget, setDeleteTarget] = useState<BackupRecord | null>(null);

  const { data: backups = [], isLoading: loadingBackups } = useQuery({
    queryKey: ["settings", "backups"],
    queryFn: listBackups,
  });

  const { data: settings } = useQuery({
    queryKey: ["settings", "backup-settings"],
    queryFn: getBackupSettings,
  });

  useEffect(() => {
    if (!settings) return;
    setAutoEnabled(settings.auto_enabled);
    setFrequency(settings.frequency);
    setBackupOnExit(settings.backup_on_exit);
    setRetentionCount(settings.retention_count);
  }, [settings]);

  const createMutation = useMutation({
    mutationFn: async () => {
      if (passphrase && passphrase !== confirmPassphrase) {
        throw new Error(t("Portable backup passphrase confirmation does not match."));
      }
      let destinationPath: string | null = null;
      if (isTauriRuntime()) {
        const chosen = await saveFileDialog({
          defaultPath: `xakufinance_backup_${localDateString()}.zip`,
          title: t("Save Encrypted Backup Archive"),
          filters: [{ name: t("Zip Backup Archive"), extensions: ["zip"] }],
        });
        if (!chosen) return null;
        destinationPath = chosen;
      }
      return createBackup({
        destinationPath,
        passphrase: passphrase.trim() || null,
        backupType: "manual",
      });
    },
    onSuccess: (created) => {
      if (!created) return;
      queryClient.invalidateQueries({ queryKey: ["settings", "backups"] });
      setPassphrase("");
      setConfirmPassphrase("");
      const sizeKb = (created.file_size_bytes / 1024).toFixed(1);
      onFeedback({
        type: "success",
        message: created.is_portable
          ? t("Verified portable backup saved ({size} KB).", { size: sizeKb })
          : t("Verified local backup saved ({size} KB).", { size: sizeKb }),
      });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Failed to create backup archive."),
      });
    },
  });

  const policyMutation = useMutation({
    mutationFn: () =>
      updateBackupSettings({
        auto_enabled: autoEnabled,
        frequency,
        backup_on_exit: backupOnExit,
        retention_count: retentionCount,
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(["settings", "backup-settings"], saved);
      onFeedback({ type: "success", message: t("Automatic backup policy saved.") });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Failed to save backup schedule."),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteBackup(id, true),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings", "backups"] });
      setDeleteTarget(null);
      onFeedback({ type: "success", message: t("Backup record and archive removed.") });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Failed to delete backup."),
      });
    },
  });

  return (
    <div className="space-y-5">
      {/* Manual & Portable Backup Creation + Restore Trigger */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <HardDriveDownload className="w-4 h-4 text-[var(--accent-text)]" />
                {t("Backup & Disaster Recovery")}
              </CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {t("Generate SHA-256 verified encrypted backups, or restore cleanly from an existing archive.")}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onOpenRestore}
              leftIcon={<ArchiveRestore className="w-4 h-4" />}
            >
              {t("Restore from Backup")}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
              <Lock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              {t("Portable Passphrase Protection (Optional)")}
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              {t("Leave blank for fast same-device recovery using your OS keystore, or set a passphrase to restore safely on a different computer.")}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t("Backup Passphrase (Optional)")}>
                {({ id, describedBy }) => (
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder={t("Passphrase for cross-device portable zip")}
                  />
                )}
              </Field>
              <Field label={t("Confirm Passphrase")}>
                {({ id, describedBy }) => (
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="password"
                    value={confirmPassphrase}
                    onChange={(e) => setConfirmPassphrase(e.target.value)}
                    placeholder={t("Repeat passphrase")}
                  />
                )}
              </Field>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[var(--positive)]" />
              {t("Every backup runs integrity + double-entry balance checks before sealing.")}
            </div>
            <Button
              type="button"
              variant="primary"
              size="md"
              loading={createMutation.isPending}
              onClick={() => createMutation.mutate()}
              leftIcon={<HardDriveDownload className="w-4 h-4" />}
            >
              {createMutation.isPending ? t("Creating Backup...") : t("Create Encrypted Backup")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Auto Backup Policy */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="w-4 h-4 text-[var(--accent-text)]" />
            {t("Automatic Snapshot Schedule")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              policyMutation.mutate();
            }}
            className="space-y-4 max-w-xl"
          >
            <div className="space-y-2.5">
              <CheckboxField
                checked={autoEnabled}
                onChange={(e) => setAutoEnabled(e.target.checked)}
                label={t("Enable scheduled local snapshots")}
              />
              <CheckboxField
                checked={backupOnExit}
                onChange={(e) => setBackupOnExit(e.target.checked)}
                label={t("Create safety snapshot automatically on exit")}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label={t("Snapshot Frequency")}>
                {({ id, describedBy }) => (
                  <SelectInput
                    id={id}
                    aria-describedby={describedBy}
                    value={frequency}
                    onChange={(e) =>
                      setFrequency(e.target.value as "daily" | "weekly" | "monthly")
                    }
                  >
                    <option value="daily">{t("Daily")}</option>
                    <option value="weekly">{t("Weekly")}</option>
                    <option value="monthly">{t("Monthly")}</option>
                  </SelectInput>
                )}
              </Field>
              <Field label={t("Archives Retained")}>
                {({ id, describedBy }) => (
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="number"
                    min={1}
                    max={50}
                    value={retentionCount}
                    onChange={(e) => setRetentionCount(parseInt(e.target.value, 10) || 5)}
                    className="font-mono"
                  />
                )}
              </Field>
            </div>

            <Button
              type="submit"
              variant="secondary"
              size="md"
              loading={policyMutation.isPending}
            >
              {t("Save Backup Schedule")}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Backup History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t("Local Backup History ({count})", { count: backups.length })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loadingBackups ? (
            <Skeleton className="h-32" />
          ) : backups.length === 0 ? (
            <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--text-muted)]">
              {t("No backup snapshots recorded yet. Create your first backup above.")}
            </div>
          ) : (
            <div className="space-y-2">
              {backups.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="font-mono font-semibold text-[var(--text)] truncate"
                        title={b.file_path}
                      >
                        {b.file_path.split(/[\\/]/).pop() || b.file_path}
                      </span>
                      <StatusBadge tone={b.is_portable ? "accent" : "neutral"}>
                        {b.is_portable ? t("Portable") : b.backup_type}
                      </StatusBadge>
                      <StatusBadge
                        tone={b.verification_status === "verified" ? "positive" : "warning"}
                      >
                        {b.verification_status}
                      </StatusBadge>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] font-tabular">
                      {(b.file_size_bytes / 1024).toFixed(1)} KB · SHA-256:{" "}
                      <span className="font-mono">{b.sha256.slice(0, 12)}…</span> ·{" "}
                      {b.created_at.slice(0, 10)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {isTauriRuntime() && (
                      <IconButton
                        variant="ghost"
                        size="sm"
                        aria-label={t("Reveal backup folder")}
                        title={t("Reveal folder")}
                        onClick={() => void revealItemInDir(b.file_path)}
                        className="text-[var(--text-muted)] hover:text-[var(--text)]"
                      >
                        <FolderOpen className="w-4 h-4" />
                      </IconButton>
                    )}
                    <IconButton
                      variant="ghost"
                      size="sm"
                      aria-label={t("Delete backup {id}", { id: b.id })}
                      onClick={() => setDeleteTarget(b)}
                      className="text-[var(--text-muted)] hover:text-[var(--negative)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </IconButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t("Delete encrypted backup file?")}
        description={t("This permanently removes the local archive file from disk.")}
        consequence={deleteTarget?.file_path}
        confirmLabel={t("Delete Backup")}
        tone="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
};
