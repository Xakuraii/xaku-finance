import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { getEmergencyFundStatus } from "../api/emergency-fund-api";
import { getAccounts } from "@/features/accounts/api";
import { fetchSavingsGoals } from "@/features/savings/api/savings-api";
import { EmergencyFundCard } from "../components/emergency-fund-card";
import { EmergencyProjectionCard } from "../components/emergency-projection-card";
import { EmergencyConfigDialog } from "../components/emergency-config-dialog";
import { Button, ErrorState, PageHeader, Skeleton } from "@/components/ui";
import { formatDualAmount, useCurrency } from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";

export const EmergencyFundPage: React.FC = () => {
  const { t } = useI18n();
  const { mode, usdToKhrRate } = useCurrency();
  const [configOpen, setConfigOpen] = useState(false);

  const {
    data: status,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["emergency-fund-status"],
    queryFn: getEmergencyFundStatus,
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => getAccounts(false),
  });

  const { data: goals = [] } = useQuery({
    queryKey: ["savings-goals"],
    queryFn: () => fetchSavingsGoals(false),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Emergency Fund")}
        subtitle={t(
          "Measure runway coverage in months against your designated cash reserve and essential living expenses."
        )}
        actions={
          status ? (
            <Button
              variant="secondary"
              size="md"
              onClick={() => setConfigOpen(true)}
              leftIcon={<SlidersHorizontal className="w-4 h-4" />}
            >
              {t("Configure Target")}
            </Button>
          ) : undefined
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7">
            <Skeleton className="h-80" />
          </div>
          <div className="lg:col-span-5">
            <Skeleton className="h-80" />
          </div>
        </div>
      ) : error || !status ? (
        <ErrorState
          title={t("Unable to load emergency fund")}
          message={
            error instanceof Error ? error.message : t("Failed to load emergency fund status.")
          }
          onRetry={() => refetch()}
        />
      ) : (
        <div className="space-y-5">
          {/* Clear 3-Step Safety Net Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
            <div className="rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                {t("Step 1 · Monthly Essentials")}
              </div>
              <div className="mt-1.5 font-tabular text-xl font-bold text-[var(--text)]">
                {formatDualAmount(status.monthly_essential_expense, status.currency, mode, usdToKhrRate).primary}
              </div>
              {formatDualAmount(status.monthly_essential_expense, status.currency, mode, usdToKhrRate).secondary && (
                <div className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                  {formatDualAmount(status.monthly_essential_expense, status.currency, mode, usdToKhrRate).secondary}
                </div>
              )}
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                {t("Estimated cost to cover basic living for 1 month.")}
              </p>
            </div>
            <div className="rounded-[var(--radius-xl)] border border-[var(--accent-border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                {t("Step 2 · Target Safety Net")}
              </div>
              <div className="mt-1.5 font-tabular text-xl font-bold text-[var(--accent-text)]">
                {formatDualAmount(status.target_amount, status.currency, mode, usdToKhrRate).primary}
              </div>
              {formatDualAmount(status.target_amount, status.currency, mode, usdToKhrRate).secondary && (
                <div className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                  {formatDualAmount(status.target_amount, status.currency, mode, usdToKhrRate).secondary}
                </div>
              )}
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                {t("{months} months of backup cash in case of emergency.", {
                  months: status.target_months,
                })}
              </p>
            </div>
            <div className="rounded-[var(--radius-xl)] border border-[var(--positive-border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--positive)]">
                {t("Step 3 · Current Coverage")}
              </div>
              <div className="mt-1.5 font-tabular text-xl font-bold text-[var(--positive)]">
                {t("{percent}% funded", { percent: status.progress_percent.toFixed(0) })}
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                {t("Keep this money safe and separate from daily spending.")}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7">
              <EmergencyFundCard status={status} onConfigure={() => setConfigOpen(true)} />
            </div>
            <div className="lg:col-span-5">
              <EmergencyProjectionCard status={status} />
            </div>
          </div>
        </div>
      )}

      {status && (
        <EmergencyConfigDialog
          open={configOpen}
          onOpenChange={setConfigOpen}
          status={status}
          accounts={accounts}
          goals={goals}
        />
      )}
    </div>
  );
};
