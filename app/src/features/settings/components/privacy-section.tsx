import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Download, Eye, FileSpreadsheet, Trash2 } from "lucide-react";
import {
  getDataMap,
  getExports,
  getStorageDiagnostics,
  resetLocalData,
} from "@/features/privacy/api/privacy-api";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Field,
  Skeleton,
  StatusBadge,
  TextInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface PrivacySectionProps {
  onFeedback: (msg: { type: "success" | "error"; message: string }) => void;
  onOpenExport: () => void;
}

export const PrivacySection: React.FC<PrivacySectionProps> = ({
  onFeedback,
  onOpenExport,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [confirmPhrase, setConfirmPhrase] = useState("");
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const { data: dataMap = [], isLoading: loadingMap } = useQuery({
    queryKey: ["privacy", "data-map"],
    queryFn: getDataMap,
  });

  const { data: exportsList = [], isLoading: loadingExports } = useQuery({
    queryKey: ["privacy", "exports"],
    queryFn: getExports,
  });

  const { data: storage } = useQuery({
    queryKey: ["privacy", "storage-diagnostics"],
    queryFn: getStorageDiagnostics,
  });

  const resetMutation = useMutation({
    mutationFn: () => resetLocalData(confirmPhrase.trim()),
    onSuccess: (res) => {
      queryClient.invalidateQueries();
      setConfirmResetOpen(false);
      setConfirmPhrase("");
      onFeedback({
        type: "success",
        message: t("Local workspace reset completed ({count} tables cleared).", {
          count: res.cleared_tables,
        }),
      });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Failed to reset local data."),
      });
    },
  });

  return (
    <div className="space-y-5">
      {/* Data Export & Portability */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileSpreadsheet className="w-4 h-4 text-[var(--accent-text)]" />
                {t("Data Export & Portability")}
              </CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {t("Export accounts, double-entry transactions, budgets, goals, and reports in CSV, Excel, PDF, or JSON.")}
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={onOpenExport}
              leftIcon={<Download className="w-4 h-4" />}
            >
              {t("Export Data")}
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {loadingExports ? (
            <Skeleton className="h-24" />
          ) : exportsList.length === 0 ? (
            <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">
              {t("No local export files generated yet.")}
            </div>
          ) : (
            <div className="space-y-2">
              {exportsList.slice(0, 6).map((exp) => (
                <div
                  key={exp.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--text)] uppercase">
                      {exp.format} · {exp.scope}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                      {exp.file_path ?? exp.created_at}
                    </div>
                  </div>
                  <StatusBadge
                    tone={exp.status === "completed" ? "positive" : "neutral"}
                    className="capitalize"
                  >
                    {exp.status}
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Data Transparency Map */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Eye className="w-4 h-4 text-[var(--accent-text)]" />
            {t("Data Transparency Map")}
          </CardTitle>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {t("Exactly what XakuFinance stores on this computer, where it lives, and why. Zero cloud telemetry.")}
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {loadingMap ? (
            <Skeleton className="h-32" />
          ) : (
            <div className="space-y-2.5">
              {dataMap.map((item) => (
                <div
                  key={item.category}
                  className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text)]">{t(item.category)}</span>
                    <StatusBadge tone="positive">{t("Local Only")}</StatusBadge>
                  </div>
                  <p className="text-[var(--text-secondary)]">{t(item.description)}</p>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {t("Purpose: {purpose} · Retention: {retention}", {
                      purpose: t(item.purpose),
                      retention: t(item.retention),
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {storage && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-[11px] space-y-1 font-mono text-[var(--text-muted)]">
              <div className="truncate">
                <strong className="text-[var(--text)]">{t("Vault Path:")}</strong> {storage.db_path}
              </div>
              <div>
                {t("DB {dbSize} KB · WAL {walSize} KB · Schema v{version}", {
                  dbSize: (storage.db_size_bytes / 1024).toFixed(1),
                  walSize: (storage.wal_size_bytes / 1024).toFixed(1),
                  version: storage.schema_version,
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Danger Zone: Local Data Reset */}
      <Card className="border-[var(--negative-border)]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-[var(--negative)]">
            <AlertTriangle className="w-4 h-4" />
            {t("Local Data Reset")}
          </CardTitle>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {t("Permanently erases all accounts, transactions, budgets, savings goals, and liabilities from this vault. Create an encrypted backup first.")}
          </p>
        </CardHeader>
        <CardContent className="space-y-3 max-w-md">
          <Field
            label={t("Confirmation Phrase")}
            hint={t("Type RESET to unlock permanent deletion.")}
          >
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="text"
                value={confirmPhrase}
                onChange={(e) => setConfirmPhrase(e.target.value)}
                placeholder={t("Type RESET")}
                className="font-mono"
              />
            )}
          </Field>

          <Button
            type="button"
            variant="danger"
            size="md"
            disabled={confirmPhrase.trim() !== "RESET"}
            onClick={() => setConfirmResetOpen(true)}
            leftIcon={<Trash2 className="w-4 h-4" />}
          >
            {t("Erase Local Financial Data")}
          </Button>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title={t("Confirm irreversible local vault reset?")}
        description={t("All local financial records in this workspace will be cleared immediately. External encrypted backup archives remain unaffected.")}
        confirmLabel={t("Erase All Data")}
        tone="danger"
        loading={resetMutation.isPending}
        onConfirm={() => resetMutation.mutate()}
      />
    </div>
  );
};
