import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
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
  X,
} from "lucide-react";
import { isTauriRuntime } from "@/lib/ipc/client";
import { useWorkspace } from "@/lib/workspace-context";
import {
  BackupVerificationReport,
  restoreBackup,
  RestoreReport,
  verifyBackup,
} from "../api/backup-api";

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
      setErrorMessage("Backup verification and restore requires the desktop application runtime.");
      return;
    }

    try {
      const selected = await openFileDialog({
        multiple: false,
        title: "Select Encrypted XakuFinance Backup (.zip)",
        filters: [{ name: "XakuFinance Backup Archive", extensions: ["zip"] }],
      });
      if (!selected || typeof selected !== "string") return;
      setFilePath(selected);
      setVerification(null);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to select backup archive.");
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!filePath) {
      setErrorMessage("Please select a .zip backup archive first.");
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
          : "Backup verification failed. Check the archive and passphrase."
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
          : "Restore aborted safely. Your existing vault remains intact."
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
    <Dialog.Root
      open={open}
      onOpenChange={(val) => {
        onOpenChange(val);
        if (!val) resetState();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 animate-fade-in" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl z-50 text-main max-h-[88vh] overflow-y-auto">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <div>
              <Dialog.Title className="text-lg font-bold text-main flex items-center gap-2">
                <ArchiveRestore className="w-5 h-5 text-gold" />
                Restore from Encrypted Backup
              </Dialog.Title>
              <p className="text-xs text-muted mt-0.5">
                Verifies SHA-256 checksum, decryption key, and double-entry ledger before swapping
              </p>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="text-muted hover:text-main p-1 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </Dialog.Close>
          </div>

          <div className="mt-4 space-y-4">
            {errorMessage && (
              <div className="p-3 text-xs bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] rounded-lg flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {step === 1 && (
              <form onSubmit={handleVerify} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Backup Archive (.zip)
                  </label>
                  <button
                    type="button"
                    onClick={handleBrowseZip}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] hover:border-gold/50 text-xs text-main cursor-pointer"
                  >
                    <span className="truncate font-mono">
                      {filePath || "Browse for xakufinance_backup_*.zip"}
                    </span>
                    <FolderOpen className="w-4 h-4 text-gold shrink-0" />
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="restore-passphrase"
                    className="block text-xs font-medium text-muted mb-1"
                  >
                    Backup Passphrase (required for portable backups)
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="restore-passphrase"
                      type="password"
                      value={passphrase}
                      onChange={(e) => {
                        setPassphrase(e.target.value);
                        setVerification(null);
                      }}
                      placeholder="Leave empty only for same-device automatic backups"
                      className="w-full pl-8 pr-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-sm text-main focus:outline-hidden focus:border-[var(--accent)]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="submit"
                    disabled={!filePath || isVerifying}
                    className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface)] text-xs font-semibold text-main cursor-pointer disabled:opacity-50"
                  >
                    {isVerifying ? "Verifying Archive..." : "1. Verify Backup"}
                  </button>
                </div>

                {verification && (
                  <div className="rounded-xl border border-[var(--positive-border)] bg-[var(--positive-bg)] p-4 space-y-3 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-main">
                      <CheckCircle2 className="w-4 h-4 text-[var(--positive)]" />
                      <span>
                        Verified {verification.manifest.is_portable ? "Portable" : "Local"}{" "}
                        {verification.manifest.backup_type} Backup (v
                        {verification.manifest.app_version})
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--border)]">
                        <div className="text-[10px] text-faint">Accounts</div>
                        <div className="font-mono font-bold text-main">
                          {verification.manifest.record_counts.accounts ?? 0}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--border)]">
                        <div className="text-[10px] text-faint">Transactions</div>
                        <div className="font-mono font-bold text-main">
                          {verification.manifest.record_counts.transactions ?? 0}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--border)]">
                        <div className="text-[10px] text-faint">Entries Checked</div>
                        <div className="font-mono font-bold text-main">
                          {verification.checked_entries}
                        </div>
                      </div>
                    </div>
                    <div className="text-[11px] text-muted flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[var(--positive)] shrink-0" />
                      <span>
                        A pre-restore safety backup will be created automatically before replacing
                        your local database.
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isRestoring}
                      onClick={() => void handleRestore()}
                      className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-gold py-2 text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <span>{isRestoring ? "Restoring Vault..." : "2. Restore Verified Vault"}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </form>
            )}

            {step === 2 && restoreReport && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-[var(--positive-border)] bg-[var(--positive-bg)] flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[var(--positive)] shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <div className="font-bold text-main text-sm">Vault Restored Successfully</div>
                    <div className="text-muted">
                      Schema v{restoreReport.schema_version} · {restoreReport.checked_entries} ledger
                      entries verified balanced.
                    </div>
                  </div>
                </div>

                {restoreReport.pre_restore_backup_path && (
                  <div className="p-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[11px] text-muted break-all">
                    Pre-restore safety backup:{" "}
                    <span className="font-mono text-main">
                      {restoreReport.pre_restore_backup_path}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleFinish()}
                  className="w-full rounded-xl bg-gold py-2.5 text-xs font-semibold text-black hover:opacity-90 cursor-pointer"
                >
                  Open Restored Workspace
                </button>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
