import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Landmark,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Calendar,
  Layers,
} from "lucide-react";
import { fetchNetWorth } from "../api/analytics-api";
import { NetWorthResponse } from "../types";
import { formatDualAmount, useCurrency } from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";
import { Card, CardContent, CardHeader, CardTitle, ErrorState, Skeleton, StatusBadge } from "@/components/ui";
import { StackedComparisonBar, parseNullableNumber } from "@/components/charts";
import { cn } from "@/lib/utils";

interface NetWorthCardProps {
  initialData?: NetWorthResponse;
  asOf?: string;
  currency?: string;
}

export const NetWorthCard: React.FC<NetWorthCardProps> = ({
  initialData,
  asOf,
  currency,
}) => {
  const { t } = useI18n();
  const { mode, usdToKhrRate, isProviderMounted } = useCurrency();
  const [showBreakdown, setShowBreakdown] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<NetWorthResponse>({
    queryKey: ["analytics", "net-worth", asOf, currency],
    queryFn: () => fetchNetWorth({ as_of: asOf, currency }),
    initialData,
  });

  if (isLoading && !data) {
    return (
      <Card padding="lg" className="space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      </Card>
    );
  }

  if (isError || !data) {
    return (
      <ErrorState
        title={t("Failed to load net worth")}
        message={t("Unable to calculate net worth snapshot from the ledger.")}
        onRetry={() => void refetch()}
      />
    );
  }

  const isNegative = data.net_worth.startsWith("-");
  const change = data.change;
  const assetItems = data.breakdown.assets || [];
  const liabilityItems = data.breakdown.liabilities || [];
  const netWorthDual = formatDualAmount(data.net_worth, data.currency, mode, usdToKhrRate);
  const assetsDual = formatDualAmount(data.assets, data.currency, mode, usdToKhrRate);
  const liabilitiesDual = formatDualAmount(data.liabilities, data.currency, mode, usdToKhrRate);

  const assetsVal = Math.abs(parseNullableNumber(data.assets) ?? 0);
  const liabilitiesVal = Math.abs(parseNullableNumber(data.liabilities) ?? 0);

  return (
    <Card padding="lg">
      <CardHeader>
        <div className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-text)]"
          >
            <Landmark className="w-4 h-4" />
          </span>
          <div>
            <CardTitle className="text-base">{t("Net Worth")}</CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t("Double-entry ledger balance as of {date}", { date: data.as_of })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.conversion_unavailable && (
            <StatusBadge tone="warning" icon={<ShieldAlert className="w-3.5 h-3.5" />}>
              {t("FX Rate Missing")}
            </StatusBadge>
          )}
          <StatusBadge tone="neutral" icon={<Calendar className="w-3.5 h-3.5" />}>
            <span className="font-mono">{data.as_of}</span>
          </StatusBadge>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Headline Figure */}
        <div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <span
              className={cn(
                "type-kpi-lg",
                isNegative ? "text-[var(--negative)]" : "text-[var(--text)]"
              )}
            >
              {isProviderMounted ? netWorthDual.primary : data.net_worth}
            </span>
            {!isProviderMounted && (
              <span className="text-sm font-mono font-medium text-[var(--text-muted)]">
                {data.currency}
              </span>
            )}
          </div>
          {isProviderMounted && netWorthDual.secondary && (
            <div className="text-xs font-mono text-[var(--text-muted)] mt-1">
              {netWorthDual.secondary}
            </div>
          )}

          {change && (
            <div className="flex items-center gap-1.5 mt-2 text-xs">
              {change.direction === "up" && (
                <span className="inline-flex items-center gap-1 text-[var(--positive)] font-semibold font-tabular">
                  <TrendingUp className="w-3.5 h-3.5" />+{change.amount} {data.currency}
                </span>
              )}
              {change.direction === "down" && (
                <span className="inline-flex items-center gap-1 text-[var(--negative)] font-semibold font-tabular">
                  <TrendingDown className="w-3.5 h-3.5" />
                  {change.amount} {data.currency}
                </span>
              )}
              {change.direction === "flat" && (
                <span className="inline-flex items-center gap-1 text-[var(--text-muted)] font-medium font-tabular">
                  <Minus className="w-3.5 h-3.5" />
                  0.00 {data.currency}
                </span>
              )}
              <span className="text-[var(--text-faint)]">{t("since {date}", { date: change.since })}</span>
            </div>
          )}
        </div>

        {/* Assets vs Liabilities Summary & Allocation Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-[var(--radius-lg)] border border-[var(--positive-border)] bg-[var(--positive-bg)] p-4">
            <div className="text-[11px] font-semibold text-[var(--positive)] uppercase tracking-wider mb-1">
              {t("Total Assets")}
            </div>
            <div className="font-tabular text-xl font-bold text-[var(--text)]">
              {isProviderMounted ? (
                assetsDual.primary
              ) : (
                <>
                  {data.assets}{" "}
                  <span className="text-xs text-[var(--text-muted)] font-mono font-normal">
                    {data.currency}
                  </span>
                </>
              )}
            </div>
            {isProviderMounted && assetsDual.secondary && (
              <div className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5">
                {assetsDual.secondary}
              </div>
            )}
            <div className="text-[11px] text-[var(--text-muted)] mt-1">
              {assetItems.length === 1
                ? t("1 active asset account")
                : t("{count} active asset accounts", { count: assetItems.length })}
            </div>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[var(--negative-border)] bg-[var(--negative-bg)] p-4">
            <div className="text-[11px] font-semibold text-[var(--negative)] uppercase tracking-wider mb-1">
              {t("Total Liabilities")}
            </div>
            <div className="font-tabular text-xl font-bold text-[var(--text)]">
              {isProviderMounted ? (
                liabilitiesDual.primary
              ) : (
                <>
                  {data.liabilities}{" "}
                  <span className="text-xs text-[var(--text-muted)] font-mono font-normal">
                    {data.currency}
                  </span>
                </>
              )}
            </div>
            {isProviderMounted && liabilitiesDual.secondary && (
              <div className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5">
                {liabilitiesDual.secondary}
              </div>
            )}
            <div className="text-[11px] text-[var(--text-muted)] mt-1">
              {liabilityItems.length === 1
                ? t("1 active obligation")
                : t("{count} active obligations", { count: liabilityItems.length })}
            </div>
          </div>
        </div>

        {(assetsVal > 0 || liabilitiesVal > 0) && (
          <StackedComparisonBar
            ariaLabel={t("Assets vs Liabilities proportion")}
            showLegend={false}
            segments={[
              {
                key: "assets",
                label: t("Assets"),
                value: assetsVal,
                displayValue: `${data.assets} ${data.currency}`,
                color: "var(--positive)",
              },
              {
                key: "liabilities",
                label: t("Liabilities"),
                value: liabilitiesVal,
                displayValue: `${data.liabilities} ${data.currency}`,
                color: "var(--negative)",
              },
            ]}
          />
        )}

        {/* Breakdown Toggle */}
        <button
          type="button"
          onClick={() => setShowBreakdown((prev) => !prev)}
          className="w-full flex items-center justify-between px-4 py-2.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface-hover)] text-xs font-medium text-[var(--text)] transition-colors cursor-pointer"
          aria-expanded={showBreakdown}
        >
          <span className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--accent-text)]" />
            {t("View Asset & Liability Breakdown ({count})", { count: assetItems.length + liabilityItems.length })}
          </span>
          {showBreakdown ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showBreakdown && (
          <div className="space-y-4 pt-2 border-t border-[var(--border)]">
            <div>
              <h3 className="text-[11px] font-semibold text-[var(--positive)] uppercase tracking-wider mb-2">
                {t("Assets")}
              </h3>
              {assetItems.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">{t("No asset accounts recorded.")}</p>
              ) : (
                <div className="space-y-1.5">
                  {assetItems.map((item, idx) => (
                    <div
                      key={`asset-${item.account_id || idx}`}
                      className="flex items-center justify-between py-2 px-3 rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border)] text-xs"
                    >
                      <div>
                        <div className="font-medium text-[var(--text)]">{item.name}</div>
                        {item.currency !== data.currency && (
                          <div className="text-[10px] font-mono text-[var(--text-muted)]">
                            {t("Native:")} {item.native_amount} {item.currency}
                          </div>
                        )}
                      </div>
                      <div className="font-tabular font-semibold text-[var(--positive)]">
                        {item.amount} {data.currency}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-[11px] font-semibold text-[var(--negative)] uppercase tracking-wider mb-2">
                {t("Liabilities")}
              </h3>
              {liabilityItems.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">{t("No liabilities recorded.")}</p>
              ) : (
                <div className="space-y-1.5">
                  {liabilityItems.map((item, idx) => (
                    <div
                      key={`liab-${item.liability_id || item.account_id || idx}`}
                      className="flex items-center justify-between py-2 px-3 rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border)] text-xs"
                    >
                      <div>
                        <div className="font-medium text-[var(--text)]">{item.name}</div>
                        {item.currency !== data.currency && (
                          <div className="text-[10px] font-mono text-[var(--text-muted)]">
                            {t("Native:")} {item.native_amount} {item.currency}
                          </div>
                        )}
                      </div>
                      <div className="font-tabular font-semibold text-[var(--negative)]">
                        {item.outstanding || item.amount} {data.currency}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-faint)] pt-2 border-t border-[var(--border-subtle)]">
              <span>{t("Rate policy:")} {data.rate_policy} · {t("FX effect:")} {data.fx_effect} {data.currency}</span>
              <span className="font-mono">{t("Ledger seq #{seq}", { seq: data.ledger_seq })}</span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
