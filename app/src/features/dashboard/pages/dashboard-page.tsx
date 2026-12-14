import React, { useMemo, useState } from "react";
import { keepPreviousData, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  SlidersHorizontal,
  Wallet,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Calendar,
  PieChart,
  Target,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowDownRight,
  Minus,
} from "lucide-react";
import {
  fetchDashboard,
  fetchDashboardLayout,
  saveDashboardLayout,
  resetDashboardLayout,
  DashboardResponse,
  WidgetLayoutItem,
} from "../api/dashboard-api";
import { fetchIncomeReport, fetchNetWorthHistory } from "@/features/analytics/api/analytics-api";
import { DashboardLayoutDialog } from "../components/dashboard-layout-dialog";
import { formatDualAmount, useCurrency } from "@/lib/currency-context";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  MetricCard,
  MotionStagger,
  MotionStaggerItem,
  PageHeader,
  ProgressIndicator,
  SegmentedControl,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import {
  CashFlowForecastChart,
  DivergingBarChart,
  FinancialDonutChart,
  FinancialLineAreaChart,
  KpiSparkline,
  RankedHorizontalBarChart,
  getCategoryColor,
  parseNullableNumber,
} from "@/components/charts";
import { cn } from "@/lib/utils";

type PeriodKey = "current" | "current_month" | "last_30_days" | "last_90_days" | "ytd";
type CashFlowViewMode = "forecast" | "trend" | "breakdown";

const PERIOD_OPTIONS: Array<{ value: PeriodKey; label: string }> = [
  { value: "current", label: "Current" },
  { value: "current_month", label: "Month" },
  { value: "last_30_days", label: "30D" },
  { value: "last_90_days", label: "90D" },
  { value: "ytd", label: "YTD" },
];

export const DashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { mode, usdToKhrRate, isProviderMounted } = useCurrency();
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [periodKey, setPeriodKey] = useState<PeriodKey>("current");
  const [cashFlowView, setCashFlowView] = useState<CashFlowViewMode>("forecast");
  const [highlightedCategory, setHighlightedCategory] = useState<string | null>(null);

  const selectedPeriod = periodKey === "current" ? undefined : periodKey;

  const {
    data: dashboard,
    isLoading,
    isFetching,
    isPlaceholderData,
    error,
    refetch,
  } = useQuery<DashboardResponse>({
    queryKey: selectedPeriod ? ["dashboard-data", selectedPeriod] : ["dashboard-data"],
    queryFn: () =>
      selectedPeriod ? fetchDashboard({ period: selectedPeriod }) : fetchDashboard(),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });

  const { data: layoutData } = useQuery<{ widgets: WidgetLayoutItem[] }>({
    queryKey: ["dashboard-layout"],
    queryFn: () => fetchDashboardLayout(),
  });

  const historyRange = useMemo(() => {
    const end = new Date();
    const start = new Date();
    start.setMonth(start.getMonth() - 5);
    start.setDate(1);
    return {
      start: start.toISOString().slice(0, 10),
      end: end.toISOString().slice(0, 10),
    };
  }, []);

  const { data: netWorthHistory } = useQuery({
    queryKey: ["dashboard", "net-worth-spark", dashboard?.currency],
    enabled: Boolean(dashboard),
    retry: false,
    queryFn: async () => {
      try {
        return await fetchNetWorthHistory({
          granularity: "month",
          currency: dashboard?.currency,
        });
      } catch {
        return null;
      }
    },
  });

  const { data: incomeHistory } = useQuery({
    queryKey: ["dashboard", "income-spark", historyRange.start, historyRange.end, dashboard?.currency],
    enabled: Boolean(dashboard),
    retry: false,
    queryFn: async () => {
      try {
        return await fetchIncomeReport({
          start: historyRange.start,
          end: historyRange.end,
          currency: dashboard?.currency,
        });
      } catch {
        return null;
      }
    },
  });

  const sparklines = useMemo(() => {
    const nwPoints = netWorthHistory?.series ?? [];
    const assetValues = nwPoints
      .map((p) => parseNullableNumber(p.assets))
      .filter((v): v is number => v !== null);
    const netWorthValues = nwPoints
      .map((p) => parseNullableNumber(p.net_worth))
      .filter((v): v is number => v !== null);

    const rawIncomeRows =
      incomeHistory?.series && incomeHistory.series.length > 0
        ? incomeHistory.series
        : incomeHistory?.table ?? [];
    const cashFlowPeriods = rawIncomeRows.map((row) => ({
      label: String(row.period ?? ""),
      income: Math.max(0, parseNullableNumber(String(row.income ?? "0")) ?? 0),
      expense: Math.abs(parseNullableNumber(String(row.expense ?? "0")) ?? 0),
      net: parseNullableNumber(String(row.net ?? "0")) ?? 0,
    }));

    return {
      assetValues,
      netWorthValues,
      nwLabels: nwPoints.map((p) => p.date),
      netCashValues: cashFlowPeriods.map((p) => p.net),
      expenseValues: cashFlowPeriods.map((p) => p.expense),
      cashFlowPeriods,
      totalHistoryIncome: parseNullableNumber(String(incomeHistory?.totals?.income ?? "0")) ?? 0,
      totalHistoryExpense: Math.abs(
        parseNullableNumber(String(incomeHistory?.totals?.expense ?? "0")) ?? 0
      ),
      totalHistoryNet: parseNullableNumber(String(incomeHistory?.totals?.net ?? "0")) ?? 0,
    };
  }, [netWorthHistory, incomeHistory]);

  const saveMutation = useMutation({
    mutationFn: saveDashboardLayout,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dashboard-layout"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
    },
  });

  const resetMutation = useMutation({
    mutationFn: resetDashboardLayout,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dashboard-layout"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
    },
  });

  const getDualSummary = (amountStr: string | undefined, sourceCurr: string | undefined) => {
    const src = (sourceCurr || dashboard?.currency || "USD").toUpperCase();
    return formatDualAmount(amountStr || "0.00", src, mode, usdToKhrRate);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border)]">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-8 w-72" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 lg:col-span-3" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Skeleton className="h-64 lg:col-span-8" />
          <Skeleton className="h-64 lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <ErrorState
        title="Could not load the dashboard"
        message={error?.message || "The workspace summary could not be retrieved."}
        onRetry={() => void refetch()}
      />
    );
  }

  const { widget_order } = dashboard;

  const renderHeadlineWidget = (key: string) => {
    switch (key) {
      case "total_balance": {
        const total = dashboard.converted_total;
        const totalDual =
          total && !total.conversion_unavailable
            ? getDualSummary(total.amount, total.currency)
            : null;
        return (
          <MetricCard
            key="total_balance"
            className="lg:col-span-3 workspace-start"
            accentBar
            tone="accent"
            label="Account Balances"
            icon={<Wallet className="w-4 h-4" />}
            value={
              total && !total.conversion_unavailable ? (
                <span>
                  {total.amount}{" "}
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {total.currency}
                  </span>
                </span>
              ) : (
                <span className="text-sm font-normal text-[var(--text-muted)]">
                  {total?.conversion_unavailable
                    ? "Add exchange rates to calculate a total."
                    : "Balance total unavailable."}
                </span>
              )
            }
            secondaryValue={isProviderMounted && totalDual?.secondary ? totalDual.secondary : undefined}
            sparkline={
              sparklines.assetValues.length >= 2 ? (
                <KpiSparkline
                  values={sparklines.assetValues}
                  tone="accent"
                  ariaLabel="Total assets trajectory"
                />
              ) : undefined
            }
            footer={
              dashboard.balances && dashboard.balances.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 w-full pt-1 border-t border-[var(--border)]">
                  {dashboard.balances.map((b) => (
                    <span
                      key={b.currency}
                      className="bg-[var(--surface-raised)] border border-[var(--border)] px-2 py-0.5 rounded-[var(--radius-sm)] font-mono text-[11px] text-[var(--text-muted)]"
                    >
                      {b.total} {b.currency}
                    </span>
                  ))}
                </div>
              ) : undefined
            }
          />
        );
      }

      case "net_worth": {
        const nw = dashboard.net_worth;
        const change = nw?.change;
        return (
          <MetricCard
            key="net_worth"
            className="lg:col-span-3"
            accentBar
            tone="positive"
            label="Net Worth"
            icon={<TrendingUp className="w-4 h-4" />}
            value={
              nw && !nw.conversion_unavailable ? (
                <span>
                  {nw.amount}{" "}
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {nw.currency}
                  </span>
                </span>
              ) : (
                <span className="text-sm font-normal text-[var(--text-muted)]">
                  {nw?.conversion_unavailable
                    ? "Add exchange rates to calculate net worth."
                    : "Net worth unavailable."}
                </span>
              )
            }
            delta={
              change ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 font-tabular font-medium",
                    change.direction === "up"
                      ? "text-[var(--positive)]"
                      : change.direction === "down"
                      ? "text-[var(--negative)]"
                      : "text-[var(--text-muted)]"
                  )}
                >
                  {change.direction === "up" ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : change.direction === "down" ? (
                    <TrendingDown className="w-3 h-3" />
                  ) : (
                    <Minus className="w-3 h-3" />
                  )}
                  {change.amount}
                </span>
              ) : undefined
            }
            hint={
              nw && !nw.conversion_unavailable
                ? `Assets ${nw.assets} · Liabilities ${nw.liabilities}`
                : undefined
            }
            sparkline={
              sparklines.netWorthValues.length >= 2 ? (
                <KpiSparkline
                  values={sparklines.netWorthValues}
                  tone={
                    sparklines.netWorthValues[sparklines.netWorthValues.length - 1] >=
                    sparklines.netWorthValues[0]
                      ? "positive"
                      : "negative"
                  }
                  ariaLabel="Net worth trajectory"
                />
              ) : undefined
            }
            footer={
              <Link
                to="/app/analytics"
                className="text-[11px] text-[var(--accent-text)] hover:underline font-medium shrink-0"
              >
                Trends
              </Link>
            }
          />
        );
      }

      case "safe_to_spend": {
        const safeDual = getDualSummary(
          dashboard.safe_to_spend?.display,
          dashboard.safe_to_spend?.currency || dashboard.currency
        );
        const isNegative = Boolean(dashboard.safe_to_spend?.is_negative);
        return (
          <MetricCard
            key="safe_to_spend"
            className="lg:col-span-3"
            accentBar
            tone={isNegative ? "warning" : "info"}
            label="Safe-to-Spend"
            icon={<ShieldCheck className="w-4 h-4" />}
            value={
              isProviderMounted ? (
                safeDual.primary
              ) : (
                <span>
                  {dashboard.safe_to_spend?.display || "0.00"}{" "}
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {dashboard.safe_to_spend?.currency || dashboard.currency}
                  </span>
                </span>
              )
            }
            secondaryValue={isProviderMounted ? safeDual.secondary : undefined}
            sparkline={
              sparklines.netCashValues.length >= 2 ? (
                <KpiSparkline
                  values={sparklines.netCashValues}
                  tone={isNegative ? "warning" : "info"}
                  ariaLabel="Monthly net savings pace"
                />
              ) : undefined
            }
            hint="After subtracting upcoming obligations"
          />
        );
      }

      case "daily_allowance": {
        const dailyDual = getDualSummary(
          dashboard.daily_allowance?.allowance,
          dashboard.daily_allowance?.currency || dashboard.currency
        );
        const isOver = dashboard.daily_allowance?.state === "over_budget";
        return (
          <MetricCard
            key="daily_allowance"
            className="lg:col-span-3"
            accentBar
            tone={isOver ? "negative" : "default"}
            label="Daily Allowance"
            icon={<Calendar className="w-4 h-4" />}
            value={
              <span>
                {isProviderMounted
                  ? dailyDual.primary
                  : dashboard.daily_allowance?.allowance || "0.00"}
                <span className="text-xs font-normal text-[var(--text-muted)] ml-1">/ day</span>
              </span>
            }
            secondaryValue={
              isProviderMounted && dailyDual.secondary ? `${dailyDual.secondary} / day` : undefined
            }
            sparkline={
              sparklines.expenseValues.length >= 2 ? (
                <KpiSparkline
                  values={sparklines.expenseValues}
                  tone={isOver ? "negative" : "accent"}
                  ariaLabel="Monthly outflow trend"
                />
              ) : undefined
            }
            hint={`${dashboard.daily_allowance?.remaining_days || 0} days left in period`}
          />
        );
      }

      default:
        return null;
    }
  };

  const renderBodyWidget = (key: string) => {
    switch (key) {
      case "cash_flow": {
        const inflowStr = dashboard.cash_flow?.table?.[0]?.amount || "0.00";
        const outflowStr = dashboard.cash_flow?.table?.[1]?.amount || "0.00";
        const netStr = dashboard.cash_flow?.table?.[2]?.amount || "0.00";
        const inflowDual = getDualSummary(inflowStr, dashboard.currency);
        const outflowDual = getDualSummary(outflowStr, dashboard.currency);
        const netDual = getDualSummary(netStr, dashboard.currency);
        const inflowNum = Math.max(0, parseNullableNumber(inflowStr) ?? 0);
        const outflowNum = Math.abs(parseNullableNumber(outflowStr) ?? 0);
        const netNum = parseNullableNumber(netStr) ?? inflowNum - outflowNum;
        const savingsRate = inflowNum > 0 ? ((inflowNum - outflowNum) / inflowNum) * 100 : 0;

        const hasMultiPeriod = sparklines.cashFlowPeriods.length >= 2;
        const hasTrendSeries = sparklines.netWorthValues.length >= 2;
        const effectiveView: CashFlowViewMode = !hasMultiPeriod
          ? "breakdown"
          : cashFlowView === "trend" && !hasTrendSeries
          ? "forecast"
          : cashFlowView;

        const cashFlowModes: Array<{ value: CashFlowViewMode; label: string }> = [
          { value: "forecast", label: "Cash Flow" },
          ...(hasTrendSeries ? [{ value: "trend" as const, label: "Asset Trend" }] : []),
          { value: "breakdown", label: "Breakdown" },
        ];

        return (
          <Card key="cash_flow" className="lg:col-span-8">
            <CardHeader>
              <div>
                <CardTitle>Period Cash Flow</CardTitle>
                <p className="text-xs text-[var(--text-faint)] mt-0.5 font-mono">
                  {dashboard.period.start} to {dashboard.period.end}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {hasMultiPeriod && (
                  <SegmentedControl
                    ariaLabel="Cash flow chart view"
                    options={cashFlowModes}
                    value={effectiveView}
                    onChange={setCashFlowView}
                    size="xs"
                  />
                )}
                <StatusBadge tone={savingsRate >= 0 ? "positive" : "negative"} dot>
                  Savings Rate: {savingsRate.toFixed(1)}%
                </StatusBadge>
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {effectiveView === "forecast" && hasMultiPeriod ? (
                <CashFlowForecastChart
                  data={sparklines.cashFlowPeriods}
                  totalIncome={sparklines.totalHistoryIncome}
                  totalExpense={sparklines.totalHistoryExpense}
                  netCashFlow={sparklines.totalHistoryNet}
                  currency={dashboard.currency}
                  currencyMode={mode}
                  usdToKhrRate={usdToKhrRate}
                />
              ) : effectiveView === "trend" && hasTrendSeries ? (
                <FinancialLineAreaChart
                  labels={sparklines.nwLabels}
                  series={[
                    {
                      key: "assets",
                      label: "Total Assets",
                      color: "var(--chart-1)",
                      areaFill: true,
                      values: sparklines.assetValues,
                    },
                    {
                      key: "net_worth",
                      label: "Net Worth",
                      color: "var(--positive)",
                      dashed: true,
                      values: sparklines.netWorthValues,
                    },
                  ]}
                  showBackdropBars
                  currency={dashboard.currency}
                  currencyMode={mode}
                  usdToKhrRate={usdToKhrRate}
                  ariaLabel="Dashboard Asset and Net Worth Trend"
                />
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-[var(--radius-lg)] bg-[var(--positive-bg)] border border-[var(--positive-border)]">
                      <div className="flex items-center gap-1.5 text-xs text-[var(--positive)] font-medium mb-1.5">
                        <ArrowDownRight className="w-3.5 h-3.5" />
                        Inflows
                      </div>
                      <div className="text-base font-bold font-tabular text-[var(--text)]">
                        {isProviderMounted ? inflowDual.primary : inflowStr}
                      </div>
                      {isProviderMounted && inflowDual.secondary && (
                        <div className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5">
                          {inflowDual.secondary}
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 rounded-[var(--radius-lg)] bg-[var(--negative-bg)] border border-[var(--negative-border)]">
                      <div className="flex items-center gap-1.5 text-xs text-[var(--negative)] font-medium mb-1.5">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        Outflows
                      </div>
                      <div className="text-base font-bold font-tabular text-[var(--text)]">
                        {isProviderMounted ? outflowDual.primary : outflowStr}
                      </div>
                      {isProviderMounted && outflowDual.secondary && (
                        <div className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5">
                          {outflowDual.secondary}
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 rounded-[var(--radius-lg)] bg-[var(--surface-raised)] border border-[var(--border)]">
                      <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] font-medium mb-1.5">
                        {netNum >= 0 ? (
                          <TrendingUp className="w-3.5 h-3.5 text-[var(--positive)]" />
                        ) : (
                          <TrendingDown className="w-3.5 h-3.5 text-[var(--negative)]" />
                        )}
                        Net
                      </div>
                      <div className="text-base font-bold font-tabular text-[var(--text)]">
                        {isProviderMounted ? netDual.primary : netStr}
                      </div>
                      {isProviderMounted && netDual.secondary && (
                        <div className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5">
                          {netDual.secondary}
                        </div>
                      )}
                    </div>
                  </div>

                  <DivergingBarChart
                    currency={dashboard.currency}
                    currencyMode={mode}
                    usdToKhrRate={usdToKhrRate}
                    items={[
                      {
                        key: "inflows",
                        label: "Operating Inflows",
                        value: inflowNum,
                        tone: "positive",
                        formatted: isProviderMounted ? `+${inflowDual.primary}` : `+${inflowStr}`,
                      },
                      {
                        key: "outflows",
                        label: "Operating Outflows",
                        value: -outflowNum,
                        tone: "negative",
                        formatted: isProviderMounted ? `-${outflowDual.primary}` : outflowStr,
                      },
                      {
                        key: "net",
                        label: "Net Cash Flow",
                        value: netNum,
                        tone: "accent",
                        formatted: isProviderMounted ? netDual.primary : netStr,
                      },
                    ]}
                  />
                </>
              )}
            </CardContent>
          </Card>
        );
      }

      case "budget_overview":
        return (
          <Card key="budget_overview" className="lg:col-span-4">
            <CardHeader>
              <CardTitle>Budget Health</CardTitle>
              <Link
                to="/app/budgets"
                className="text-xs font-medium text-[var(--accent-text)] hover:underline"
              >
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {dashboard.budget_overview?.state === "empty" ? (
                <EmptyState
                  title="No active budgets"
                  description="Create monthly category limits to monitor spending pace."
                />
              ) : (
                <div className="space-y-4">
                  {dashboard.budget_overview?.items?.slice(0, 4).map((b) => (
                    <div key={b.id} className="space-y-1.5">
                      <div className="flex justify-between items-baseline gap-2 text-xs">
                        <span className="font-medium text-[var(--text)] truncate">{b.name}</span>
                        <span className="font-tabular text-[var(--text-muted)] shrink-0">
                          {b.spent} / {b.base} {b.currency}
                        </span>
                      </div>
                      <ProgressIndicator
                        value={b.percent_used}
                        max={100}
                        tone={
                          b.is_over_budget
                            ? "negative"
                            : b.percent_used >= 80
                            ? "warning"
                            : "accent"
                        }
                        showThresholdTicks
                        label={`${b.name} utilization`}
                      />
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-faint)]">
                        <span className="font-tabular">{b.percent_used.toFixed(0)}% used</span>
                        <span
                          className={cn(
                            "font-tabular",
                            b.is_over_budget && "text-[var(--negative)] font-medium"
                          )}
                        >
                          {b.is_over_budget
                            ? `${b.remaining} ${b.currency} over`
                            : `${b.remaining} ${b.currency} left`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );

      case "recent_transactions":
        return (
          <Card key="recent_transactions" className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--text-muted)]" />
                Recent Transactions
              </CardTitle>
              <Link
                to="/app/transactions"
                className="text-xs font-medium text-[var(--accent-text)] hover:underline"
              >
                See all
              </Link>
            </CardHeader>
            <CardContent>
              {dashboard.recent_transactions?.state === "empty" ? (
                <EmptyState
                  title="No recent transactions"
                  description="Record an expense or income entry to see recent ledger activity."
                />
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {dashboard.recent_transactions?.items?.map((tx) => {
                    const isIncome = tx.transaction_type === "income";
                    const isExpense = tx.transaction_type === "expense";
                    return (
                      <div
                        key={tx.id}
                        className="py-2.5 flex items-center justify-between gap-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-md)] border",
                              isIncome
                                ? "bg-[var(--positive-bg)] border-[var(--positive-border)] text-[var(--positive)]"
                                : isExpense
                                ? "bg-[var(--negative-bg)] border-[var(--negative-border)] text-[var(--negative)]"
                                : "bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-muted)]"
                            )}
                          >
                            {isIncome ? (
                              <ArrowDownLeft className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-[var(--text)] truncate">
                                {tx.title}
                              </span>
                              <StatusBadge
                                tone={
                                  tx.status === "pending"
                                    ? "warning"
                                    : tx.status === "cancelled"
                                    ? "neutral"
                                    : "positive"
                                }
                                className="capitalize"
                              >
                                {tx.status}
                              </StatusBadge>
                            </div>
                            <div className="text-[11px] text-[var(--text-faint)] mt-0.5 truncate">
                              <span className="font-mono">{tx.occurred_on}</span>
                              {tx.account_name && ` · ${tx.account_name}`}
                              {tx.category_name && ` · ${tx.category_name}`}
                            </div>
                          </div>
                        </div>

                        <div
                          className={cn(
                            "font-tabular font-semibold text-sm ml-2 shrink-0 text-right",
                            isIncome
                              ? "text-[var(--positive)]"
                              : isExpense
                              ? "text-[var(--negative)]"
                              : "text-[var(--text)]"
                          )}
                        >
                          {isIncome ? "+" : isExpense ? "-" : ""}
                          {tx.amount}{" "}
                          <span className="text-xs font-mono font-normal text-[var(--text-muted)]">
                            {tx.currency}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        );

      case "savings_progress":
        return (
          <Card key="savings_progress" className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="w-4 h-4 text-[var(--positive)]" />
                Savings Goals
              </CardTitle>
              <Link
                to="/app/savings"
                className="text-xs font-medium text-[var(--accent-text)] hover:underline"
              >
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {dashboard.savings_progress?.state === "empty" ? (
                <EmptyState
                  title="No active savings goals"
                  description="Create a goal to track reserves and target deadlines."
                />
              ) : (
                <div className="space-y-4">
                  {dashboard.savings_progress?.items?.slice(0, 4).map((g) => (
                    <div key={g.id} className="space-y-1.5">
                      <div className="flex justify-between items-baseline gap-2 text-xs">
                        <span className="font-medium text-[var(--text)] truncate">{g.name}</span>
                        <span className="font-tabular text-[var(--text-muted)] shrink-0">
                          {g.contributed} / {g.target} {g.currency}
                        </span>
                      </div>
                      <ProgressIndicator
                        value={g.progress_percent}
                        max={100}
                        tone="positive"
                        label={`${g.name} funding progress`}
                      />
                      <div className="flex justify-between text-[11px] text-[var(--text-faint)]">
                        <span>{g.target_date ? `Target ${g.target_date}` : "No target date"}</span>
                        <span className="font-tabular">{g.progress_percent}% complete</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );

      case "spending_by_category": {
        const categories = dashboard.spending_by_category?.categories || [];
        const donutItems = categories.map((c, idx) => ({
          key: c.category_name,
          label: c.category_name,
          value: parseNullableNumber(c.amount) ?? 0,
          percentage: c.percentage,
          displayValue: `${c.amount} ${dashboard.currency}`,
          color: getCategoryColor(idx),
        }));

        return (
          <Card key="spending_by_category" className="lg:col-span-12">
            <CardHeader>
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-[var(--accent-text)]" />
                <CardTitle>Top Spending</CardTitle>
              </div>
              <Link
                to="/app/analytics"
                className="text-xs font-medium text-[var(--accent-text)] hover:underline"
              >
                Reports
              </Link>
            </CardHeader>

            <CardContent>
              {dashboard.spending_by_category?.state === "empty" || categories.length === 0 ? (
                <EmptyState
                  title="No categorized expenses this period"
                  description="Expenses assigned to categories will populate your breakdown here."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6 items-center">
                  <div className="flex justify-center">
                    <FinancialDonutChart
                      items={donutItems}
                      centerTitle="Period Total"
                      centerValue={dashboard.spending_by_category?.total_spending || "0.00"}
                      centerSubtext={dashboard.currency}
                      highlightedKey={highlightedCategory}
                      onHighlightKey={setHighlightedCategory}
                      ariaLabel="Top spending composition chart"
                    />
                  </div>

                  <RankedHorizontalBarChart
                    items={donutItems.map((item) => ({
                      key: item.key,
                      label: item.label,
                      value: item.value,
                      displayValue: item.displayValue,
                      percentage: item.percentage,
                      color: item.color,
                    }))}
                    highlightedKey={highlightedCategory}
                    onHoverItem={setHighlightedCategory}
                    onSelectItem={() => navigate("/app/transactions")}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Dashboard"
        subtitle={
          <span className="inline-flex items-center gap-2">
            <span className="font-mono">{dashboard.period.start} → {dashboard.period.end}</span>
            <span className="text-[var(--text-faint)]">({dashboard.period.timezone})</span>
            {isFetching && isPlaceholderData && (
              <span className="text-[11px] font-medium text-[var(--accent-text)]">
                Updating…
              </span>
            )}
          </span>
        }
        actions={
          <>
            <SegmentedControl
              ariaLabel="Dashboard Period Filter"
              options={PERIOD_OPTIONS}
              value={periodKey}
              onChange={setPeriodKey}
              size="xs"
            />
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
              onClick={() => setLayoutOpen(true)}
            >
              Customize Layout
            </Button>
          </>
        }
      />

      {dashboard.balances?.length === 0 && (
        <section
          aria-labelledby="get-started-title"
          className="workspace-start flex flex-wrap items-center justify-between gap-6 rounded-[var(--radius-xl)] border border-[var(--border)] p-5 sm:p-6"
        >
          <div className="flex max-w-xl items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-lg)] border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-text)]">
              <Wallet className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="get-started-title" className="font-display text-base sm:text-lg font-bold">
                Start with an account
              </h2>
              <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[var(--text-muted)]">
                Add a bank account or cash wallet with its starting balance. Then you can record
                income and expenses.
              </p>
            </div>
          </div>
          <Link
            to="/app/accounts?action=new"
            className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--accent)] px-4 text-xs sm:text-sm font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] transition-colors"
          >
            Add an account <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </section>
      )}

      {/* Primary KPI Row (12-column: 3 + 3 + 3 + 3) */}
      <MotionStagger className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
        {widget_order
          .filter((k) =>
            ["total_balance", "net_worth", "safe_to_spend", "daily_allowance"].includes(k)
          )
          .map((k) => (
            <MotionStaggerItem key={k} className="lg:col-span-3 flex">
              <div className="w-full [&>*]:h-full">{renderHeadlineWidget(k)}</div>
            </MotionStaggerItem>
          ))}
      </MotionStagger>

      {/* Main Content Grid (12-column composition) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {widget_order
          .filter((k) =>
            [
              "cash_flow",
              "budget_overview",
              "recent_transactions",
              "savings_progress",
              "spending_by_category",
            ].includes(k)
          )
          .map((k) => renderBodyWidget(k))}
      </div>

      {layoutData?.widgets && (
        <DashboardLayoutDialog
          open={layoutOpen}
          onOpenChange={setLayoutOpen}
          currentLayout={layoutData.widgets}
          onSave={async (w) => {
            await saveMutation.mutateAsync(w);
          }}
          onReset={async () => {
            await resetMutation.mutateAsync();
          }}
        />
      )}
    </div>
  );
};
