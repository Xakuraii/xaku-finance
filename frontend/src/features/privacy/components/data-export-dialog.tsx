import React, { useState } from "react";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { openPath, revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  createExport,
  DataExportItem,
  ExportFormat,
  ExportScope,
} from "../api/privacy-api";
import { Download, AlertCircle, X, Check, FolderOpen, ExternalLink } from "lucide-react";
import { IpcError, isTauriRuntime } from "@/lib/ipc/client";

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
  const [step, setStep] = useState<"options" | "success">("options");
  const [scope, setScope] = useState<ExportScope>("all");
  const [format, setFormat] = useState<ExportFormat>("csv");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [completedJob, setCompletedJob] = useState<DataExportItem | null>(null);

  if (!isOpen) return null;

  const handleExportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      let destinationPath = `xakufinance-${scope}.${format}`;
      if (isTauriRuntime()) {
        const chosen = await saveFileDialog({
          defaultPath: destinationPath,
          title: `Export XakuFinance Data (${format.toUpperCase()})`,
          filters: [{ name: `${format.toUpperCase()} File`, extensions: [format] }],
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
        setError("Failed to generate export. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl relative transition-all">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-muted hover:text-main hover:bg-[var(--surface-raised)] transition-colors"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="p-2.5 rounded-xl bg-gold/10 border border-gold/30 text-gold">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-main">Export Workspace Data</h2>
            <p className="text-xs text-muted">
              Generate a portable export of your local financial records
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-xs text-negative">
            <AlertCircle className="w-4 h-4 shrink-0 text-negative" />
            <span>{error}</span>
          </div>
        )}

        {step === "options" && (
          <form onSubmit={handleExportSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Export Scope</label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as ExportScope)}
                className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 text-sm text-main focus:border-[var(--accent)] focus:outline-none transition-colors"
              >
                <option value="all">
                  All Data (Accounts, Transactions, Budgets, Goals, Debts)
                </option>
                <option value="transactions">Transactions Only</option>
                <option value="accounts">Accounts Only</option>
                <option value="budgets">Budgets Only</option>
                <option value="reports">Financial Summary Report</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">Format</label>
              <div className="grid grid-cols-2 gap-2.5">
                {FORMAT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormat(opt.id)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      format === opt.id
                        ? "border-gold bg-gold/5 text-main font-medium"
                        : "border-[var(--border)] bg-[var(--surface-raised)] text-muted hover:text-main"
                    }`}
                  >
                    <div className="font-semibold text-xs text-main">{opt.label}</div>
                    <div className="text-[11px] text-muted leading-tight mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl border border-[var(--border)] text-xs font-medium text-main hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="px-4 py-2 rounded-xl bg-gold text-xs font-semibold text-black hover:opacity-90 transition-opacity flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isLoading ? "Generating Export..." : "Choose Folder & Export"}
              </button>
            </div>
          </form>
        )}

        {step === "success" && completedJob && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>Your export file has been written locally!</span>
            </div>

            <div className="p-3 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Scope:</span>
                <span className="font-semibold text-main capitalize">{completedJob.scope}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Format:</span>
                <span className="font-semibold text-main uppercase">{completedJob.format}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Size:</span>
                <span className="font-mono text-main">
                  {(completedJob.file_size_bytes / 1024).toFixed(1)} KB
                </span>
              </div>
              {completedJob.file_path && (
                <div className="pt-1 border-t border-[var(--border)]">
                  <span className="text-[11px] text-muted block mb-0.5">Saved To:</span>
                  <span className="font-mono text-[11px] text-main break-all">
                    {completedJob.file_path}
                  </span>
                </div>
              )}
            </div>

            {completedJob.file_path && isTauriRuntime() && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void openPath(completedJob.file_path!)}
                  className="py-2 rounded-xl bg-gold text-black font-semibold text-xs flex items-center justify-center gap-1.5 hover:opacity-90 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open File
                </button>
                <button
                  type="button"
                  onClick={() => void revealItemInDir(completedJob.file_path!)}
                  className="py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] text-main font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-[var(--surface)] cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-gold" />
                  Reveal Folder
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setStep("options");
                setCompletedJob(null);
                onClose();
              }}
              className="w-full py-2 rounded-xl border border-[var(--border)] text-xs font-medium text-main hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
