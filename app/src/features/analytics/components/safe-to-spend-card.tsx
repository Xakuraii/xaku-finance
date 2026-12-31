import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sparkles, Info, ChevronDown, ChevronUp, Clock } from "lucide-react";
import { fetchSafeToSpend } from "../api/analytics-api";
import { SafeToSpendResponse } from "../types";
import { formatDualAmount, useCurrency } from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";
import { Card, CardContent, CardHeader, CardTitle, ErrorState, SegmentedControl, Skeleton, StatusBadge } from "@/components/ui";
import { WaterfallChart, parseNullableNumber } from "@/components/charts";
import { cn } from "@/lib/utils";

interface SafeToSpendCardProps {
  initialData?: SafeToSpendResponse;
  currency?: string;
}

type HorizonKey = "period_end" | "14" | "7";

const HORIZON_OPTIONS: Array<{ value: HorizonKey; label: string }> = [
  { value: "period_end", label: "End of Month" },
  { value: "14", label: "14 Days" },
  { value: "7", label: "7 Days" },
];

export const SafeToSpendCard: React.FC<SafeToSpendCardProps> = ({
  initialData,
  currency,
}) => {
  const { t } = useI18n();
  const { mode, usdToKhrRate, isProviderMounted } = useCurrency();
  const [horizonKey, setHorizonKey] = useState<HorizonKey>("period_end");
  const [showDetails, setShowDetails] = useState(false);

  const horizonDays = horizonKey === "period_end" ? undefined : Number(horizonKey);

  const { data, isLoading, isError, refetch } = useQuery<SafeToSpendResponse>({
    queryKey: ["analytics", "safe-to-spend", horizonDays, currency],
    queryFn: () =>
      fetchSafeToSpend({
        horizon: horizonDays ? undefined : "period_end",
        horizon_days: horizonDays,
        currency,
      }),
    initialData,
  });

  if (isLoading && !data) {
    return (
      <Card padding="lg" className="space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-44 w-full" />
      </Card>
    );
  }

  if (isError || !data) {
    return (
      <ErrorState
        title={t("Failed to load Safe-to-Spend")}
        message={t("Unable to calculate spendable cash for the selected horizon.")}
        onRetry={() => void refetch()}
      />
    );
  }

  const comp = data.components;
  const accounts = data.accounts || [];
  const excluded = data.excluded_accounts || [];
  const safeDual = formatDualAmount(data.display, data.currency, mode, usdToKhrRate);

  const spendableNum = parseNullableNumber(comp.spendable_balance) ?? 0;
  const pendingNum = -(Math.abs(parseNullableNumber(comp.pending_outflows) ?? 0));
  const billsNum = -(Math.abs(parseNullableNumber(comp.reserved_bills) ?? 0));
  const savingsNum = -(Math.abs(parseNullableNumber(comp.planned_savings) ?? 0));
  const safeNum = parseNullableNumber(data.raw) ?? parseNullableNumber(data.display) ?? 0;

  return (
    <Card padding="lg">
      <CardHeader>
        <div className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-text)]"
          >
            <Sparkles className="w-4 h-4" />
          </span>
          <div>
            <CardTitle className="text-base">{t("Safe-to-Spend")}</CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t("Liquid cash available after upcoming bills, savings earmarks, and pending outflows")}
            </p>
          </div>
        </div>

        <SegmentedControl
          ariaLabel={t("Safe-to-Spend horizon")}
          options={HORIZON_OPTIONS.map((opt) => ({ ...opt, label: t(opt.label) }))}
          value={horizonKey}
          onChange={setHorizonKey}
          size="xs"
        />
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Headline */}
        <div>
          <div className="flex flex-wrap items-baseline gap-3">
            <span
              className={cn(
                "type-kpi-lg",
                data.is_negative ? "text-[var(--warning)]" : "text-[var(--text)]"
              )}
            >
              {isProviderMounted ? safeDual.primary : data.display}
            </span>
            {!isProviderMounted && (
              <span className="text-sm font-mono font-semibold text-[var(--text-muted)]">
                {data.currency}
              </span>
            )}
            {data.is_negative && (
              <StatusBadge tone="negative">
                {t("Raw: {amount} {currency} (Overcommitted)", { amount: data.raw, currency: data.currency })}
              </StatusBadge>
            )}
          </div>
          {isProviderMounted && safeDual.secondary && (
            <div className="text-xs font-mono text-[var(--text-muted)] mt-1">
              {safeDual.secondary}
            </div>
          )}
          <div className="flex items-center gap-1.5 mt-2 text-xs text-[var(--text-muted)]">
            <Clock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            <span>
              {t("Horizon:")} {data.horizon.label} (
              <span className="font-mono">
                {data.horizon.start} {t("to")} {data.horizon.end}
              </span>
              )
            </span>
          </div>
        </div>

        {/* Equation Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-[var(--radius-md)] border border-[var(--positive-border)] bg-[var(--positive-bg)] p-3">
            <div className="text-[10px] font-semibold text-[var(--positive)] uppercase tracking-wider">
              {t("Spendable Cash")}
            </div>
            <div className="font-tabular text-base font-bold text-[var(--text)] mt-1">
              {comp.spendable_balance}
            </div>
            <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
              {accounts.length === 1
                ? t("1 account")
                : t("{count} accounts", { count: accounts.length })}
            </div>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] p-3">
            <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
              {t("Pending Outflows")}
            </div>
            <div className="font-tabular text-base font-bold text-[var(--text)] mt-1">
              {comp.pending_outflows}
            </div>
            <div className="text-[10px] text-[var(--text-faint)] mt-0.5">{t("Not yet posted")}</div>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3">
            <div className="text-[10px] font-semibold text-[var(--warning)] uppercase tracking-wider">
              {t("Reserved Bills")}
            </div>
            <div className="font-tabular text-base font-bold text-[var(--text)] mt-1">
              {comp.reserved_bills}
            </div>
            <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{t("Due in horizon")}</div>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--info-border)] bg-[var(--info-bg)] p-3">
            <div className="text-[10px] font-semibold text-[var(--info)] uppercase tracking-wider">
              {t("Planned Savings")}
            </div>
            <div className="font-tabular text-base font-bold text-[var(--text)] mt-1">
              {comp.planned_savings}
            </div>
            <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{t("Earmarks & goals")}</div>
          </div>
        </div>

        {/* Waterfall Visualization */}
        <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-4">
          <div className="text-xs font-medium text-[var(--text-muted)] mb-2">
            {t("Calculation Waterfall ({currency})", { currency: data.currency })}
          </div>
          <WaterfallChart
            currency={data.currency}
            currencyMode={mode}
            usdToKhrRate={usdToKhrRate}
            height={196}
            ariaLabel={t("Safe-to-Spend waterfall chart")}
            steps={[
              {
                key: "cash",
                label: t("Cash"),
                value: spendableNum,
                kind: "start",
                color: "var(--positive)",
              },
              {
                key: "pending",
                label: t("Pending"),
                value: pendingNum,
                kind: "delta",
                color: "var(--chart-8)",
              },
              {
                key: "bills",
                label: t("Bills"),
                value: billsNum,
                kind: "delta",
                color: "var(--warning)",
              },
              {
                key: "savings",
                label: t("Savings"),
                value: savingsNum,
                kind: "delta",
                color: "var(--info)",
              },
              {
                key: "safe",
                label: t("Available"),
                value: safeNum,
                kind: "total",
                color: safeNum < 0 ? "var(--negative)" : "var(--accent)",
              },
            ]}
          />
        </div>

        {/* Details Drawer Toggle */}
        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          className="w-full flex items-center justify-between px-4 py-2.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface-hover)] text-xs font-medium text-[var(--text)] transition-colors cursor-pointer"
          aria-expanded={showDetails}
        >
          <span className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[var(--accent-text)]" />
            {t("How this is calculated & Account inclusion")}
          </span>
          {showDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showDetails && (
          <div className="space-y-4 pt-3 border-t border-[var(--border)] text-xs">
            {data.notes && data.notes.length > 0 && (
              <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-muted)] space-y-1">
                {data.notes.map((n, i) => (
                  <div key={i}>• {n}</div>
                ))}
              </div>
            )}

            <div>
              <h4 className="font-semibold text-[var(--positive)] uppercase tracking-wider text-[11px] mb-2">
                {t("Included Accounts ({count})", { count: accounts.length })}
              </h4>
              <div className="space-y-1">
                {accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between py-1.5 px-3 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] border border-[var(--border)]"
                  >
                    <span className="font-medium text-[var(--text)]">{acc.name}</span>
                    <span className="font-tabular font-semibold text-[var(--positive)]">
                      {acc.balance} {data.currency}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {excluded.length > 0 && (
              <div>
                <h4 className="font-semibold text-[var(--text-muted)] uppercase tracking-wider text-[11px] mb-2">
                  {t("Excluded Accounts ({count})", { count: excluded.length })}
                </h4>
                <div className="space-y-1">
                  {excluded.map((acc) => (
                    <div
                      key={acc.id}
                      className="flex items-center justify-between py-1.5 px-3 rounded-[var(--radius-sm)] bg-[var(--surface-raised)]/60 border border-[var(--border)] text-[var(--text-muted)]"
                    >
                      <span>{acc.name}</span>
                      <span className="capitalize text-[10px] text-[var(--text-faint)]">
                        {acc.reason.replace("_", " ")}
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
