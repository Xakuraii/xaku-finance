import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import { UploadCloud, X, CheckCircle2, ArrowRight, FolderOpen } from "lucide-react";
import { Account } from "@/features/accounts/types";
import { ColumnMapping, ImportJob, ImportRecord } from "../types";
import { ColumnMappingStep } from "./column-mapping-step";
import { DuplicateReviewStep } from "./duplicate-review-step";
import { fetchImportRecords, previewImportFile, stageImportFile } from "../api/imports-api";
import { isTauriRuntime } from "@/lib/ipc/client";

interface ImportWizardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
}

export const ImportWizardDialog: React.FC<ImportWizardDialogProps> = ({
  open,
  onOpenChange,
  accounts,
}) => {
  const activeAccounts = accounts.filter((a) => !a.is_archived);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedAccountId, setSelectedAccountId] = useState(
    activeAccounts[0]?.id || ""
  );
  const [filePath, setFilePath] = useState<string>("");
  const [fileName, setFileName] = useState<string>("");
  const [totalRows, setTotalRows] = useState<number>(0);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({
    date: "",
    amount: "",
    title: "",
  });
  const [job, setJob] = useState<ImportJob | null>(null);
  const [records, setRecords] = useState<ImportRecord[]>([]);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: liveRecords = records } = useQuery({
    queryKey: ["import-records", job?.id],
    queryFn: () => fetchImportRecords(job!.id),
    enabled: step === 3 && Boolean(job?.id),
    initialData: records,
  });

  const resetAll = () => {
    setStep(1);
    setFilePath("");
    setFileName("");
    setTotalRows(0);
    setHeaders([]);
    setMapping({ date: "", amount: "", title: "" });
    setJob(null);
    setRecords([]);
    setErrorMessage(null);
    setIsLoadingFile(false);
    setIsUploading(false);
  };

  const handleChooseNativeFile = async () => {
    setErrorMessage(null);
    if (!isTauriRuntime()) {
      setErrorMessage("Native file selection requires the desktop application runtime.");
      return;
    }

    try {
      const selected = await openFileDialog({
        multiple: false,
        title: "Select Bank Statement (CSV or Excel)",
        filters: [
          { name: "Statements (CSV / Excel)", extensions: ["csv", "xlsx", "xls"] },
        ],
      });

      if (!selected || typeof selected !== "string") return;

      setIsLoadingFile(true);
      const preview = await previewImportFile(selected);
      setFilePath(selected);
      setFileName(preview.file_name);
      setTotalRows(preview.total_rows);
      setHeaders(preview.headers);
      setMapping(preview.suggested_mapping);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to inspect selected file.");
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleProceedFromUpload = () => {
    if (!filePath) {
      setErrorMessage("Please select a CSV or Excel statement file.");
      return;
    }
    if (!selectedAccountId) {
      setErrorMessage("Please select a target account.");
      return;
    }
    setStep(2);
  };

  const handleUploadAndScan = async () => {
    if (!filePath || !selectedAccountId || isUploading) return;
    setIsUploading(true);
    setErrorMessage(null);

    try {
      const newJob = await stageImportFile(selectedAccountId, filePath, mapping);
      setJob(newJob);

      const stagedRecords = await fetchImportRecords(newJob.id);
      setRecords(stagedRecords);
      setStep(3);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to parse and stage file.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleCommitSuccess = (completedJob: ImportJob) => {
    setJob(completedJob);
    setStep(4);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(val) => {
        onOpenChange(val);
        if (!val) resetAll();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 animate-fade-in" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl z-50 text-main animate-scale-in">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <div>
              <Dialog.Title className="text-lg font-bold text-main flex items-center gap-2">
                <UploadCloud className="w-5 h-5 text-gold" />
                Import Transactions (CSV / Excel)
              </Dialog.Title>
              <div className="flex items-center gap-2 mt-1 text-xs text-muted">
                <span className={step >= 1 ? "text-gold font-semibold" : ""}>1. File</span>
                <span>→</span>
                <span className={step >= 2 ? "text-gold font-semibold" : ""}>2. Mapping</span>
                <span>→</span>
                <span className={step >= 3 ? "text-gold font-semibold" : ""}>
                  3. Duplicate Review
                </span>
                <span>→</span>
                <span className={step >= 4 ? "text-gold font-semibold" : ""}>4. Done</span>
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

          <div className="mt-4">
            {errorMessage && (
              <div className="mb-4 p-3 text-xs bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] rounded-lg">
                {errorMessage}
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Target Account
                  </label>
                  <select
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 text-sm text-main"
                  >
                    <option value="">Select target account...</option>
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Select Statement File (.csv, .xlsx, .xls)
                  </label>
                  <button
                    type="button"
                    onClick={handleChooseNativeFile}
                    disabled={isLoadingFile}
                    className="w-full flex flex-col items-center justify-center border-2 border-dashed border-[var(--border)] rounded-xl p-6 text-center hover:border-gold/50 cursor-pointer bg-[var(--surface-raised)]/40 transition-colors"
                  >
                    <FolderOpen className="w-7 h-7 text-gold mb-2" />
                    <span className="text-xs font-medium text-main">
                      {isLoadingFile
                        ? "Inspecting spreadsheet columns..."
                        : fileName
                        ? `${fileName} (${totalRows} rows)`
                        : "Browse computer for CSV or Excel file"}
                    </span>
                    <span className="text-[11px] text-faint mt-1">
                      Parsed 100% locally with SHA-256 duplicate detection
                    </span>
                  </button>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs text-muted hover:text-main"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!filePath || !selectedAccountId || isLoadingFile}
                    onClick={handleProceedFromUpload}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-4 py-1.5 text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50"
                  >
                    Configure Columns
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-3">
                {isUploading && (
                  <div className="p-2.5 text-xs rounded-lg border border-gold/30 bg-gold/10 text-gold">
                    Parsing file and scanning for duplicates...
                  </div>
                )}
                <div className={isUploading ? "pointer-events-none opacity-60" : ""}>
                  <ColumnMappingStep
                    headers={headers}
                    mapping={mapping}
                    onChange={setMapping}
                    onNext={handleUploadAndScan}
                    onBack={() => setStep(1)}
                  />
                </div>
              </div>
            )}

            {step === 3 && job && (
              <DuplicateReviewStep
                job={job}
                records={liveRecords}
                onBack={() => setStep(2)}
                onSuccess={handleCommitSuccess}
              />
            )}

            {step === 4 && job && (
              <div className="py-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-[var(--positive-bg)] border border-[var(--positive-border)] text-[var(--positive)] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-main">Import Complete</h4>
                  <p className="text-xs text-muted mt-1">
                    {job.imported_count} transactions posted to the double-entry ledger.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs bg-[var(--surface-raised)] p-3 rounded-lg border border-[var(--border)]">
                  <div>
                    <div className="text-faint">Total Rows</div>
                    <div className="font-mono font-bold text-main">{job.row_count}</div>
                  </div>
                  <div>
                    <div className="text-faint">Imported</div>
                    <div className="font-mono font-bold text-[var(--positive)]">
                      {job.imported_count}
                    </div>
                  </div>
                  <div>
                    <div className="text-faint">Duplicates Skipped</div>
                    <div className="font-mono font-bold text-[var(--warning)]">
                      {job.duplicate_count}
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    className="w-full rounded-lg bg-gold py-2 text-xs font-semibold text-black hover:opacity-90"
                  >
                    Done & Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
