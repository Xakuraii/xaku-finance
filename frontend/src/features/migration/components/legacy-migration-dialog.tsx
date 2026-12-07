import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  FolderOpen,
  ShieldCheck,
  X,
} from "lucide-react";
import { isTauriRuntime } from "@/lib/ipc/client";
import { useWorkspace } from "@/lib/workspace-context";
import { formatMoney } from "@/lib/money";
import {
  executeLegacyMigration,
  LegacyMigrationPreview,
  LegacyMigrationReport,
  previewLegacyMigration,
} from "../api/migration-api";

interface LegacyMigrationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const LegacyMigrationDialog: React.FC<LegacyMigrationDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { refreshAppInfo } = useWorkspace();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [filePath, setFilePath] = useState<string>("");
  const [preview, setPreview] = useState<LegacyMigrationPreview | null>(null);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>("");
  const [report, setReport] = useState<LegacyMigrationReport | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [isMigrating, setIsMigrating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resetState = () => {
    setStep(1);
    setFilePath("");
    setPreview(null);
    setSelectedWorkspaceId("");
    setReport(null);
    setIsInspecting(false);
    setIsMigrating(false);
    setErrorMessage(null);
  };

  const handleSelectExportFile = async () => {
    setErrorMessage(null);
    if (!isTauriRuntime()) {
      setErrorMessage("Legacy 0.1.0 migration requires the desktop application runtime.");
      return;
    }

    try {
      const selected = await openFileDialog({
        multiple: false,
        title: "Select XakuFinance 0.1.0 Legacy Export (.json)",
        filters: [{ name: "XakuFinance Legacy Export", extensions: ["json"] }],
      });
      if (!selected || typeof selected !== "string") return;

      setIsInspecting(true);
      const loaded = await previewLegacyMigration(selected);
      setFilePath(selected);
      setPreview(loaded);
      setSelectedWorkspaceId(loaded.workspaces[0]?.workspace_id || "");
      setStep(2);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to inspect legacy export JSON file."
      );
    } finally {
      setIsInspecting(false);
    }
  };

  const handleRunMigration = async () => {
    if (!filePath || isMigrating) return;
    setErrorMessage(null);
    setIsMigrating(true);
    try {
      const res = await executeLegacyMigration(filePath, selectedWorkspaceId || undefined);
      setReport(res);
      setStep(3);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Migration aborted during verification. Your existing local vault remains untouched."
      );
    } finally {
      setIsMigrating(false);
    }
  };

  const handleEnterWorkspace = async () => {
    await refreshAppInfo();
    await queryClient.invalidateQueries();
    onOpenChange(false);
    navigate("/app/dashboard", { replace: true });
  };

  const activeWsPreview =
    preview?.workspaces.find((w) => w.workspace_id === selectedWorkspaceId) ||
    preview?.workspaces[0];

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
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl z-50 text-main max-h-[88vh] overflow-y-auto">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <div>
              <Dialog.Title className="text-lg font-bold text-main flex items-center gap-2">
                <Database className="w-5 h-5 text-gold" />
                Migrate XakuFinance 0.1.0 Data
              </Dialog.Title>
              <div className="flex items-center gap-2 mt-1 text-xs text-muted">
                <span className={step >= 1 ? "text-gold font-semibold" : ""}>1. Export File</span>
                <span>→</span>
                <span className={step >= 2 ? "text-gold font-semibold" : ""}>2. Preview</span>
                <span>→</span>
                <span className={step >= 3 ? "text-gold font-semibold" : ""}>
                  3. Verified Report
                </span>
              </div>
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
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]/50 text-xs text-muted space-y-1.5">
                  <div className="font-semibold text-main">How to export from XakuFinance 0.1.0</div>
                  <p>
                    Run the read-only exporter against your 0.1.0 PostgreSQL backend to create a
                    versioned JSON package (<span className="font-mono text-main">xakufinance-legacy-export-v1</span>):
                  </p>
                  <pre className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] font-mono text-[11px] text-main overflow-x-auto">
                    python manage.py export_legacy_v1 --all-workspaces --output xakufinance_0_1_0.json
                  </pre>
                </div>

                <button
                  type="button"
                  onClick={handleSelectExportFile}
                  disabled={isInspecting}
                  className="w-full flex flex-col items-center justify-center border-2 border-dashed border-[var(--border)] rounded-xl p-6 text-center hover:border-gold/50 cursor-pointer bg-[var(--surface-raised)]/40 transition-colors disabled:opacity-50"
                >
                  <FolderOpen className="w-7 h-7 text-gold mb-2" />
                  <span className="text-xs font-medium text-main">
                    {isInspecting
                      ? "Inspecting export checksums and ledger records..."
                      : "Select Legacy Export JSON (.json)"}
                  </span>
                  <span className="text-[11px] text-faint mt-1">
                    Validated in an isolated encrypted staging database before touching your vault
                  </span>
                </button>
              </div>
            )}

            {step === 2 && preview && activeWsPreview && (
              <div className="space-y-4">
                {preview.warnings.length > 0 && (
                  <div className="p-3 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-bg)] text-xs text-[var(--warning)] space-y-1">
                    {preview.warnings.map((w, i) => (
                      <div key={i}>{w}</div>
                    ))}
                  </div>
                )}

                {preview.workspaces.length > 1 && (
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">
                      Workspace to Migrate
                    </label>
                    <select
                      value={selectedWorkspaceId}
                      onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                      className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 text-sm text-main"
                    >
                      {preview.workspaces.map((ws) => (
                        <option key={ws.workspace_id} value={ws.workspace_id}>
                          {ws.name} ({ws.reporting_currency}) — {ws.counts.transactions ?? 0} txns
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]/40 p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-main text-sm">{activeWsPreview.name}</div>
                      <div className="text-muted">
                        Reporting: {activeWsPreview.reporting_currency} · {activeWsPreview.timezone} · Ledger seq #{activeWsPreview.ledger_seq}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-gold/15 text-gold font-mono text-[11px]">
                      v{preview.source_app_version}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2 border-t border-[var(--border)]">
                    {[
                      ["Accounts", activeWsPreview.counts.accounts ?? 0],
                      ["Transactions", activeWsPreview.counts.transactions ?? 0],
                      ["Journal Entries", activeWsPreview.counts.journal_entries ?? 0],
                      ["Budgets", activeWsPreview.counts.budgets ?? 0],
                      ["Savings", activeWsPreview.counts.savings_goals ?? 0],
                      ["Debts", activeWsPreview.counts.liabilities ?? 0],
                    ].map(([label, count]) => (
                      <div
                        key={String(label)}
                        className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--border)]"
                      >
                        <div className="text-[10px] text-faint">{label}</div>
                        <div className="font-mono font-bold text-main">{count}</div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-[var(--border)] flex flex-wrap gap-3">
                    {Object.entries(activeWsPreview.account_balance_totals_by_currency).map(
                      ([curr, minor]) => (
                        <div key={curr} className="font-mono text-main">
                          <span className="text-muted">{curr} Net Accounts: </span>
                          <span className="font-bold">{formatMoney(minor, curr)}</span>
                        </div>
                      )
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]/30 text-[11px] text-muted flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
                  <span>
                    Safety Guarantee: All records are staged inside an isolated SQLCipher database
                    and checked for foreign keys, double-entry balance, and exact account totals.
                    Any existing local vault is backed up to <span className="font-mono text-main">backups/recovery/</span> before swapping.
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    disabled={isMigrating}
                    onClick={() => setStep(1)}
                    className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs text-muted hover:text-main"
                  >
                    Choose Another File
                  </button>
                  <button
                    type="button"
                    disabled={isMigrating}
                    onClick={handleRunMigration}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-4 py-2 text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <span>{isMigrating ? "Migrating & Reconciling..." : "Verify & Migrate Vault"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && report && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-[var(--positive-border)] bg-[var(--positive-bg)] flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[var(--positive)] shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <div className="font-bold text-main text-sm">
                      Migration Verified &amp; Complete ({report.workspace_name})
                    </div>
                    <div className="text-muted">
                      Double-entry ledger balanced ({report.checked_entries} posted/reversed entries) · Foreign keys verified ({report.foreign_keys_ok ? "OK" : "Failed"})
                    </div>
                  </div>
                </div>

                {report.account_checks.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-muted uppercase tracking-wider">
                      Account Balance Parity Checks
                    </div>
                    <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]/30">
                      {report.account_checks.map((chk) => (
                        <div
                          key={chk.account_id}
                          className="px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--positive)]" />
                            <span className="font-medium text-main">{chk.account_name}</span>
                            <span className="text-[10px] font-mono text-muted">
                              {chk.currency_code}
                            </span>
                          </div>
                          <span className="font-mono font-semibold text-main">
                            {formatMoney(chk.actual_minor, chk.currency_code)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {report.recovery_backup_path && (
                  <div className="p-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[11px] text-muted break-all">
                    Previous vault saved to:{" "}
                    <span className="font-mono text-main">{report.recovery_backup_path}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleEnterWorkspace()}
                  className="w-full rounded-xl bg-gold py-2.5 text-xs font-semibold text-black hover:opacity-90 cursor-pointer"
                >
                  Open Migrated Workspace
                </button>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
