import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import {
  AlertTriangle,
  ArchiveRestore,
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { isTauriRuntime } from "@/lib/ipc/client";
import { useWorkspace } from "@/lib/workspace-context";
import {
  BackupVerificationReport,
  restoreBackup,
  RestoreReport,
  verifyBackup,
} from "../api/backup-api";
import { Button, DialogShell, Field, TextInput } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface RestoreBackupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialFilePath?: string | null;
}

export const RestoreBackupDialog: React.FC<RestoreBackupDialogProps> = ({
  open,
  onOpenChange,
  initialFilePath = null,
}) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { refreshAppInfo } = useWorkspace();

  const [step, setStep] = useState<1 | 2>(1);
  const [filePath, setFilePath] = useState<string>(initialFilePath || "");
  const [passphrase, setPassphrase] = useState<string>("");
  const [verification, setVerification] = useState<BackupVerificationReport | null>(null);
  const [restoreReport, setRestoreReport] = useState<RestoreReport | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resetState = () => {
    setStep(1);
    setFilePath(initialFilePath || "");
    setPassphrase("");
    setVerification(null);
    setRestoreReport(null);
    setIsVerifying(false);
    setIsRestoring(false);
    setErrorMessage(null);
  };

  const handleBrowseZip = async () => {
    setErrorMessage(null);
    if (!isTauriRuntime()) {
      setErrorMessage(
        t("Backup verification and restore requires the desktop application runtime.")
      );
      return;
    }

    try {
      const selected = await openFileDialog({
        multiple: false,
        title: t("Select Encrypted XakuFinance Backup (.zip)"),
        filters: [{ name: t("XakuFinance Backup Archive"), extensions: ["zip"] }],
      });
      if (!selected || typeof selected !== "string") return;
      setFilePath(selected);
      setVerification(null);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : t("Failed to select backup archive."));
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!filePath) {
      setErrorMessage(t("Please select a .zip backup archive first."));
      return;
    }
    setErrorMessage(null);
    setIsVerifying(true);
    try {
      const report = await verifyBackup(filePath, passphrase || null);
      setVerification(report);
    } catch (err: unknown) {
      setVerification(null);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : t("Backup verification failed. Check the archive and passphrase.")
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const handleRestore = async () => {
    if (!filePath || !verification?.valid || isRestoring) return;
    setErrorMessage(null);
    setIsRestoring(true);
    try {
      const report = await restoreBackup(filePath, passphrase || null);
      setRestoreReport(report);
      setStep(2);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : t("Restore aborted safely. Your existing vault remains intact.")
      );
    } finally {
      setIsRestoring(false);
    }
  };

  const handleFinish = async () => {
    await refreshAppInfo();
    await queryClient.invalidateQueries();
    onOpenChange(false);
    navigate("/app/dashboard", { replace: true });
  };

  return (
    <DialogShell
      open={open}
      onOpenChange={(val) => {
        onOpenChange(val);
        if (!val) resetState();
      }}
      title={t("Restore from Encrypted Backup")}
      description={t("Verifies SHA-256 checksum, decryption key, and double-entry ledger before swapping")}
      icon={<ArchiveRestore className="w-4 h-4" />}
      size="lg"
    >
      <div className="space-y-4">
        {errorMessage && (
          <div className="p-3 text-xs bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] rounded-[var(--radius-md)] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                {t("Backup Archive (.zip)")}
              </div>
              <button
                type="button"
                onClick={handleBrowseZip}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--accent-border)] text-xs text-[var(--text)] cursor-pointer transition-colors"
              >
                <span className="truncate font-mono">
                  {filePath || t("Browse for xakufinance_backup_*.zip")}
                </span>
                <FolderOpen className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
              </button>
            </div>

            <Field
              label={t("Backup Passphrase (required for portable backups)")}
              htmlFor="restore-passphrase"
            >
              {({ id, describedBy }) => (
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="password"
                    value={passphrase}
                    onChange={(e) => {
                      setPassphrase(e.target.value);
                      setVerification(null);
                    }}
                    placeholder={t("Leave empty only for same-device automatic backups")}
                    className="pl-8"
                  />
                </div>
              )}
            </Field>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="submit"
                variant="secondary"
                size="md"
                disabled={!filePath || isVerifying}
                loading={isVerifying}
              >
                {isVerifying ? t("Verifying Archive...") : t("1. Verify Backup")}
              </Button>
            </div>

            {verification && (
              <div className="rounded-[var(--radius-md)] border border-[var(--positive-border)] bg-[var(--positive-bg)] p-4 space-y-3 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                  <CheckCircle2 className="w-4 h-4 text-[var(--positive)]" />
                  <span>
                    {verification.manifest.is_portable
                      ? t("Verified Portable {type} Backup (v{version})", {
                          type: verification.manifest.backup_type,
                          version: verification.manifest.app_version,
                        })
                      : t("Verified Local {type} Backup (v{version})", {
                          type: verification.manifest.backup_type,
                          version: verification.manifest.app_version,
                        })}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)]">
                    <div className="text-[10px] text-[var(--text-faint)]">{t("Accounts")}</div>
                    <div className="font-mono font-bold font-tabular text-[var(--text)]">
                      {verification.manifest.record_counts.accounts ?? 0}
                    </div>
                  </div>
                  <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)]">
                    <div className="text-[10px] text-[var(--text-faint)]">{t("Transactions")}</div>
                    <div className="font-mono font-bold font-tabular text-[var(--text)]">
                      {verification.manifest.record_counts.transactions ?? 0}
                    </div>
                  </div>
                  <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)]">
                    <div className="text-[10px] text-[var(--text-faint)]">{t("Entries Checked")}</div>
                    <div className="font-mono font-bold font-tabular text-[var(--text)]">
                      {verification.checked_entries}
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--positive)] shrink-0" />
                  <span>
                    {t("A pre-restore safety backup will be created automatically before replacing your local database.")}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  className="w-full"
                  loading={isRestoring}
                  onClick={() => void handleRestore()}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  {isRestoring ? t("Restoring Vault...") : t("2. Restore Verified Vault")}
                </Button>
              </div>
            )}
          </form>
        )}

        {step === 2 && restoreReport && (
          <div className="space-y-4">
            <div className="p-4 rounded-[var(--radius-md)] border border-[var(--positive-border)] bg-[var(--positive-bg)] flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[var(--positive)] shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-bold text-[var(--text)] text-sm">
                  {t("Vault Restored Successfully")}
                </div>
                <div className="text-[var(--text-muted)]">
                  {t("Schema v{version} · {entries} ledger entries verified balanced.", {
                    version: restoreReport.schema_version,
                    entries: restoreReport.checked_entries,
                  })}
                </div>
              </div>
            </div>

            {restoreReport.pre_restore_backup_path && (
              <div className="p-2.5 rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border)] text-[11px] text-[var(--text-muted)] break-all">
                {t("Pre-restore safety backup:")}{" "}
                <span className="font-mono text-[var(--text)]">
                  {restoreReport.pre_restore_backup_path}
                </span>
              </div>
            )}

            <Button
              type="button"
              variant="primary"
              size="md"
              className="w-full"
              onClick={() => void handleFinish()}
            >
              {t("Open Restored Workspace")}
            </Button>
          </div>
        )}
      </div>
    </DialogShell>
  );
};
