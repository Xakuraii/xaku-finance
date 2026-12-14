import { ipcInvoke } from "@/lib/ipc/client";
import {
  DailyAllowanceResponse,
  NetWorthHistoryResponse,
  NetWorthResponse,
  RecurringObligation,
  ReportResponse,
  SafeToSpendResponse,
  TagAnalyticsResponse,
} from "../types";

export interface AnalyticsFilterParams {
  from?: string;
  to?: string;
  currency?: string;
}

export interface FinancialInsight {
  id: string;
  category: string;
  severity: "info" | "warning" | "critical";
  title: string;
  summary: string;
  metric_label: string;
  metric_value: string;
  action_route: string;
  generated_at: string;
}

interface RawRustTagItem {
  tag?: string;
  tag_name?: string;
  amount_minor?: number;
  total_minor?: number;
  amount?: string;
  total?: string;
  count?: number;
  transaction_count?: number;
  percentage?: number;
}

interface RawRustNecessityItem {
  necessity: "essential" | "important" | "lifestyle" | "unplanned";
  amount_minor?: number;
  total_minor?: number;
  amount?: string;
  total?: string;
  count?: number;
  transaction_count?: number;
  percentage?: number;
}

interface RawTagAnalyticsResponse {
  currency?: string;
  total_expense_minor?: number;
  total_expense?: string;
  by_tag?: RawRustTagItem[];
  by_necessity?: RawRustNecessityItem[];
}

function calcSharePercent(partMinor: number, totalMinor: number, explicitPct?: number): number {
  if (typeof explicitPct === "number" && Number.isFinite(explicitPct)) {
    return explicitPct;
  }
  if (totalMinor <= 0 || partMinor <= 0) {
    return 0;
  }
  return Math.round(((partMinor / totalMinor) * 100) * 10) / 10;
}

export async function fetchTagAnalytics(
  params?: AnalyticsFilterParams
): Promise<TagAnalyticsResponse> {
  const raw = await ipcInvoke<RawTagAnalyticsResponse>("get_tag_analytics", {
    from: params?.from ?? null,
    to: params?.to ?? null,
    currency: params?.currency ?? null,
  });

  const totalMinor = raw?.total_expense_minor ?? 0;

  return {
    currency: raw?.currency || params?.currency || "USD",
    total_expense_minor: totalMinor,
    total_expense: raw?.total_expense || "0.00",
    by_tag: (raw?.by_tag ?? []).map((item) => {
      const amountMinor = item.amount_minor ?? item.total_minor ?? 0;
      return {
        tag: item.tag ?? item.tag_name ?? "Untagged",
        amount_minor: amountMinor,
        amount: item.amount ?? item.total ?? "0.00",
        count: item.count ?? item.transaction_count ?? 0,
        percentage: calcSharePercent(amountMinor, totalMinor, item.percentage),
      };
    }),
    by_necessity: (raw?.by_necessity ?? []).map((item) => {
      const amountMinor = item.amount_minor ?? item.total_minor ?? 0;
      return {
        necessity: item.necessity,
        amount_minor: amountMinor,
        amount: item.amount ?? item.total ?? "0.00",
        count: item.count ?? item.transaction_count ?? 0,
        percentage: calcSharePercent(amountMinor, totalMinor, item.percentage),
      };
    }),
  };
}

export async function fetchNetWorth(params?: {
  as_of?: string;
  currency?: string;
}): Promise<NetWorthResponse> {
  return ipcInvoke<NetWorthResponse>("get_net_worth", {
    currency: params?.currency ?? null,
    asOf: params?.as_of ?? null,
  });
}

export async function fetchNetWorthHistory(params?: {
  from?: string;
  to?: string;
  granularity?: "month" | "week" | "day";
  currency?: string;
}): Promise<NetWorthHistoryResponse> {
  return ipcInvoke<NetWorthHistoryResponse>("get_net_worth_history", {
    currency: params?.currency ?? null,
    from: params?.from ?? null,
    to: params?.to ?? null,
    granularity: params?.granularity ?? null,
  });
}

export async function fetchSafeToSpend(params?: {
  horizon?: string;
  horizon_days?: number;
  currency?: string;
}): Promise<SafeToSpendResponse> {
  return ipcInvoke<SafeToSpendResponse>("get_safe_to_spend", {
    currency: params?.currency ?? null,
    horizonDays: params?.horizon_days ?? null,
  });
}

export async function fetchDailyAllowance(params?: {
  period?: string;
  currency?: string;
}): Promise<DailyAllowanceResponse> {
  return ipcInvoke<DailyAllowanceResponse>("get_daily_allowance", {
    currency: params?.currency ?? null,
    periodKind: params?.period ?? null,
  });
}

export async function fetchRecurringObligations(
  includeInactive = false
): Promise<RecurringObligation[]> {
  return ipcInvoke<RecurringObligation[]>("list_recurring_obligations", { includeInactive });
}

export async function createRecurringObligation(
  payload: Partial<RecurringObligation> & {
    name: string;
    amount: string;
    next_due_date: string;
    currency_code?: string;
  }
): Promise<RecurringObligation> {
  return ipcInvoke<RecurringObligation>("create_recurring_obligation", {
    input: {
      name: payload.name,
      kind: payload.kind ?? "bill",
      amount: payload.amount,
      currency_code: payload.currency_code ?? "USD",
      account: payload.account ?? null,
      category: payload.category ?? null,
      cadence: payload.cadence ?? "monthly",
      next_due_date: payload.next_due_date,
      is_reserved: payload.is_reserved,
      auto_post: payload.auto_post ?? false,
      notes: payload.notes ?? null,
    },
  });
}

export async function updateRecurringObligation(
  id: string,
  payload: {
    name?: string;
    amount?: string;
    cadence?: string;
    next_due_date?: string;
    is_reserved?: boolean;
    is_active?: boolean;
  }
): Promise<RecurringObligation> {
  return ipcInvoke<RecurringObligation>("update_recurring_obligation", {
    id,
    input: payload,
  });
}

export async function deleteRecurringObligation(id: string): Promise<void> {
  await ipcInvoke<void>("delete_recurring_obligation", { id });
}

/**
 * Fetches paired income/expense period summary via cashflow report engine, mapping keys
 * seamlessly for existing `ReportsView` charts & tables.
 */
export async function fetchIncomeReport(params?: {
  start?: string;
  end?: string;
  currency?: string;
}): Promise<ReportResponse> {
  const cf = await ipcInvoke<ReportResponse>("get_cash_flow_report", {
    params: params ?? {},
  });
  return {
    ...cf,
    totals: {
      ...cf.totals,
      income: cf.totals.inflows ?? "0.00",
      expense: cf.totals.outflows ?? "0.00",
      net: cf.totals.net_cash_flow ?? "0.00",
    },
    series: (cf.series || []).map((row) => ({
      ...row,
      period: row.date ?? row.period ?? "",
      income: row.inflow ?? row.income ?? "0.00",
      expense: row.outflow ?? row.expense ?? "0.00",
      net: row.net ?? "0.00",
    })),
    table: (cf.table || []).map((row) => ({
      ...row,
      period: row.period ?? row.date ?? "",
      income: row.inflow ?? row.income ?? "0.00",
      expense: row.outflow ?? row.expense ?? "0.00",
      net: row.net_cash_flow ?? row.net ?? "0.00",
    })),
  };
}

export async function fetchCashFlowReport(params?: {
  start?: string;
  end?: string;
  currency?: string;
}): Promise<ReportResponse> {
  const cf = await ipcInvoke<ReportResponse>("get_cash_flow_report", {
    params: params ?? {},
  });
  return {
    ...cf,
    table: [
      { item: "Total Inflows", amount: cf.totals.inflows ?? "0.00" },
      { item: "Total Outflows", amount: cf.totals.outflows ?? "0.00" },
      { item: "Net Cash Flow", amount: cf.totals.net_cash_flow ?? "0.00" },
    ],
  };
}

export async function fetchCategoryReport(params?: {
  start?: string;
  end?: string;
  currency?: string;
  kind?: "expense" | "income";
}): Promise<ReportResponse> {
  const rep = await ipcInvoke<ReportResponse>("get_category_report", {
    params: params ?? {},
  });
  return {
    ...rep,
    totals: {
      ...rep.totals,
      total_spending: rep.totals.total ?? "0.00",
    },
  };
}

export async function fetchPureIncomeReport(params?: {
  start?: string;
  end?: string;
  currency?: string;
}): Promise<ReportResponse> {
  return ipcInvoke<ReportResponse>("get_income_report", { params: params ?? {} });
}

export async function fetchExpenseReport(params?: {
  start?: string;
  end?: string;
  currency?: string;
}): Promise<ReportResponse> {
  return ipcInvoke<ReportResponse>("get_expense_report", { params: params ?? {} });
}

export async function fetchTrendsReport(params?: {
  start?: string;
  end?: string;
  currency?: string;
}): Promise<ReportResponse> {
  return ipcInvoke<ReportResponse>("get_trends_report", { params: params ?? {} });
}

export async function fetchBudgetReport(params?: {
  start?: string;
  end?: string;
  currency?: string;
}): Promise<ReportResponse> {
  return ipcInvoke<ReportResponse>("get_budget_report", { params: params ?? {} });
}

export async function fetchSavingsReport(params?: {
  start?: string;
  end?: string;
  currency?: string;
}): Promise<ReportResponse> {
  return ipcInvoke<ReportResponse>("get_savings_report", { params: params ?? {} });
}

export async function fetchDebtReport(params?: {
  start?: string;
  end?: string;
  currency?: string;
}): Promise<ReportResponse> {
  return ipcInvoke<ReportResponse>("get_debt_report", { params: params ?? {} });
}

export async function fetchInsights(): Promise<FinancialInsight[]> {
  return ipcInvoke<FinancialInsight[]>("get_insights");
}
