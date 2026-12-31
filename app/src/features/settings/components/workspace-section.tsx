import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Database,
  RefreshCw,
  Save,
  ShieldCheck,
  Tags,
  Activity,
  Palette,
} from "lucide-react";
import {
  getWorkspaceSettings,
  getWorkspaceSummary,
  listExchangeRates,
  updateWorkspaceSettings,
  upsertExchangeRate,
} from "../api/settings-api";
import { reconcileLedger, ReconciliationReport } from "@/features/transactions/api";
import { useCurrency } from "@/lib/currency-context";
import { localDateString } from "@/lib/format";
import { useI18n } from "@/lib/i18n/i18n-context";
import { ThemePreviewPicker } from "./theme-preview-picker";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  SelectInput,
  Skeleton,
  StatusBadge,
  TextInput,
} from "@/components/ui";

interface WorkspaceSectionProps {
  onFeedback: (msg: { type: "success" | "error"; message: string }) => void;
  onOpenCategories: () => void;
  onOpenMigration: () => void;
}

export const WorkspaceSection: React.FC<WorkspaceSectionProps> = ({
  onFeedback,
  onOpenCategories,
  onOpenMigration,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { setUsdToKhrRate, dualPrimary, setDualPrimary } = useCurrency();

  const [wsName, setWsName] = useState("");
  const [reportingCurrency, setReportingCurrency] = useState("USD");
  const [weekStart, setWeekStart] = useState(1);
  const [fxRateInput, setFxRateInput] = useState("4100");
  const [reconcileReport, setReconcileReport] = useState<ReconciliationReport | null>(null);
  const [isReconciling, setIsReconciling] = useState(false);

  const { data: workspace, isLoading } = useQuery({
    queryKey: ["settings", "workspace"],
    queryFn: getWorkspaceSettings,
  });

  const { data: summary } = useQuery({
    queryKey: ["settings", "workspace-summary"],
    queryFn: getWorkspaceSummary,
  });

  const { data: fxRates = [] } = useQuery({
    queryKey: ["settings", "exchange-rates"],
    queryFn: () => listExchangeRates("USD", "KHR"),
  });

  useEffect(() => {
    if (!workspace) return;
    setWsName(workspace.name || "");
    setReportingCurrency(workspace.reporting_currency || "USD");
    setWeekStart(workspace.week_start ?? 1);
  }, [workspace]);

  useEffect(() => {
    if (fxRates.length > 0 && fxRates[0]?.rate) {
      setFxRateInput(fxRates[0].rate);
    }
  }, [fxRates]);

  const saveWorkspaceMutation = useMutation({
    mutationFn: () =>
      updateWorkspaceSettings({
        name: wsName.trim() || "Personal Finance",
        reporting_currency: reportingCurrency,
        week_start: weekStart,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["settings", "workspace"], updated);
      queryClient.invalidateQueries({ queryKey: ["settings", "workspace-summary"] });
      onFeedback({ type: "success", message: t("Workspace configuration updated.") });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Failed to save workspace settings."),
      });
    },
  });

  const saveFxMutation = useMutation({
    mutationFn: () => {
      const numeric = parseFloat(fxRateInput);
      if (!Number.isFinite(numeric) || numeric <= 0) {
        throw new Error(t("Exchange rate must be a positive number."));
      }
      return upsertExchangeRate({
        base_currency: "USD",
        quote_currency: "KHR",
        rate: String(numeric),
        effective_date: localDateString(),
        source: "manual",
      });
    },
    onSuccess: (saved) => {
      const num = parseFloat(saved.rate);
      if (Number.isFinite(num) && num > 0) setUsdToKhrRate(num);
      queryClient.invalidateQueries({ queryKey: ["settings", "exchange-rates"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      onFeedback({
        type: "success",
        message: t("USD/KHR reference rate updated to {rate}.", { rate: saved.rate }),
      });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Failed to save exchange rate."),
      });
    },
  });

  const handleRunReconcile = async () => {
    setIsReconciling(true);
    try {
      const report = await reconcileLedger();
      setReconcileReport(report);
      onFeedback({
        type: report.balanced ? "success" : "error",
        message: report.balanced
          ? t("Ledger verified balanced across {count} journal entries.", {
              count: report.checked_entries,
            })
          : t("Reconciliation detected {count} discrepancy(ies).", {
              count: report.drift_details.length,
            }),
      });
    } catch (err: unknown) {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Ledger reconciliation failed."),
      });
    } finally {
      setIsReconciling(false);
    }
  };

  if (isLoading) {
    return <Skeleton className="h-96" />;
  }

  return (
    <div className="space-y-5">
      {/* Appearance / Theme Picker */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette className="w-4 h-4 text-[var(--accent-text)]" />
            {t("Interface Appearance")}
          </CardTitle>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {t("Synchronized immediately across your desktop workspace, financial charts, and dialogs.")}
          </p>
        </CardHeader>
        <CardContent>
          <ThemePreviewPicker
            onThemeSelected={(selectedMode) => {
              void updateWorkspaceSettings({ theme: selectedMode }).catch(() => {});
            }}
          />
        </CardContent>
      </Card>

      {/* Workspace Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="w-4 h-4 text-[var(--accent-text)]" />
            {t("Workspace Configuration")}
          </CardTitle>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {t("Configure your primary workspace identity, reporting currency, and calendar week boundary.")}
          </p>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveWorkspaceMutation.mutate();
            }}
            className="space-y-4 max-w-xl"
          >
            <Field label={t("Workspace Name")} required>
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="text"
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  required
                />
              )}
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label={t("Primary Reporting Currency")}>
                {({ id, describedBy }) => (
                  <SelectInput
                    id={id}
                    aria-describedby={describedBy}
                    value={reportingCurrency}
                    onChange={(e) => setReportingCurrency(e.target.value)}
                  >
                    <option value="USD">USD ($)</option>
                    <option value="KHR">KHR (៛)</option>
                  </SelectInput>
                )}
              </Field>

              <Field label={t("First Day of Week")}>
                {({ id, describedBy }) => (
                  <SelectInput
                    id={id}
                    aria-describedby={describedBy}
                    value={String(weekStart)}
                    onChange={(e) => setWeekStart(parseInt(e.target.value, 10))}
                  >
                    <option value="1">{t("Monday")}</option>
                    <option value="0">{t("Sunday")}</option>
                    <option value="6">{t("Saturday")}</option>
                  </SelectInput>
                )}
              </Field>
            </div>

            <Field
              label={t("USD+KHR Primary Display Order")}
              hint={t("When viewing combined USD + KHR totals, choose which currency appears on top.")}
            >
              {({ id, describedBy }) => (
                <SelectInput
                  id={id}
                  aria-describedby={describedBy}
                  value={dualPrimary}
                  onChange={(e) => setDualPrimary(e.target.value === "KHR" ? "KHR" : "USD")}
                >
                  <option value="USD">{t("USD primary, KHR below")}</option>
                  <option value="KHR">{t("KHR primary, USD below")}</option>
                </SelectInput>
              )}
            </Field>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={saveWorkspaceMutation.isPending}
                leftIcon={<Save className="w-4 h-4" />}
              >
                {t("Save Workspace")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={onOpenCategories}
                leftIcon={<Tags className="w-4 h-4" />}
              >
                {t("Manage Categories & Tags")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={onOpenMigration}
                leftIcon={<Database className="w-4 h-4" />}
              >
                {t("Migrate 0.1.0 JSON")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* USD / KHR Exchange Rate */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("USD ↔ KHR Exchange Rate")}</CardTitle>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {t("Used strictly for combined USD/KHR display summaries. Underlying ledger amounts stay fixed in their native currency.")}
          </p>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveFxMutation.mutate();
            }}
            className="flex flex-wrap items-end gap-3 max-w-md"
          >
            <div className="flex-1 min-w-[180px]">
              <Field label={t("1 USD equals (KHR)")}>
                {({ id, describedBy }) => (
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="number"
                    step="any"
                    min="1"
                    value={fxRateInput}
                    onChange={(e) => setFxRateInput(e.target.value)}
                    className="font-mono"
                  />
                )}
              </Field>
            </div>
            <Button
              type="submit"
              variant="secondary"
              size="md"
              loading={saveFxMutation.isPending}
              leftIcon={<RefreshCw className="w-4 h-4" />}
            >
              {t("Update Rate")}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Workspace Diagnostics */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="w-4 h-4 text-[var(--accent-text)]" />
                {t("Workspace Diagnostics")}
              </CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {t("Live record counts and local double-entry balance reconciliation check.")}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={isReconciling}
              onClick={() => void handleRunReconcile()}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
            >
              {t("Verify Ledger Balance")}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {[
                ["Ledger Seq", summary.ledger_seq],
                ["Accounts", summary.accounts_count],
                ["Transactions", summary.transactions_count],
                ["Budgets", summary.budgets_count],
                ["Savings", summary.savings_goals_count],
                ["Debts", summary.debts_count],
              ].map(([label, val]) => (
                <div
                  key={String(label)}
                  className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3"
                >
                  <div className="text-[11px] text-[var(--text-muted)]">{t(String(label))}</div>
                  <div className="mt-0.5 text-base font-bold font-tabular text-[var(--text)]">
                    {val}
                  </div>
                </div>
              ))}
            </div>
          )}

          {reconcileReport && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <StatusBadge tone={reconcileReport.balanced ? "positive" : "negative"}>
                  {reconcileReport.balanced ? t("Balanced") : t("Mismatch")}
                </StatusBadge>
                <span className="text-[var(--text-secondary)] font-tabular">
                  {t("{entries} journal entries · {postings} postings verified", {
                    entries: reconcileReport.checked_entries,
                    postings: reconcileReport.checked_postings,
                  })}
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
