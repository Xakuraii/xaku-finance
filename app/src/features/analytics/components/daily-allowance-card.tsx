import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { fetchDailyAllowance } from "../api/analytics-api";
import { DailyAllowanceResponse } from "../types";
import { formatDualAmount, useCurrency } from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";
import { Card, CardContent, CardHeader, CardTitle, ErrorState, Skeleton, StatusBadge } from "@/components/ui";
import { cn } from "@/lib/utils";

interface DailyAllowanceCardProps {
  initialData?: DailyAllowanceResponse;
  currency?: string;
}

export const DailyAllowanceCard: React.FC<DailyAllowanceCardProps> = ({
  initialData,
  currency,
}) => {
  const { t } = useI18n();
  const { mode, usdToKhrRate, isProviderMounted } = useCurrency();
  const [showBudgets, setShowBudgets] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<DailyAllowanceResponse>({
    queryKey: ["analytics", "daily-allowance", currency],
    queryFn: () => fetchDailyAllowance({ currency }),
    initialData,
  });

  if (isLoading && !data) {
    return (
      <Card padding="lg" className="space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-24 w-full" />
      </Card>
    );
  }

  if (isError || !data) {
    return (
      <ErrorState
        title={t("Failed to load daily allowance")}
        message={t("Unable to calculate daily spending allowance.")}
        onRetry={() => void refetch()}
      />
    );
  }

  const isOverBudget = data.state === "over_budget";
  const isPeriodEnded = data.state === "period_ended";
  const flexibleBudgets = data.budgets || [];
  const excludedBudgets = data.excluded || [];
  const allowanceDual = formatDualAmount(data.allowance, data.currency, mode, usdToKhrRate);
  const flexibleDual = formatDualAmount(data.flexible_remaining, data.currency, mode, usdToKhrRate);

  return (
    <Card padding="lg">
      <CardHeader>
        <div className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-text)]"
          >
            <Calendar className="w-4 h-4" />
          </span>
          <div>
            <CardTitle className="text-base">{t("Daily Allowance")}</CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t("Flexible budget remaining divided by remaining period days")}
            </p>
          </div>
        </div>

        {isOverBudget ? (
          <StatusBadge tone="negative" icon={<AlertTriangle className="w-3.5 h-3.5" />}>
            {t("Over Budget")}
          </StatusBadge>
        ) : isPeriodEnded ? (
          <StatusBadge tone="neutral" icon={<Clock className="w-3.5 h-3.5" />}>
            {t("Period Ended")}
          </StatusBadge>
        ) : (
          <StatusBadge tone="positive" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
            {t("On Track")}
          </StatusBadge>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        <div>
          <div className="flex items-baseline gap-2">
            <span
              className={cn(
                "type-kpi-lg",
                isOverBudget ? "text-[var(--negative)]" : "text-[var(--text)]"
              )}
            >
              {isProviderMounted ? allowanceDual.primary : data.allowance}
            </span>
            <span className="text-sm font-medium text-[var(--text-muted)]">
              {isProviderMounted ? t("/ day") : `${data.currency} ${t("/ day")}`}
            </span>
          </div>
          {isProviderMounted && allowanceDual.secondary && (
            <div className="text-xs font-mono text-[var(--text-muted)] mt-1">
              {allowanceDual.secondary} {t("/ day")}
            </div>
          )}
          <div className="flex items-center gap-1.5 mt-2 text-xs text-[var(--text-muted)]">
            <Clock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            <span>
              {t("{count} days remaining in cycle", { count: data.remaining_days })} ({t("until")}{" "}
              <span className="font-mono">{data.period.end}</span>)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)]">
            <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
              {t("Flexible Remaining")}
            </div>
            <div className="font-tabular text-lg font-bold text-[var(--text)] mt-0.5">
              {isProviderMounted ? (
                flexibleDual.primary
              ) : (
                <>
                  {data.flexible_remaining}{" "}
                  <span className="text-xs font-mono font-normal text-[var(--text-muted)]">
                    {data.currency}
                  </span>
                </>
              )}
            </div>
            {isProviderMounted && flexibleDual.secondary && (
              <div className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5">
                {flexibleDual.secondary}
              </div>
            )}
            <div className="text-[10px] text-[var(--text-faint)] mt-0.5">
              {flexibleBudgets.length === 1
                ? t("1 flexible budget")
                : t("{count} flexible budgets", { count: flexibleBudgets.length })}
            </div>
          </div>

          <div className="p-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)]">
            <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
              {t("Pacing Status")}
            </div>
            <div
              className={cn(
                "text-base font-bold mt-0.5",
                isOverBudget ? "text-[var(--negative)]" : "text-[var(--positive)]"
              )}
            >
              {isOverBudget ? t("Action Needed") : isPeriodEnded ? t("Closed") : t("On Pace")}
            </div>
            <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
              {t("{count} days to next cycle", { count: data.remaining_days })}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowBudgets((prev) => !prev)}
          className="w-full flex items-center justify-between px-4 py-2.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface-hover)] text-xs font-medium text-[var(--text)] transition-colors cursor-pointer"
          aria-expanded={showBudgets}
        >
          <span className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--accent-text)]" />
            {t("Included Flexible Budgets ({count})", { count: flexibleBudgets.length })}
          </span>
          {showBudgets ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showBudgets && (
          <div className="space-y-4 pt-2 border-t border-[var(--border)] text-xs">
            <div>
              <h4 className="font-semibold text-[var(--positive)] uppercase tracking-wider text-[11px] mb-2">
                {t("Flexible Spending Budgets ({count})", { count: flexibleBudgets.length })}
              </h4>
              {flexibleBudgets.length === 0 ? (
                <p className="text-[var(--text-muted)]">{t("No flexible budgets active.")}</p>
              ) : (
                <div className="space-y-1.5">
                  {flexibleBudgets.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between py-2 px-3 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] border border-[var(--border)]"
                    >
                      <span className="font-medium text-[var(--text)]">{b.name}</span>
                      <span className="font-tabular text-[var(--positive)] font-semibold">
                        {b.remaining} {data.currency} {t("left")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {excludedBudgets.length > 0 && (
              <div>
                <h4 className="font-semibold text-[var(--text-muted)] uppercase tracking-wider text-[11px] mb-2">
                  {t("Excluded Fixed Budgets ({count})", { count: excludedBudgets.length })}
                </h4>
                <div className="space-y-1">
                  {excludedBudgets.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between py-1.5 px-3 rounded-[var(--radius-sm)] bg-[var(--surface-raised)]/60 border border-[var(--border)] text-[var(--text-muted)]"
                    >
                      <span>{b.name}</span>
                      <span className="capitalize text-[10px] text-[var(--text-faint)]">
                        {b.reason ? b.reason.replace("_", " ") : t("Fixed")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
