import React, { useState } from "react";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { openPath, revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  createExport,
  DataExportItem,
  ExportFormat,
  ExportScope,
} from "../api/privacy-api";
import { Download, AlertCircle, Check, FolderOpen, ExternalLink } from "lucide-react";
import { IpcError, isTauriRuntime } from "@/lib/ipc/client";
import { Button, DialogShell, Field, SelectInput } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";
import { cn } from "@/lib/utils";

interface DataExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const FORMAT_OPTIONS: Array<{
  id: ExportFormat;
  label: string;
  desc: string;
}> = [
  { id: "csv", label: "CSV", desc: "Spreadsheet-safe UTF-8 tabular export" },
  { id: "xlsx", label: "Excel (.xlsx)", desc: "Multi-sheet native workbook" },
  { id: "pdf", label: "PDF Report", desc: "Formatted financial statement" },
  { id: "json", label: "JSON", desc: "Complete structured data + metadata" },
];

export const DataExportDialog: React.FC<DataExportDialogProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { t } = useI18n();
  const [step, setStep] = useState<"options" | "success">("options");
  const [scope, setScope] = useState<ExportScope>("all");
  const [format, setFormat] = useState<ExportFormat>("csv");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [completedJob, setCompletedJob] = useState<DataExportItem | null>(null);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setStep("options");
      setError(null);
      setCompletedJob(null);
      onClose();
    }
  };

  const handleExportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      let destinationPath = `xakufinance-${scope}.${format}`;
      if (isTauriRuntime()) {
        const chosen = await saveFileDialog({
          defaultPath: destinationPath,
          title: t("Export XakuFinance Data ({format})", { format: format.toUpperCase() }),
          filters: [
            {
              name: t("{format} File", { format: format.toUpperCase() }),
              extensions: [format],
            },
          ],
        });
        if (!chosen) {
          setIsLoading(false);
          return;
        }
        destinationPath = chosen;
      }

      const job = await createExport({
        scope,
        format,
        destination_path: destinationPath,
      });
      setCompletedJob(job);
      setStep("success");
      onSuccess();
    } catch (err: unknown) {
      if (err instanceof IpcError || err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("Failed to generate export. Please try again."));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <DialogShell
      open={isOpen}
      onOpenChange={handleOpenChange}
      title={t("Export Workspace Data")}
      description={t("Generate a portable export of your local financial records")}
      icon={<Download className="w-4 h-4" />}
      size="md"
    >
      <div className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 rounded-[var(--radius-md)] bg-[var(--negative-bg)] border border-[var(--negative-border)] p-3 text-xs text-[var(--negative)]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {step === "options" && (
          <form onSubmit={handleExportSubmit} className="space-y-4">
            <Field label={t("Export Scope")}>
              {({ id, describedBy }) => (
                <SelectInput
                  id={id}
                  aria-describedby={describedBy}
                  value={scope}
                  onChange={(e) => setScope(e.target.value as ExportScope)}
                >
                  <option value="all">
                    {t("All Data (Accounts, Transactions, Budgets, Goals, Debts)")}
                  </option>
                  <option value="transactions">{t("Transactions Only")}</option>
                  <option value="accounts">{t("Accounts Only")}</option>
                  <option value="budgets">{t("Budgets Only")}</option>
                  <option value="reports">{t("Financial Summary Report")}</option>
                </SelectInput>
              )}
            </Field>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[var(--text-muted)]">{t("Format")}</div>
              <div className="grid grid-cols-2 gap-2.5">
                {FORMAT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormat(opt.id)}
                    className={cn(
                      "p-3 rounded-[var(--radius-md)] border text-left transition-colors cursor-pointer",
                      format === opt.id
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)] font-medium"
                        : "border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    )}
                  >
                    <div className="font-semibold text-xs text-[var(--text)]">{t(opt.label)}</div>
                    <div className="text-[11px] text-[var(--text-muted)] leading-tight mt-0.5">
                      {t(opt.desc)}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
              <Button type="button" variant="secondary" onClick={onClose}>
                {t("Cancel")}
              </Button>
              <Button type="submit" variant="primary" disabled={isLoading}>
                {isLoading ? t("Generating Export...") : t("Choose Folder & Export")}
              </Button>
            </div>
          </form>
        )}

        {step === "success" && completedJob && (
          <div className="space-y-4">
            <div className="p-3 rounded-[var(--radius-md)] bg-[var(--positive-bg)] border border-[var(--positive-border)] text-[var(--positive)] text-xs flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{t("Your export file has been written locally!")}</span>
            </div>

            <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border)] space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">{t("Scope:")}</span>
                <span className="font-semibold text-[var(--text)] capitalize">
                  {t(completedJob.scope)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">{t("Format:")}</span>
                <span className="font-semibold text-[var(--text)] uppercase">
                  {completedJob.format}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">{t("Size:")}</span>
                <span className="font-mono font-tabular text-[var(--text)]">
                  {(completedJob.file_size_bytes / 1024).toFixed(1)} KB
                </span>
              </div>
              {completedJob.file_path && (
                <div className="pt-1 border-t border-[var(--border)]">
                  <span className="text-[11px] text-[var(--text-muted)] block mb-0.5">
                    {t("Saved To:")}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text)] break-all">
                    {completedJob.file_path}
                  </span>
                </div>
              )}
            </div>

            {completedJob.file_path && isTauriRuntime() && (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void openPath(completedJob.file_path!)}
                  leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                >
                  {t("Open File")}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void revealItemInDir(completedJob.file_path!)}
                  leftIcon={<FolderOpen className="w-3.5 h-3.5 text-[var(--accent-text)]" />}
                >
                  {t("Reveal Folder")}
                </Button>
              </div>
            )}

            <Button
              type="button"
              variant="secondary"
              size="md"
              className="w-full"
              onClick={() => handleOpenChange(false)}
            >
              {t("Done")}
            </Button>
          </div>
        )}
      </div>
    </DialogShell>
  );
};
