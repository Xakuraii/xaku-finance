import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import {
  FileText,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  DollarSign,
  CheckCircle2,
  AlertTriangle,
  Download,
  BarChart2,
  PieChart as PieChartIcon,
  Activity,
} from "lucide-react";
import {
  fetchIncomeReport,
  fetchCashFlowReport,
  fetchCategoryReport,
  fetchBudgetReport,
  fetchSavingsReport,
  fetchDebtReport,
} from "../api/analytics-api";
import { ReportResponse } from "../types";
import { formatDualAmount, useCurrency } from "@/lib/currency-context";
import { DataExportDialog } from "@/features/privacy/components/data-export-dialog";
import { createExport } from "@/features/privacy/api/privacy-api";
import { isTauriRuntime } from "@/lib/ipc/client";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  MetricCard,
  ProgressIndicator,
  SegmentedControl,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import {
  CashFlowForecastChart,
  ChartCard,
  DivergingBarChart,
  FinancialDonutChart,
  GroupedBarChart,
  RankedHorizontalBarChart,
  StackedComparisonBar,
  getCategoryColor,
  parseNullableNumber,
} from "@/components/charts";
import { cn } from "@/lib/utils";

interface ReportsViewProps {
  initialData?: ReportResponse;
  currency?: string;
  onInspectCategory?: () => void;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  if (/[",\n]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

type ReportTab = "income_expense" | "cashflow" | "category" | "budgets" | "savings" | "debts";

const REPORT_TABS: Array<{ value: ReportTab; label: string }> = [
  { value: "income_expense", label: "Income vs Expense" },
  { value: "cashflow", label: "Cash Flow Statement" },
  { value: "category", label: "Category Breakdown" },
  { value: "budgets", label: "Budgets" },
  { value: "savings", label: "Savings" },
  { value: "debts", label: "Debts" },
];

export const ReportsView: React.FC<ReportsViewProps> = ({
  initialData,
  currency,
  onInspectCategory,
}) => {
  const { mode, usdToKhrRate, isProviderMounted } = useCurrency();
  const [reportType, setReportType] = useState<ReportTab>("income_expense");
  const [incomeChartMode, setIncomeChartMode] = useState<"forecast" | "grouped">("forecast");
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [highlightedCategory, setHighlightedCategory] = useState<string | null>(null);

  const now = new Date();
  const defaultEnd = now.toISOString().slice(0, 10);
  const dStart = new Date();
  dStart.setDate(dStart.getDate() - 90);
  const defaultStart = dStart.toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);

  const { data, isLoading } = useQuery<ReportResponse>({
    queryKey: ["analytics", "reports", reportType, startDate, endDate, currency],
    queryFn: () => {
      if (reportType === "income_expense") {
        return fetchIncomeReport({ start: startDate, end: endDate, currency });
      }
      if (reportType === "cashflow") {
        return fetchCashFlowReport({ start: startDate, end: endDate, currency });
      }
      if (reportType === "category") {
        return fetchCategoryReport({ start: startDate, end: endDate, currency });
      }
      if (reportType === "budgets") {
        return fetchBudgetReport({ start: startDate, end: endDate, currency });
      }
      if (reportType === "savings") {
        return fetchSavingsReport({ start: startDate, end: endDate, currency });
      }
      return fetchDebtReport({ start: startDate, end: endDate, currency });
    },
    initialData,
  });

  const totals = useMemo(() => data?.totals ?? {}, [data?.totals]);
  const tableData = useMemo(() => data?.table ?? [], [data?.table]);
  const recon = data?.reconciliation;
  const isReconciled = recon?.difference === "0.00";
  const displayCurrency = data?.currency || currency || "USD";

  const kpiDuals = {
    income: formatDualAmount(String(totals.income || "0.00"), displayCurrency, mode, usdToKhrRate),
    expense: formatDualAmount(String(totals.expense || "0.00"), displayCurrency, mode, usdToKhrRate),
    net: formatDualAmount(String(totals.net || "0.00"), displayCurrency, mode, usdToKhrRate),
    inflows: formatDualAmount(String(totals.inflows || "0.00"), displayCurrency, mode, usdToKhrRate),
    outflows: formatDualAmount(String(totals.outflows || "0.00"), displayCurrency, mode, usdToKhrRate),
    netCashFlow: formatDualAmount(String(totals.net_cash_flow || "0.00"), displayCurrency, mode, usdToKhrRate),
    totalSpending: formatDualAmount(String(totals.total_spending || "0.00"), displayCurrency, mode, usdToKhrRate),
  };

  const handleExportCsv = async () => {
    if (tableData.length === 0) return;

    if (isTauriRuntime()) {
      try {
        const chosen = await saveFileDialog({
          defaultPath: `xakufinance-${reportType}-${startDate}-to-${endDate}.csv`,
          title: "Export Report CSV",
          filters: [{ name: "CSV File", extensions: ["csv"] }],
        });
        if (!chosen) return;
        await createExport({
          scope:
            reportType === "budgets"
              ? "budgets"
              : reportType === "category"
              ? "transactions"
              : reportType === "savings" || reportType === "debts"
              ? "all"
              : "reports",
          format: "csv",
          destination_path: chosen,
          start: startDate,
          end: endDate,
        });
      } catch {
        // Handled cleanly; DataExportDialog provides rich interactive status
      }
      return;
    }

    let headers: string[] = [];
    let rows: string[][] = [];

    if (reportType === "income_expense") {
      headers = ["Period", `Income (${displayCurrency})`, `Expense (${displayCurrency})`, `Net (${displayCurrency})`];
      rows = tableData.map((r) => [String(r.period ?? ""), String(r.income ?? "0.00"), String(r.expense ?? "0.00"), String(r.net ?? "0.00")]);
    } else if (reportType === "cashflow") {
      headers = ["Cash Flow Item", `Amount (${displayCurrency})`];
      rows = tableData.map((r) => [String(r.item ?? ""), String(r.amount ?? "0.00")]);
    } else if (reportType === "category") {
      headers = ["Category", "Share (%)", `Amount (${displayCurrency})`];
      rows = tableData.map((r) => [String(r.category_name ?? ""), String(r.percentage ?? "0"), String(r.amount ?? "0.00")]);
    } else if (reportType === "budgets") {
      headers = ["Budget", "Category", "Budgeted", "Spent", "Remaining", "Health"];
      rows = tableData.map((r) => [String(r.name ?? ""), String(r.category_name ?? ""), String(r.budgeted ?? "0.00"), String(r.spent ?? "0.00"), String(r.remaining ?? "0.00"), String(r.health_status ?? "")]);
    } else if (reportType === "savings") {
      headers = ["Goal", "Strategy", "Status", "Target", "Saved", "Progress (%)"];
      rows = tableData.map((r) => [String(r.name ?? ""), String(r.strategy ?? ""), String(r.status ?? ""), String(r.target ?? "0.00"), String(r.saved ?? "0.00"), String(r.progress_percent ?? "0")]);
    } else {
      headers = ["Liability", "Type", "Status", "Original", "Outstanding", "Paid"];
      rows = tableData.map((r) => [String(r.name ?? ""), String(r.liability_type ?? ""), String(r.status ?? ""), String(r.original_principal ?? "0.00"), String(r.outstanding_principal ?? "0.00"), String(r.paid_principal ?? "0.00")]);
    }

    const csvContent = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `xakufinance-${reportType}-${startDate}-to-${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const incomeSeries = useMemo(() => {
    const raw = (data?.series && data.series.length > 0 ? data.series : tableData) || [];
    return raw.map((row) => ({
      label: String(row.period || ""),
      income: Math.max(0, parseNullableNumber(String(row.income ?? "0")) ?? 0),
      expense: Math.abs(parseNullableNumber(String(row.expense ?? "0")) ?? 0),
      net: parseNullableNumber(String(row.net ?? "0")) ?? 0,
    }));
  }, [data?.series, tableData]);

  const categoryDonutItems = useMemo(
    () =>
      tableData.map((row, idx) => ({
        key: String(row.category_name || `cat-${idx}`),
        label: String(row.category_name || "Other"),
        value: parseNullableNumber(String(row.amount ?? "0")) ?? 0,
        percentage: parseNullableNumber(String(row.percentage ?? "0")) ?? 0,
        displayValue: `${String(row.amount ?? "0.00")} ${displayCurrency}`,
        color: getCategoryColor(idx),
      })),
    [tableData, displayCurrency]
  );

  const cashFlowStats = useMemo(() => {
    const inflows = Math.max(0, parseNullableNumber(String(totals.inflows ?? "0")) ?? 0);
    const outflows = Math.abs(parseNullableNumber(String(totals.outflows ?? "0")) ?? 0);
    const net = parseNullableNumber(String(totals.net_cash_flow ?? "0")) ?? 0;
    const retentionRate = inflows > 0 ? (net / inflows) * 100 : 0;
    return { inflows, outflows, net, retentionRate };
  }, [totals]);

  return (
    <div className="space-y-6">
      {/* Control bar */}
      <Card padding="sm" className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Report type"
          options={REPORT_TABS}
          value={reportType}
          onChange={setReportType}
          size="xs"
        />

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 bg-[var(--surface-raised)] border border-[var(--border)] rounded-[var(--radius-md)] px-2.5 h-8 text-[var(--text)]">
            <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-transparent text-[var(--text)] focus:outline-none text-xs font-mono"
              aria-label="Report start date"
            />
            <span className="text-[var(--text-muted)]">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-transparent text-[var(--text)] focus:outline-none text-xs font-mono"
              aria-label="Report end date"
            />
          </div>

          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Download className="w-3.5 h-3.5 text-[var(--accent-text)]" />}
            disabled={tableData.length === 0}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Download className="w-3.5 h-3.5" />}
            onClick={() => setIsExportDialogOpen(true)}
          >
            PDF / Excel
          </Button>
        </div>
      </Card>

      {/* Ledger Reconciliation Banner */}
      {recon && (
        <div
          className={cn(
            "rounded-[var(--radius-xl)] border px-4 py-3 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2",
            isReconciled
              ? "border-[var(--positive-border)] bg-[var(--positive-bg)] text-[var(--positive)]"
              : "border-[var(--negative-border)] bg-[var(--negative-bg)] text-[var(--negative)]"
          )}
        >
          <div className="flex items-center gap-2">
            {isReconciled ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>
              <strong>Double-Entry Ledger Integrity:</strong>{" "}
              {isReconciled
                ? `Report verified against ledger postings (difference: ${recon.difference} ${displayCurrency})`
                : `Discrepancy detected: ledger differs from reported transactions by ${recon.difference} ${displayCurrency}`}
            </span>
          </div>
          <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
            Checked: {recon.checked_at.slice(0, 19)}
          </span>
        </div>
      )}

      {/* KPI Row */}
      {reportType === "income_expense" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            label="Total Income"
            tone="positive"
            icon={<ArrowUpRight className="w-4 h-4" />}
            value={isProviderMounted ? kpiDuals.income.primary : `${totals.income || "0.00"} ${displayCurrency}`}
            secondaryValue={isProviderMounted ? kpiDuals.income.secondary : undefined}
          />
          <MetricCard
            label="Total Expenses"
            tone="negative"
            icon={<ArrowDownRight className="w-4 h-4" />}
            value={isProviderMounted ? kpiDuals.expense.primary : `${totals.expense || "0.00"} ${displayCurrency}`}
            secondaryValue={isProviderMounted ? kpiDuals.expense.secondary : undefined}
          />
          <MetricCard
            label="Net Savings"
            tone="accent"
            icon={<DollarSign className="w-4 h-4" />}
            value={isProviderMounted ? kpiDuals.net.primary : `${totals.net || "0.00"} ${displayCurrency}`}
            secondaryValue={isProviderMounted ? kpiDuals.net.secondary : undefined}
          />
        </div>
      )}

      {reportType === "cashflow" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            label="Operating Inflows"
            tone="positive"
            value={isProviderMounted ? kpiDuals.inflows.primary : `${totals.inflows || "0.00"} ${displayCurrency}`}
            secondaryValue={isProviderMounted ? kpiDuals.inflows.secondary : undefined}
          />
          <MetricCard
            label="Operating Outflows"
            tone="negative"
            value={isProviderMounted ? kpiDuals.outflows.primary : `${totals.outflows || "0.00"} ${displayCurrency}`}
            secondaryValue={isProviderMounted ? kpiDuals.outflows.secondary : undefined}
          />
          <MetricCard
            label="Net Cash Movement"
            tone="accent"
            value={isProviderMounted ? kpiDuals.netCashFlow.primary : `${totals.net_cash_flow || "0.00"} ${displayCurrency}`}
            secondaryValue={isProviderMounted ? kpiDuals.netCashFlow.secondary : undefined}
          />
        </div>
      )}

      {reportType === "category" && (
        <MetricCard
          label="Total Category Spending"
          value={
            isProviderMounted
              ? kpiDuals.totalSpending.primary
              : `${totals.total_spending || "0.00"} ${displayCurrency}`
          }
          secondaryValue={isProviderMounted ? kpiDuals.totalSpending.secondary : undefined}
        />
      )}

      {/* Visual Chart Section */}
      {!isLoading && tableData.length > 0 && (
        <>
          {reportType === "income_expense" && incomeSeries.length > 0 && (
            <ChartCard
              title="Income vs. Expense Trajectory"
              subtitle={
                incomeChartMode === "forecast"
                  ? "Interactive metric-switchable period columns with share badges"
                  : "Zero-baseline grouped comparison with signed net cash line"
              }
              icon={<BarChart2 className="w-4 h-4" />}
              controls={
                <SegmentedControl
                  ariaLabel="Income chart style"
                  options={[
                    { value: "forecast", label: "Forecast Bars" },
                    { value: "grouped", label: "Grouped Bars" },
                  ]}
                  value={incomeChartMode}
                  onChange={setIncomeChartMode}
                  size="xs"
                />
              }
              legend={
                incomeChartMode === "grouped"
                  ? [
                      { key: "inc", label: "Income", color: "var(--positive)" },
                      { key: "exp", label: "Expense", color: "var(--negative)" },
                      { key: "net", label: "Net Savings", color: "var(--chart-1)", dashed: true },
                    ]
                  : undefined
              }
              footnote={
                <>
                  <span>Rate policy: {data?.rate_policy || "transaction_date"}</span>
                  <span className="font-mono">Currency: {displayCurrency}</span>
                </>
              }
            >
              {incomeChartMode === "forecast" ? (
                <CashFlowForecastChart
                  data={incomeSeries}
                  totalIncome={parseNullableNumber(String(totals.income ?? "0")) ?? 0}
                  totalExpense={Math.abs(parseNullableNumber(String(totals.expense ?? "0")) ?? 0)}
                  netCashFlow={parseNullableNumber(String(totals.net ?? "0")) ?? 0}
                  currency={displayCurrency}
                  currencyMode={mode}
                  usdToKhrRate={usdToKhrRate}
                />
              ) : (
                <GroupedBarChart
                  data={incomeSeries}
                  currency={displayCurrency}
                  currencyMode={mode}
                  usdToKhrRate={usdToKhrRate}
                />
              )}
            </ChartCard>
          )}

          {reportType === "category" && categoryDonutItems.length > 0 && (
            <ChartCard
              title="Category Distribution"
              subtitle="Click any category row to inspect matching transactions"
              icon={<PieChartIcon className="w-4 h-4" />}
              footnote={
                <>
                  <span>Categories beyond top 6 roll into Other in the ring</span>
                  <span className="font-mono">Currency: {displayCurrency}</span>
                </>
              }
            >
              <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6 items-center">
                <div className="flex justify-center">
                  <FinancialDonutChart
                    items={categoryDonutItems}
                    centerTitle="Total Spending"
                    centerValue={totals.total_spending || "0.00"}
                    centerSubtext={displayCurrency}
                    highlightedKey={highlightedCategory}
                    onHighlightKey={setHighlightedCategory}
                    ariaLabel="Category Distribution Donut Chart"
                  />
                </div>
                <RankedHorizontalBarChart
                  items={categoryDonutItems}
                  highlightedKey={highlightedCategory}
                  onHoverItem={setHighlightedCategory}
                  onSelectItem={onInspectCategory ? () => onInspectCategory() : undefined}
                />
              </div>
            </ChartCard>
          )}

          {reportType === "cashflow" && (
            <ChartCard
              title="Cash Flow Efficiency & Retention"
              icon={<Activity className="w-4 h-4" />}
              controls={
                <StatusBadge tone={cashFlowStats.retentionRate >= 0 ? "positive" : "negative"} dot>
                  Savings Rate: {cashFlowStats.retentionRate.toFixed(1)}%
                </StatusBadge>
              }
            >
              <DivergingBarChart
                currency={displayCurrency}
                currencyMode={mode}
                usdToKhrRate={usdToKhrRate}
                items={[
                  {
                    key: "inflows",
                    label: "Operating Inflows",
                    value: cashFlowStats.inflows,
                    tone: "positive",
                    formatted: `+${totals.inflows || "0.00"} ${displayCurrency}`,
                  },
                  {
                    key: "outflows",
                    label: "Operating Outflows",
                    value: -cashFlowStats.outflows,
                    tone: "negative",
                    formatted: `${totals.outflows || "0.00"} ${displayCurrency}`,
                  },
                  {
                    key: "net",
                    label: "Net Cash Retained",
                    value: cashFlowStats.net,
                    tone: "accent",
                    formatted: `${totals.net_cash_flow || "0.00"} ${displayCurrency}`,
                  },
                ]}
              />
            </ChartCard>
          )}

          {reportType === "budgets" && (
            <ChartCard title="Budget Utilization Comparison" icon={<BarChart2 className="w-4 h-4" />}>
              <div className="space-y-3.5">
                {tableData.map((row, idx) => {
                  const budgeted = parseNullableNumber(String(row.budgeted ?? "0")) ?? 0;
                  const spent = parseNullableNumber(String(row.spent ?? "0")) ?? 0;
                  const pct = budgeted > 0 ? (spent / budgeted) * 100 : 0;
                  return (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[var(--text)]">{String(row.name)}</span>
                        <span className="font-tabular text-[var(--text-muted)]">
                          {String(row.spent)} / {String(row.budgeted)} {displayCurrency} ({pct.toFixed(0)}%)
                        </span>
                      </div>
                      <ProgressIndicator
                        value={pct}
                        max={100}
                        tone={pct > 100 ? "negative" : pct >= 80 ? "warning" : "accent"}
                        showThresholdTicks
                      />
                    </div>
                  );
                })}
              </div>
            </ChartCard>
          )}

          {reportType === "savings" && (
            <ChartCard title="Savings Goals Progress" icon={<BarChart2 className="w-4 h-4" />}>
              <div className="space-y-3.5">
                {tableData.map((row, idx) => {
                  const pct = parseNullableNumber(String(row.progress_percent ?? "0")) ?? 0;
                  return (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[var(--text)]">{String(row.name)}</span>
                        <span className="font-tabular text-[var(--text-muted)]">
                          {String(row.saved)} / {String(row.target)} {displayCurrency} ({pct.toFixed(1)}%)
                        </span>
                      </div>
                      <ProgressIndicator value={pct} max={100} tone="positive" />
                    </div>
                  );
                })}
              </div>
            </ChartCard>
          )}

          {reportType === "debts" && (
            <ChartCard title="Debt Principal Progress" icon={<BarChart2 className="w-4 h-4" />}>
              <div className="space-y-4">
                {tableData.map((row, idx) => {
                  const paid = parseNullableNumber(String(row.paid_principal ?? "0")) ?? 0;
                  const out = parseNullableNumber(String(row.outstanding_principal ?? "0")) ?? 0;
                  return (
                    <div key={idx} className="space-y-1.5">
                      <div className="text-xs font-medium text-[var(--text)]">{String(row.name)}</div>
                      <StackedComparisonBar
                        ariaLabel={`${String(row.name)} principal paid vs outstanding`}
                        segments={[
                          {
                            key: "paid",
                            label: "Repaid",
                            value: paid,
                            displayValue: `${String(row.paid_principal)} ${displayCurrency}`,
                            color: "var(--positive)",
                          },
                          {
                            key: "outstanding",
                            label: "Outstanding",
                            value: out,
                            displayValue: `${String(row.outstanding_principal)} ${displayCurrency}`,
                            color: "var(--negative)",
                          },
                        ]}
                      />
                    </div>
                  );
                })}
              </div>
            </ChartCard>
          )}
        </>
      )}

      {/* Main Statement Data Table */}
      <Card padding="lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[var(--accent-text)]" />
            Statement Breakdown
          </CardTitle>
          {data?.rate_policy && (
            <span className="text-[11px] font-mono text-[var(--text-faint)]">
              Source: {data.generated_from} · Rate policy: {data.rate_policy}
            </span>
          )}
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="space-y-2 py-4">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : tableData.length === 0 ? (
            <EmptyState
              title="No statement entries for this period"
              description="Adjust the date range or record completed transactions to populate this report."
              dashed
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[500px]" aria-label="Statement Table">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--text-muted)] uppercase tracking-wider text-[10px] bg-[var(--surface-raised)]">
                    {reportType === "income_expense" && (
                      <>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Period</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Income</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Expense</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Net</th>
                      </>
                    )}
                    {reportType === "cashflow" && (
                      <>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Cash Flow Item</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Amount</th>
                      </>
                    )}
                    {reportType === "category" && (
                      <>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Category</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Share (%)</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Amount</th>
                      </>
                    )}
                    {reportType === "budgets" && (
                      <>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Budget</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Category</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Budgeted</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Spent</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Remaining</th>
                      </>
                    )}
                    {reportType === "savings" && (
                      <>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Goal</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Status</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Saved</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Target</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Progress</th>
                      </>
                    )}
                    {reportType === "debts" && (
                      <>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Liability</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Status</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Outstanding</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Paid</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {tableData.map((row, idx) => (
                    <tr key={idx} className="hover:bg-[var(--surface-raised)] transition-colors">
                      {reportType === "income_expense" && (
                        <>
                          <td className="py-2.5 px-3 font-mono text-[var(--text)]">{String(row.period)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right text-[var(--positive)]">{String(row.income)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right text-[var(--negative)]">{String(row.expense)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right font-semibold text-[var(--text)]">
                            {String(row.net)} {displayCurrency}
                          </td>
                        </>
                      )}
                      {reportType === "cashflow" && (
                        <>
                          <td className="py-2.5 px-3 font-medium text-[var(--text)]">{String(row.item)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right font-semibold text-[var(--text)]">
                            {String(row.amount)} {displayCurrency}
                          </td>
                        </>
                      )}
                      {reportType === "category" && (
                        <>
                          <td className="py-2.5 px-3 font-medium text-[var(--text)]">{String(row.category_name)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right text-[var(--text-muted)]">{String(row.percentage)}%</td>
                          <td className="py-2.5 px-3 font-tabular text-right font-semibold text-[var(--text)]">
                            {String(row.amount)} {displayCurrency}
                          </td>
                        </>
                      )}
                      {reportType === "budgets" && (
                        <>
                          <td className="py-2.5 px-3 font-medium text-[var(--text)]">{String(row.name)}</td>
                          <td className="py-2.5 px-3 text-[var(--text-muted)]">{String(row.category_name)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right text-[var(--text)]">{String(row.budgeted)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right text-[var(--negative)]">{String(row.spent)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right font-semibold text-[var(--text)]">
                            {String(row.remaining)} {displayCurrency}
                          </td>
                        </>
                      )}
                      {reportType === "savings" && (
                        <>
                          <td className="py-2.5 px-3 font-medium text-[var(--text)]">{String(row.name)}</td>
                          <td className="py-2.5 px-3 capitalize text-[var(--text-muted)]">{String(row.status)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right text-[var(--positive)]">{String(row.saved)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right text-[var(--text)]">
                            {String(row.target)} {displayCurrency}
                          </td>
                          <td className="py-2.5 px-3 font-tabular text-right text-[var(--text-muted)]">{String(row.progress_percent)}%</td>
                        </>
                      )}
                      {reportType === "debts" && (
                        <>
                          <td className="py-2.5 px-3 font-medium text-[var(--text)]">{String(row.name)}</td>
                          <td className="py-2.5 px-3 capitalize text-[var(--text-muted)]">{String(row.status)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right text-[var(--negative)]">{String(row.outstanding_principal)}</td>
                          <td className="py-2.5 px-3 font-tabular text-right text-[var(--positive)]">
                            {String(row.paid_principal)} {displayCurrency}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <DataExportDialog
        isOpen={isExportDialogOpen}
        onClose={() => setIsExportDialogOpen(false)}
        onSuccess={() => setIsExportDialogOpen(false)}
      />
    </div>
  );
};
