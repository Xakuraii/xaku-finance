import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { ArrowLeftRight, TrendingDown, TrendingUp } from "lucide-react";
import { fetchCashFlowReport, fetchCategoryReport } from "../api/analytics-api";
import {
  formatDualAmount,
  useCurrency,
} from "@/lib/currency-context";
import { localDateString, localMonthString } from "@/lib/format";
import { useI18n } from "@/lib/i18n/i18n-context";
import {
  Card,
  CardContent,
  EmptyState,
  MetricCard,
  SegmentedControl,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import {
  ChartCard,
  DivergingBarChart,
  GroupedBarChart,
  parseNullableNumber,
} from "@/components/charts";

type ComparePreset = "month" | "30d" | "year";

interface PeriodRange {
  label: string;
  start: string;
  end: string;
}

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getCompareRanges(preset: ComparePreset): { current: PeriodRange; previous: PeriodRange } {
  const now = new Date();
  if (preset === "30d") {
    const curEnd = new Date(now);
    const curStart = new Date(now);
    curStart.setDate(curStart.getDate() - 29);

    const prevEnd = new Date(curStart);
    prevEnd.setDate(prevEnd.getDate() - 1);
    const prevStart = new Date(prevEnd);
    prevStart.setDate(prevStart.getDate() - 29);

    return {
      current: { label: "Last 30D", start: isoDate(curStart), end: isoDate(curEnd) },
      previous: { label: "Prior 30D", start: isoDate(prevStart), end: isoDate(prevEnd) },
    };
  }

  if (preset === "year") {
    const y = now.getFullYear();
    return {
      current: { label: `${y}`, start: `${y}-01-01`, end: isoDate(now) },
      previous: {
        label: `${y - 1}`,
        start: `${y - 1}-01-01`,
        end: `${y - 1}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
      },
    };
  }

  // Default: This month vs Last month
  const curStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const curEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevEnd = new Date(now.getFullYear(), now.getMonth(), 0);

  return {
    current: { label: localMonthString(curStart), start: localDateString(curStart), end: localDateString(curEnd) },
    previous: { label: localMonthString(prevStart), start: localDateString(prevStart), end: localDateString(prevEnd) },
  };
}

function pctDelta(cur: number, prev: number): number | null {
  if (Math.abs(prev) < 0.0001) return null;
  return ((cur - prev) / Math.abs(prev)) * 100;
}

interface PeriodComparePanelProps {
  currency: string;
}

export const PeriodComparePanel: React.FC<PeriodComparePanelProps> = ({ currency }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { mode, usdToKhrRate } = useCurrency();
  const [preset, setPreset] = useState<ComparePreset>("month");

  const { current, previous } = useMemo(() => getCompareRanges(preset), [preset]);

  const curCf = useQuery({
    queryKey: ["analytics", "compare-cf", current.start, current.end, currency],
    queryFn: () => fetchCashFlowReport({ start: current.start, end: current.end, currency }),
  });

  const prevCf = useQuery({
    queryKey: ["analytics", "compare-cf", previous.start, previous.end, currency],
    queryFn: () => fetchCashFlowReport({ start: previous.start, end: previous.end, currency }),
  });

  const curCat = useQuery({
    queryKey: ["analytics", "compare-cat", current.start, current.end, currency],
    queryFn: () => fetchCategoryReport({ start: current.start, end: current.end, currency, kind: "expense" }),
  });

  const prevCat = useQuery({
    queryKey: ["analytics", "compare-cat", previous.start, previous.end, currency],
    queryFn: () => fetchCategoryReport({ start: previous.start, end: previous.end, currency, kind: "expense" }),
  });

  const isLoading = curCf.isLoading || prevCf.isLoading || curCat.isLoading || prevCat.isLoading;

  const stats = useMemo(() => {
    const curInc = Math.max(0, parseNullableNumber(String(curCf.data?.totals.inflows ?? "0")) ?? 0);
    const curExp = Math.abs(parseNullableNumber(String(curCf.data?.totals.outflows ?? "0")) ?? 0);
    const curNet = parseNullableNumber(String(curCf.data?.totals.net_cash_flow ?? "0")) ?? curInc - curExp;
    const curRate = curInc > 0 ? (curNet / curInc) * 100 : 0;

    const prevInc = Math.max(0, parseNullableNumber(String(prevCf.data?.totals.inflows ?? "0")) ?? 0);
    const prevExp = Math.abs(parseNullableNumber(String(prevCf.data?.totals.outflows ?? "0")) ?? 0);
    const prevNet = parseNullableNumber(String(prevCf.data?.totals.net_cash_flow ?? "0")) ?? prevInc - prevExp;
    const prevRate = prevInc > 0 ? (prevNet / prevInc) * 100 : 0;

    return {
      curInc,
      curExp,
      curNet,
      curRate,
      prevInc,
      prevExp,
      prevNet,
      prevRate,
      incDelta: pctDelta(curInc, prevInc),
      expDelta: pctDelta(curExp, prevExp),
      netDelta: pctDelta(curNet, prevNet),
      rateDiff: curRate - prevRate,
    };
  }, [curCf.data, prevCf.data]);

  const categoryDiffs = useMemo(() => {
    const map = new Map<string, { label: string; cur: number; prev: number }>();
    for (const row of curCat.data?.table ?? []) {
      const name = String(row.category_name || t("Other"));
      const val = Math.abs(parseNullableNumber(String(row.amount ?? "0")) ?? 0);
      map.set(name, { label: name, cur: val, prev: 0 });
    }
    for (const row of prevCat.data?.table ?? []) {
      const name = String(row.category_name || t("Other"));
      const val = Math.abs(parseNullableNumber(String(row.amount ?? "0")) ?? 0);
      const existing = map.get(name);
      if (existing) {
        existing.prev = val;
      } else {
        map.set(name, { label: name, cur: 0, prev: val });
      }
    }

    return Array.from(map.values())
      .map((item) => ({
        key: item.label,
        label: item.label,
        value: item.cur - item.prev,
        tone: (item.cur - item.prev > 0 ? "negative" : "positive") as "negative" | "positive",
      }))
      .filter((x) => Math.abs(x.value) > 0.005)
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
      .slice(0, 8);
  }, [curCat.data, prevCat.data, t]);

  const formatDeltaBadge = (delta: number | null, invertGood = false) => {
    if (delta === null) {
      return <StatusBadge tone="neutral">{t("No baseline")}</StatusBadge>;
    }
    const isGood = invertGood ? delta <= 0 : delta >= 0;
    const Icon = delta >= 0 ? TrendingUp : TrendingDown;
    return (
      <StatusBadge tone={isGood ? "positive" : "negative"} icon={<Icon className="w-3 h-3" />}>
        {`${delta >= 0 ? "+" : ""}${delta.toFixed(1)}%`}
      </StatusBadge>
    );
  };

  const displayCurrency = curCf.data?.currency || currency;
  const incDual = formatDualAmount(stats.curInc.toFixed(2), displayCurrency, mode, usdToKhrRate);
  const expDual = formatDualAmount(stats.curExp.toFixed(2), displayCurrency, mode, usdToKhrRate);
  const netDual = formatDualAmount(stats.curNet.toFixed(2), displayCurrency, mode, usdToKhrRate);

  const prevIncDual = formatDualAmount(stats.prevInc.toFixed(2), displayCurrency, mode, usdToKhrRate);
  const prevExpDual = formatDualAmount(stats.prevExp.toFixed(2), displayCurrency, mode, usdToKhrRate);
  const prevNetDual = formatDualAmount(stats.prevNet.toFixed(2), displayCurrency, mode, usdToKhrRate);

  return (
    <div className="space-y-4">
      <Card padding="sm" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <ArrowLeftRight className="w-4 h-4 text-[var(--accent-text)]" />
          <span>
            <strong className="text-[var(--text)] font-mono">{current.start} → {current.end}</strong>
            {" "}{t("vs")}{" "}
            <span className="font-mono">{previous.start} → {previous.end}</span>
          </span>
        </div>

        <SegmentedControl
          ariaLabel={t("Comparison range")}
          value={preset}
          onChange={setPreset}
          size="xs"
          options={[
            { value: "month", label: t("This vs Last Month") },
            { value: "30d", label: t("30D vs Prior 30D") },
            { value: "year", label: t("YTD vs Last Year") },
          ]}
        />
      </Card>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
            <MetricCard
              label={t("Income")}
              tone="positive"
              value={incDual.primary}
              secondaryValue={incDual.secondary}
              delta={formatDeltaBadge(stats.incDelta, false)}
              hint={t("Prev: {val}", { val: prevIncDual.primary })}
            />
            <MetricCard
              label={t("Expenses")}
              tone="negative"
              value={expDual.primary}
              secondaryValue={expDual.secondary}
              delta={formatDeltaBadge(stats.expDelta, true)}
              hint={t("Prev: {val}", { val: prevExpDual.primary })}
            />
            <MetricCard
              label={t("Net Savings")}
              tone={stats.curNet >= 0 ? "positive" : "negative"}
              value={netDual.primary}
              secondaryValue={netDual.secondary}
              delta={formatDeltaBadge(stats.netDelta, false)}
              hint={t("Prev: {val}", { val: prevNetDual.primary })}
            />
            <MetricCard
              label={t("Savings Rate")}
              tone="accent"
              value={`${stats.curRate.toFixed(1)}%`}
              delta={
                <StatusBadge tone={stats.rateDiff >= 0 ? "positive" : "negative"}>
                  {`${stats.rateDiff >= 0 ? "+" : ""}${stats.rateDiff.toFixed(1)} pts`}
                </StatusBadge>
              }
              hint={t("Prev: {val}%", { val: stats.prevRate.toFixed(1) })}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <div className="xl:col-span-6">
              <ChartCard
                title={t("Side-by-Side Cash Flow")}
                subtitle={t("Comparing total inflows, outflows, and net retained cash")}
                legend={[
                  { key: "inc", label: t("Income"), color: "var(--positive)" },
                  { key: "exp", label: t("Expense"), color: "var(--negative)" },
                  { key: "net", label: t("Net"), color: "var(--chart-1)", dashed: true },
                ]}
              >
                <GroupedBarChart
                  data={[
                    {
                      label: previous.label,
                      income: stats.prevInc,
                      expense: stats.prevExp,
                      net: stats.prevNet,
                    },
                    {
                      label: current.label,
                      income: stats.curInc,
                      expense: stats.curExp,
                      net: stats.curNet,
                    },
                  ]}
                  currency={displayCurrency}
                  currencyMode={mode}
                  usdToKhrRate={usdToKhrRate}
                />
              </ChartCard>
            </div>

            <div className="xl:col-span-6">
              <ChartCard
                title={t("Category Spending Changes")}
                subtitle={t("Right = spent more this period · Left = spent less")}
                controls={
                  <button
                    type="button"
                    onClick={() => navigate("/app/transactions?type=expense")}
                    className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    {t("Inspect expenses →")}
                  </button>
                }
              >
                {categoryDiffs.length === 0 ? (
                  <CardContent className="px-0 pb-0">
                    <EmptyState
                      title={t("No category changes yet")}
                      description={t("Record expenses across both periods to see where spending increased or decreased.")}
                      dashed
                    />
                  </CardContent>
                ) : (
                  <DivergingBarChart
                    items={categoryDiffs}
                    currency={displayCurrency}
                    currencyMode={mode}
                    usdToKhrRate={usdToKhrRate}
                    ariaLabel={t("Category spending delta comparison")}
                  />
                )}
              </ChartCard>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
