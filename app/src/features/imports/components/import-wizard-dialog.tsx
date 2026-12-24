import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import {
  UploadCloud,
  CheckCircle2,
  ArrowRight,
  FolderOpen,
  AlertCircle,
} from "lucide-react";
import { Account } from "@/features/accounts/types";
import { ColumnMapping, ImportJob } from "../types";
import { ColumnMappingStep } from "./column-mapping-step";
import { DuplicateReviewStep } from "./duplicate-review-step";
import {
  fetchImportRecords,
  previewImportFile,
  stageImportFile,
} from "../api/imports-api";
import { isTauriRuntime } from "@/lib/ipc/client";
import {
  Button,
  DialogShell,
  Field,
  SelectInput,
  TextInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface ImportWizardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
}

type WizardStep = 1 | 2 | 3 | 4;

const STEP_LABELS: Array<{ step: WizardStep; label: string }> = [
  { step: 1, label: "File & Account" },
  { step: 2, label: "Map Columns" },
  { step: 3, label: "Review Duplicates" },
  { step: 4, label: "Complete" },
];

export const ImportWizardDialog: React.FC<ImportWizardDialogProps> = ({
  open,
  onOpenChange,
  accounts,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const activeAccounts = accounts.filter((a) => !a.is_archived);

  const [step, setStep] = useState<WizardStep>(1);
  const [accountId, setAccountId] = useState(activeAccounts[0]?.id || "");
  const [filePath, setFilePath] = useState("");
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [sampleRows, setSampleRows] = useState<Record<string, string>[]>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>({
    date: "",
    amount: "",
    title: "",
    category: "",
  });
  const [stagedJob, setStagedJob] = useState<ImportJob | null>(null);
  const [completedJob, setCompletedJob] = useState<ImportJob | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: records = [] } = useQuery({
    queryKey: ["import-records", stagedJob?.id],
    queryFn: () => fetchImportRecords(stagedJob!.id),
    enabled: Boolean(stagedJob?.id) && step === 3,
  });

  const resetWizard = () => {
    setStep(1);
    setAccountId(activeAccounts[0]?.id || "");
    setFilePath("");
    setFileName("");
    setHeaders([]);
    setSampleRows([]);
    setTotalRows(0);
    setMapping({ date: "", amount: "", title: "", category: "" });
    setStagedJob(null);
    setCompletedJob(null);
    setErrorMessage(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetWizard();
    }
    onOpenChange(nextOpen);
  };

  const handlePickFile = async () => {
    setErrorMessage(null);
    if (!isTauriRuntime()) {
      setErrorMessage(
        t("Native file picker requires the desktop runtime. Enter a statement path below to preview.")
      );
      return;
    }
    try {
      const selected = await openFileDialog({
        multiple: false,
        title: t("Select Bank Statement (CSV or TSV)"),
        filters: [{ name: t("Statements"), extensions: ["csv", "tsv", "txt"] }],
      });
      if (typeof selected === "string" && selected) {
        setFilePath(selected);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : t("Failed to open file picker."));
    }
  };

  const handlePreviewFile = async () => {
    if (!accountId) {
      setErrorMessage(t("Please select a target account."));
      return;
    }
    if (!filePath.trim()) {
      setErrorMessage(t("Please select a CSV/TSV file path."));
      return;
    }
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const preview = await previewImportFile(filePath.trim());
      setFileName(preview.file_name);
      setHeaders(preview.headers);
      setSampleRows(preview.sample_rows || []);
      setTotalRows(preview.total_rows);
      setMapping(preview.suggested_mapping || { date: "", amount: "", title: "" });
      setStep(2);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : t("Failed to parse statement file."));
    } finally {
      setIsBusy(false);
    }
  };

  const handleStageImport = async () => {
    if (!accountId || !filePath.trim()) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const job = await stageImportFile(accountId, filePath.trim(), mapping);
      setStagedJob(job);
      queryClient.invalidateQueries({ queryKey: ["import-records", job.id] });
      setStep(3);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : t("Failed to stage statement rows."));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <DialogShell
      open={open}
      onOpenChange={handleOpenChange}
      title={t("Import Bank Statement")}
      description={t("Preview columns, verify suspected duplicates, and commit clean entries into the ledger.")}
      icon={<UploadCloud className="w-4 h-4" />}
      size="xl"
    >
      <div className="space-y-5">
        <nav aria-label={t("Import progress")} className="grid grid-cols-4 gap-2">
          {STEP_LABELS.map((item) => {
            const isActive = step === item.step;
            const isDone = step > item.step;
            return (
              <div
                key={item.step}
                className={`flex items-center gap-2 rounded-[var(--radius-md)] border px-2.5 py-2 text-xs transition-colors ${
                  isActive
                    ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text)] font-semibold"
                    : isDone
                    ? "border-[var(--positive-border)] bg-[var(--positive-bg)] text-[var(--positive)] font-medium"
                    : "border-[var(--border-subtle)] bg-[var(--surface-raised)] text-[var(--text-muted)]"
                }`}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[10px] font-tabular">
                  {isDone ? "✓" : item.step}
                </span>
                <span className="truncate">{t(item.label)}</span>
              </div>
            );
          })}
        </nav>

        {errorMessage && (
          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <Field label={t("Target Account")} required>
              {({ id, describedBy }) => (
                <SelectInput
                  id={id}
                  aria-describedby={describedBy}
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency})
                    </option>
                  ))}
                </SelectInput>
              )}
            </Field>

            <Field
              label={t("Statement File (CSV / TSV)")}
              hint={t("No data leaves your device. All parsing and duplicate checks run locally in Rust.")}
              required
            >
              {({ id, describedBy }) => (
                <div className="flex items-center gap-2">
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="text"
                    value={filePath}
                    onChange={(e) => setFilePath(e.target.value)}
                    placeholder="C:\Users\...\statement.csv"
                    className="font-mono flex-1"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={handlePickFile}
                    leftIcon={<FolderOpen className="w-4 h-4" />}
                  >
                    {t("Browse")}
                  </Button>
                </div>
              )}
            </Field>

            <div className="flex justify-end gap-2.5 pt-4 border-t border-[var(--border-subtle)]">
              <Button type="button" variant="secondary" onClick={() => handleOpenChange(false)}>
                {t("Cancel")}
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={isBusy || !accountId || !filePath.trim()}
                onClick={handlePreviewFile}
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                {isBusy ? t("Reading File...") : t("Preview Columns")}
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                {t("File:")} <strong className="text-[var(--text)] font-mono">{fileName}</strong>
              </span>
              <span className="font-tabular">{t("{count} rows detected", { count: totalRows })}</span>
            </div>

            <ColumnMappingStep
              headers={headers}
              mapping={mapping}
              onChange={setMapping}
              onNext={handleStageImport}
              onBack={() => setStep(1)}
            />

            {sampleRows.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {t("Sample Preview (first {count} rows)", { count: Math.min(3, sampleRows.length) })}
                </div>
                <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)]">
                  <table className="w-full text-left text-[11px] font-mono">
                    <thead className="bg-[var(--surface-raised)] text-[var(--text-muted)]">
                      <tr>
                        {headers.slice(0, 6).map((h) => (
                          <th key={h} className="px-2.5 py-1.5 font-medium">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {sampleRows.slice(0, 3).map((row, idx) => (
                        <tr key={idx}>
                          {headers.slice(0, 6).map((h) => (
                            <td
                              key={h}
                              className="px-2.5 py-1.5 text-[var(--text-secondary)] truncate max-w-[160px]"
                            >
                              {row[h] ?? "—"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 3 && stagedJob && (
          <DuplicateReviewStep
            job={stagedJob}
            records={records}
            onSuccess={(doneJob) => {
              setCompletedJob(doneJob);
              setStep(4);
            }}
            onBack={() => setStep(2)}
          />
        )}

        {step === 4 && completedJob && (
          <div className="py-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--positive-border)] bg-[var(--positive-bg)] text-[var(--positive)]">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-lg font-bold text-[var(--text)]">{t("Import Complete")}</h4>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {t("{count} transaction(s) from", { count: completedJob.imported_count })}{" "}
                <span className="font-mono text-[var(--text)]">{completedJob.file_name}</span>{" "}
                {t("have been posted into your ledger.")}
              </p>
            </div>
            <div className="flex justify-center pt-2">
              <Button variant="primary" size="md" onClick={() => handleOpenChange(false)}>
                {t("Done")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </DialogShell>
  );
};
