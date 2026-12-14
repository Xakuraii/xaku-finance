import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import {
  ArchiveRestore,
  Clock,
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

interface BackupSectionProps {
  onFeedback: (msg: { type: "success" | "error"; message: string }) => void;
  onOpenRestore: () => void;
}

export const BackupSection: React.FC<BackupSectionProps> = ({
  onFeedback,
  onOpenRestore,
}) => {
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
        throw new Error("Portable backup passphrase confirmation does not match.");
      }
      let destinationPath: string | null = null;
      if (isTauriRuntime()) {
        const chosen = await saveFileDialog({
          defaultPath: `xakufinance_backup_${new Date().toISOString().slice(0, 10)}.zip`,
          title: "Save Encrypted Backup Archive",
          filters: [{ name: "Zip Backup Archive", extensions: ["zip"] }],
        });
        if (!chosen) return null;
        destinationPath = chosen;
      }
      return createBackup({
        destinationPath,
        passphrase: passphrase.trim() || null,
        backupType: passphrase.trim() ? "portable" : "manual",
      });
    },
    onSuccess: (created) => {
      if (!created) return;
      queryClient.invalidateQueries({ queryKey: ["settings", "backups"] });
      setPassphrase("");
      setConfirmPassphrase("");
      onFeedback({
        type: "success",
        message: `Verified ${created.is_portable ? "portable" : "local"} backup saved (${(
          created.file_size_bytes / 1024
        ).toFixed(1)} KB).`,
      });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to create backup archive.",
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
      onFeedback({ type: "success", message: "Automatic backup policy saved." });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to save backup schedule.",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteBackup(id, true),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings", "backups"] });
      setDeleteTarget(null);
      onFeedback({ type: "success", message: "Backup record and archive removed." });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to delete backup.",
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
                Backup &amp; Disaster Recovery
              </CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Generate SHA-256 verified encrypted backups, or restore cleanly from an existing archive.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onOpenRestore}
              leftIcon={<ArchiveRestore className="w-4 h-4" />}
            >
              Restore from Backup
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
              <Lock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              Portable Passphrase Protection (Optional)
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Leave blank for fast same-device recovery using your OS keystore, or set a passphrase to restore safely on a different computer.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Backup Passphrase (Optional)">
                {({ id, describedBy }) => (
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Passphrase for cross-device portable zip"
                  />
                )}
              </Field>
              <Field label="Confirm Passphrase">
                {({ id, describedBy }) => (
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="password"
                    value={confirmPassphrase}
                    onChange={(e) => setConfirmPassphrase(e.target.value)}
                    placeholder="Repeat passphrase"
                  />
                )}
              </Field>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[var(--positive)]" />
              Every backup runs integrity + double-entry balance checks before sealing.
            </div>
            <Button
              type="button"
              variant="primary"
              size="md"
              loading={createMutation.isPending}
              onClick={() => createMutation.mutate()}
              leftIcon={<HardDriveDownload className="w-4 h-4" />}
            >
              {createMutation.isPending ? "Creating Backup..." : "Create Encrypted Backup"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Auto Backup Policy */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="w-4 h-4 text-[var(--accent-text)]" />
            Automatic Snapshot Schedule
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
                label="Enable scheduled local snapshots"
              />
              <CheckboxField
                checked={backupOnExit}
                onChange={(e) => setBackupOnExit(e.target.checked)}
                label="Create safety snapshot automatically on exit"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Snapshot Frequency">
                {({ id, describedBy }) => (
                  <SelectInput
                    id={id}
                    aria-describedby={describedBy}
                    value={frequency}
                    onChange={(e) =>
                      setFrequency(e.target.value as "daily" | "weekly" | "monthly")
                    }
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </SelectInput>
                )}
              </Field>
              <Field label="Archives Retained">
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
              Save Backup Schedule
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Backup History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Local Backup History ({backups.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loadingBackups ? (
            <Skeleton className="h-32" />
          ) : backups.length === 0 ? (
            <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--text-muted)]">
              No backup snapshots recorded yet. Create your first backup above.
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
                      <span className="font-mono font-semibold text-[var(--text)] truncate">
                        {b.file_path}
                      </span>
                      <StatusBadge tone={b.is_portable ? "accent" : "neutral"}>
                        {b.is_portable ? "Portable" : b.backup_type}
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
                  <IconButton
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete backup ${b.id}`}
                    onClick={() => setDeleteTarget(b)}
                    className="text-[var(--text-muted)] hover:text-[var(--negative)]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </IconButton>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete encrypted backup file?"
        description="This permanently removes the local archive file from disk."
        consequence={deleteTarget?.file_path}
        confirmLabel="Delete Backup"
        tone="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
};
