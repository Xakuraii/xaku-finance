import React, { useState } from "react";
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
import {
  Button,
  DialogShell,
  Field,
  SelectInput,
  StatusBadge,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface LegacyMigrationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const LegacyMigrationDialog: React.FC<LegacyMigrationDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const { t } = useI18n();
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
      setErrorMessage(t("Legacy 0.1.0 migration requires the desktop application runtime."));
      return;
    }

    try {
      const selected = await openFileDialog({
        multiple: false,
        title: t("Select XakuFinance 0.1.0 Legacy Export (.json)"),
        filters: [{ name: t("XakuFinance Legacy Export"), extensions: ["json"] }],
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
        err instanceof Error ? err.message : t("Failed to inspect legacy export JSON file.")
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
          : t("Migration aborted during verification. Your existing local vault remains untouched.")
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
    <DialogShell
      open={open}
      onOpenChange={(val) => {
        onOpenChange(val);
        if (!val) resetState();
      }}
      title={t("Migrate XakuFinance 0.1.0 Data")}
      description={
        <span className="inline-flex items-center gap-2 text-xs">
          <span className={step >= 1 ? "text-[var(--accent-text)] font-semibold" : ""}>
            {t("1. Export File")}
          </span>
          <span>→</span>
          <span className={step >= 2 ? "text-[var(--accent-text)] font-semibold" : ""}>
            {t("2. Preview")}
          </span>
          <span>→</span>
          <span className={step >= 3 ? "text-[var(--accent-text)] font-semibold" : ""}>
            {t("3. Verified Report")}
          </span>
        </span>
      }
      icon={<Database className="w-4 h-4" />}
      size="xl"
    >
      <div className="space-y-4">
        {errorMessage && (
          <div className="p-3 text-xs bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] rounded-[var(--radius-md)] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)] space-y-1.5">
              <div className="font-semibold text-[var(--text)]">
                {t("How to export from XakuFinance 0.1.0")}
              </div>
              <p>
                {t("Run the read-only exporter against your 0.1.0 PostgreSQL backend to create a versioned JSON package (")}
                <span className="font-mono text-[var(--text)]">
                  xakufinance-legacy-export-v1
                </span>
                ):
              </p>
              <pre className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] font-mono text-[11px] text-[var(--text)] overflow-x-auto">
                python manage.py export_legacy_v1 --all-workspaces --output xakufinance_0_1_0.json
              </pre>
            </div>

            <button
              type="button"
              onClick={handleSelectExportFile}
              disabled={isInspecting}
              className="w-full flex flex-col items-center justify-center border-2 border-dashed border-[var(--border)] rounded-[var(--radius-lg)] p-6 text-center hover:border-[var(--accent-border)] cursor-pointer bg-[var(--surface-raised)]/50 transition-colors disabled:opacity-50"
            >
              <FolderOpen className="w-7 h-7 text-[var(--accent-text)] mb-2" />
              <span className="text-xs font-medium text-[var(--text)]">
                {isInspecting
                  ? t("Inspecting export checksums and ledger records...")
                  : t("Select Legacy Export JSON (.json)")}
              </span>
              <span className="text-[11px] text-[var(--text-faint)] mt-1">
                {t("Validated in an isolated encrypted staging database before touching your vault")}
              </span>
            </button>
          </div>
        )}

        {step === 2 && preview && activeWsPreview && (
          <div className="space-y-4">
            {preview.warnings.length > 0 && (
              <div className="p-3 rounded-[var(--radius-md)] border border-[var(--warning-border)] bg-[var(--warning-bg)] text-xs text-[var(--warning)] space-y-1">
                {preview.warnings.map((w, i) => (
                  <div key={i}>{w}</div>
                ))}
              </div>
            )}

            {preview.workspaces.length > 1 && (
              <Field label={t("Workspace to Migrate")}>
                {({ id, describedBy }) => (
                  <SelectInput
                    id={id}
                    aria-describedby={describedBy}
                    value={selectedWorkspaceId}
                    onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                  >
                    {preview.workspaces.map((ws) => (
                      <option key={ws.workspace_id} value={ws.workspace_id}>
                        {t("{name} ({currency}) — {count} txns", {
                          name: ws.name,
                          currency: ws.reporting_currency,
                          count: ws.counts.transactions ?? 0,
                        })}
                      </option>
                    ))}
                  </SelectInput>
                )}
              </Field>
            )}

            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[var(--text)] text-sm">
                    {activeWsPreview.name}
                  </div>
                  <div className="text-[var(--text-muted)]">
                    {t("Reporting: {currency} · {timezone} · Ledger seq #{seq}", {
                      currency: activeWsPreview.reporting_currency,
                      timezone: activeWsPreview.timezone,
                      seq: activeWsPreview.ledger_seq,
                    })}
                  </div>
                </div>
                <StatusBadge tone="accent" className="font-mono">
                  v{preview.source_app_version}
                </StatusBadge>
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
                    className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)]"
                  >
                    <div className="text-[10px] text-[var(--text-faint)]">{t(String(label))}</div>
                    <div className="font-mono font-bold font-tabular text-[var(--text)]">
                      {count}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-[var(--border)] flex flex-wrap gap-3">
                {Object.entries(activeWsPreview.account_balance_totals_by_currency).map(
                  ([curr, minor]) => (
                    <div key={curr} className="font-mono font-tabular text-[var(--text)]">
                      <span className="text-[var(--text-muted)]">
                        {t("{currency} Net Accounts:", { currency: curr })}{" "}
                      </span>
                      <span className="font-bold">{formatMoney(minor, curr)}</span>
                    </div>
                  )
                )}
              </div>
            </div>

            <div className="p-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] text-[11px] text-[var(--text-muted)] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
              <span>
                {t("Safety Guarantee: All records are staged inside an isolated SQLCipher database and checked for foreign keys, double-entry balance, and exact account totals. Any existing local vault is backed up to")}{" "}
                <span className="font-mono text-[var(--text)]">backups/recovery/</span>{" "}
                {t("before swapping.")}
              </span>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isMigrating}
                onClick={() => setStep(1)}
              >
                {t("Choose Another File")}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                loading={isMigrating}
                onClick={handleRunMigration}
                rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              >
                {isMigrating ? t("Migrating & Reconciling...") : t("Verify & Migrate Vault")}
              </Button>
            </div>
          </div>
        )}

        {step === 3 && report && (
          <div className="space-y-4">
            <div className="p-4 rounded-[var(--radius-md)] border border-[var(--positive-border)] bg-[var(--positive-bg)] flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[var(--positive)] shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-bold text-[var(--text)] text-sm">
                  {t("Migration Verified & Complete ({name})", { name: report.workspace_name })}
                </div>
                <div className="text-[var(--text-muted)]">
                  {t("Double-entry ledger balanced ({entries} posted/reversed entries) · Foreign keys verified ({status})", {
                    entries: report.checked_entries,
                    status: report.foreign_keys_ok ? t("OK") : t("Failed"),
                  })}
                </div>
              </div>
            </div>

            {report.account_checks.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  {t("Account Balance Parity Checks")}
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)]">
                  {report.account_checks.map((chk) => (
                    <div
                      key={chk.account_id}
                      className="px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--positive)]" />
                        <span className="font-medium text-[var(--text)]">{chk.account_name}</span>
                        <span className="text-[10px] font-mono text-[var(--text-muted)]">
                          {chk.currency_code}
                        </span>
                      </div>
                      <span className="font-mono font-tabular font-semibold text-[var(--text)]">
                        {formatMoney(chk.actual_minor, chk.currency_code)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {report.recovery_backup_path && (
              <div className="p-2.5 rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border)] text-[11px] text-[var(--text-muted)] break-all">
                {t("Previous vault saved to:")}{" "}
                <span className="font-mono text-[var(--text)]">{report.recovery_backup_path}</span>
              </div>
            )}

            <Button
              type="button"
              variant="primary"
              size="md"
              className="w-full"
              onClick={() => void handleEnterWorkspace()}
            >
              {t("Open Migrated Workspace")}
            </Button>
          </div>
        )}
      </div>
    </DialogShell>
  );
};
