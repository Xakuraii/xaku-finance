import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LineChart, TrendingUp, TrendingDown } from "lucide-react";
import { fetchNetWorthHistory } from "../api/analytics-api";
import { NetWorthHistoryResponse } from "../types";
import { formatDualAmount, useCurrency } from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";
import { SegmentedControl } from "@/components/ui";
import {
  ChartCard,
  ChartLegendItem,
  FinancialLineAreaChart,
  LineSeriesConfig,
  parseNullableNumber,
} from "@/components/charts";
import { cn } from "@/lib/utils";

interface NetWorthChartProps {
  initialData?: NetWorthHistoryResponse;
  currency?: string;
}

type Granularity = "month" | "week" | "day";

const GRANULARITY_OPTIONS: Array<{ value: Granularity; label: string }> = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
  { value: "day", label: "Day" },
];

export const NetWorthChart: React.FC<NetWorthChartProps> = ({
  initialData,
  currency,
}) => {
  const { t } = useI18n();
  const { mode, usdToKhrRate, isProviderMounted } = useCurrency();
  const [granularity, setGranularity] = useState<Granularity>("month");
  const [showAssets, setShowAssets] = useState(true);
  const [showLiabilities, setShowLiabilities] = useState(true);
  const [inspectedIdx, setInspectedIdx] = useState<number | null>(null);

  const { data, isLoading, isError, refetch } = useQuery<NetWorthHistoryResponse>({
    queryKey: ["analytics", "net-worth-history", granularity, currency],
    queryFn: () => fetchNetWorthHistory({ granularity, currency }),
    initialData,
  });

  const series = useMemo(() => data?.series ?? [], [data?.series]);
  const tableData = useMemo(() => data?.table ?? [], [data?.table]);
  const displayCurrency = data?.currency || currency || "USD";

  const stats = useMemo(() => {
    const netNums = series
      .map((s) => parseNullableNumber(s.net_worth))
      .filter((v): v is number => v !== null);
    if (netNums.length === 0) {
      return { delta: 0, deltaPct: 0, high: 0, low: 0 };
    }
    const first = netNums[0];
    const latest = netNums[netNums.length - 1];
    const delta = latest - first;
    const deltaPct = first !== 0 ? (delta / Math.abs(first)) * 100 : 0;
    return {
      delta,
      deltaPct,
      high: Math.max(...netNums),
      low: Math.min(...netNums),
    };
  }, [series]);

  const labels = useMemo(() => series.map((s) => s.date), [series]);

  const lineSeries: LineSeriesConfig[] = useMemo(() => {
    const out: LineSeriesConfig[] = [
      {
        key: "net_worth",
        label: t("Net Worth"),
        color: "var(--chart-1)",
        areaFill: true,
        values: series.map((s) => parseNullableNumber(s.net_worth)),
      },
    ];
    if (showAssets) {
      out.push({
        key: "assets",
        label: t("Assets"),
        color: "var(--positive)",
        dashed: true,
        values: series.map((s) => parseNullableNumber(s.assets)),
      });
    }
    if (showLiabilities) {
      out.push({
        key: "liabilities",
        label: t("Liabilities"),
        color: "var(--negative)",
        dashed: true,
        values: series.map((s) => parseNullableNumber(s.liabilities)),
      });
    }
    return out;
  }, [series, showAssets, showLiabilities, t]);

  const legend: ChartLegendItem[] = [
    { key: "net_worth", label: t("Net Worth"), color: "var(--chart-1)" },
    {
      key: "assets",
      label: t("Assets"),
      color: "var(--positive)",
      dashed: true,
      active: showAssets,
      onToggle: () => setShowAssets((v) => !v),
    },
    {
      key: "liabilities",
      label: t("Liabilities"),
      color: "var(--negative)",
      dashed: true,
      active: showLiabilities,
      onToggle: () => setShowLiabilities((v) => !v),
    },
  ];

  const activePoint =
    inspectedIdx !== null && series[inspectedIdx] ? series[inspectedIdx] : null;
  const rawLatest = activePoint
    ? activePoint.net_worth
    : series[series.length - 1]?.net_worth || "0.00";
  const dualLatest = formatDualAmount(rawLatest, displayCurrency, mode, usdToKhrRate);
  const dualHigh = formatDualAmount(stats.high, displayCurrency, mode, usdToKhrRate);
  const dualLow = formatDualAmount(stats.low, displayCurrency, mode, usdToKhrRate);

  const tableFallback = (
    <div className="overflow-x-auto">
      <table
        className="w-full text-left text-xs min-w-[500px]"
        aria-label={t("Net Worth History Data Table")}
      >
        <thead>
          <tr className="border-b border-[var(--border)] text-[var(--text-muted)] uppercase tracking-wider text-[10px] bg-[var(--surface-raised)]">
            <th scope="col" className="py-2.5 px-3 font-semibold">{t("Date")}</th>
            <th scope="col" className="py-2.5 px-3 font-semibold text-right">{t("Assets")}</th>
            <th scope="col" className="py-2.5 px-3 font-semibold text-right">{t("Liabilities")}</th>
            <th scope="col" className="py-2.5 px-3 font-semibold text-right">{t("Net Worth")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {tableData.map((row) => (
            <tr key={row.date} className="hover:bg-[var(--surface-raised)] transition-colors">
              <td className="py-2 px-3 font-mono text-[var(--text)]">{row.date}</td>
              <td className="py-2 px-3 font-tabular text-right text-[var(--positive)]">
                {row.assets}
              </td>
              <td className="py-2 px-3 font-tabular text-right text-[var(--negative)]">
                {row.liabilities}
              </td>
              <td className="py-2 px-3 font-tabular text-right font-semibold text-[var(--text)]">
                {row.net_worth} {displayCurrency}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <ChartCard
      title={t("Net Worth Trend")}
      subtitle={t("Historical asset, liability, and equity snapshots across accounting periods")}
      icon={<LineChart className="w-4 h-4" />}
      isLoading={isLoading && !data}
      error={isError ? t("Failed to load net worth trend.") : null}
      onRetry={() => void refetch()}
      isEmpty={series.length === 0}
      emptyTitle={t("No historical snapshots yet")}
      emptyDescription={t("Record transactions across periods to build your net worth timeline.")}
      legend={legend}
      tableView={tableFallback}
      controls={
        <SegmentedControl
          ariaLabel={t("Net worth granularity")}
          options={GRANULARITY_OPTIONS.map((opt) => ({ ...opt, label: t(opt.label) }))}
          value={granularity}
          onChange={setGranularity}
          size="xs"
        />
      }
      footnote={
        <>
          <span>
            {series.length === 1
              ? t("Historical series (1 snapshot)")
              : t("Historical series ({count} snapshots)", { count: series.length })}{" "}
            · {t("Dashed lines indicate component overlays; hover or use arrow keys to inspect.")}
          </span>
          <span className="font-mono">{t("Reporting currency:")} {displayCurrency}</span>
        </>
      }
    >
      <div className="space-y-4">
        {/* Summary Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2.5">
            <div className="text-[10px] text-[var(--text-faint)] font-medium">
              {activePoint ? t("Selected ({date})", { date: activePoint.date }) : t("Latest Net Worth")}
            </div>
            <div className="font-tabular text-sm font-bold text-[var(--text)] mt-0.5">
              {isProviderMounted ? dualLatest.primary : `${rawLatest} ${displayCurrency}`}
            </div>
            {isProviderMounted && dualLatest.secondary && (
              <div className="text-[10px] font-mono text-[var(--text-muted)]">
                {dualLatest.secondary}
              </div>
            )}
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2.5">
            <div className="text-[10px] text-[var(--text-faint)] font-medium">
              {activePoint ? t("Assets / Liabilities") : t("Period Change")}
            </div>
            {activePoint ? (
              <div className="font-tabular text-xs font-semibold mt-1 flex items-center gap-1.5">
                <span className="text-[var(--positive)]">{activePoint.assets}</span>
                <span className="text-[var(--text-faint)]">/</span>
                <span className="text-[var(--negative)]">{activePoint.liabilities}</span>
              </div>
            ) : (
              <div
                className={cn(
                  "font-tabular text-sm font-bold mt-0.5 flex items-center gap-1",
                  stats.delta >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"
                )}
              >
                {stats.delta >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                <span>
                  {stats.delta >= 0 ? "+" : ""}
                  {stats.delta.toFixed(2)}
                </span>
                {series.length > 1 && (
                  <span className="text-[10px] font-normal opacity-80">
                    ({stats.deltaPct >= 0 ? "+" : ""}
                    {stats.deltaPct.toFixed(1)}%)
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2.5">
            <div className="text-[10px] text-[var(--text-faint)] font-medium">{t("Period High")}</div>
            <div className="font-tabular text-sm font-bold text-[var(--text)] mt-0.5">
              {isProviderMounted
                ? dualHigh.primary
                : `${stats.high.toFixed(2)} ${displayCurrency}`}
            </div>
            {isProviderMounted && dualHigh.secondary && (
              <div className="text-[10px] font-mono text-[var(--text-muted)]">
                {dualHigh.secondary}
              </div>
            )}
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2.5">
            <div className="text-[10px] text-[var(--text-faint)] font-medium">{t("Period Low")}</div>
            <div className="font-tabular text-sm font-bold text-[var(--text)] mt-0.5">
              {isProviderMounted
                ? dualLow.primary
                : `${stats.low.toFixed(2)} ${displayCurrency}`}
            </div>
            {isProviderMounted && dualLow.secondary && (
              <div className="text-[10px] font-mono text-[var(--text-muted)]">
                {dualLow.secondary}
              </div>
            )}
          </div>
        </div>

        <FinancialLineAreaChart
          labels={labels}
          series={lineSeries}
          showBackdropBars
          currency={displayCurrency}
          currencyMode={mode}
          usdToKhrRate={usdToKhrRate}
          ariaLabel={t("Net Worth History Interactive Line Chart")}
          onPointInspect={setInspectedIdx}
        />
      </div>
    </ChartCard>
  );
};
