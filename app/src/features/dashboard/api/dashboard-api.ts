import { ipcInvoke } from "@/lib/ipc/client";

export interface WidgetLayoutItem {
  key: string;
  title: string;
  enabled: boolean;
}

export interface DashboardBalanceItem {
  currency: string;
  total: string;
  total_minor?: number;
}

export interface DashboardMoneyBucket {
  usd: string;
  usd_minor: number;
  khr: string;
  khr_minor: number;
  accounts_count: number;
}

export interface DashboardMoneyBreakdown {
  bank_phone: DashboardMoneyBucket;
  bank_card: DashboardMoneyBucket;
  bank_total: DashboardMoneyBucket;
  cash_manual: DashboardMoneyBucket;
  other: DashboardMoneyBucket;
}

export interface DashboardConvertedTotal {
  amount: string;
  currency: string;
  rate_policy: string;
  conversion_unavailable?: boolean;
  rates_used: Array<{ pair: string; rate: string; date: string }>;
}

export interface DashboardResponse {
  period: {
    start: string;
    end: string;
    timezone: string;
  };
  widget_order: string[];
  currency: string;
  balances?: DashboardBalanceItem[];
  money_breakdown?: DashboardMoneyBreakdown;
  converted_total?: DashboardConvertedTotal;
  net_worth?: {
    amount: string;
    currency: string;
    assets: string;
    liabilities: string;
    conversion_unavailable?: boolean;
    change?: {
      amount: string;
      direction: string;
      percent?: number;
      since?: string;
    } | null;
    breakdown: {
      assets: Array<{ name: string; amount: string; currency: string }>;
      liabilities: Array<{ name: string; amount: string; currency: string }>;
    };
  };
  safe_to_spend?: {
    display: string;
    raw: string;
    is_negative: boolean;
    currency: string;
    components: {
      spendable_cash: string;
      pending_outflows: string;
      reserved_obligations: string;
      planned_savings: string;
    };
    notes?: string[];
  };
  daily_allowance?: {
    allowance: string;
    remaining_days: number;
    flexible_remaining: string;
    currency: string;
    state: "ok" | "over_budget" | "period_ended";
    explanation: string;
  };
  cash_flow?: {
    inflows?: string;
    outflows?: string;
    net_cash_flow?: string;
    table?: Array<{ item: string; amount: string }>;
  };
  budget_overview?: {
    state: string;
    reason?: string;
    items: Array<{
      id: string;
      name: string;
      category_name: string | null;
      spent: string;
      base: string;
      remaining: string;
      percent_used: number;
      is_over_budget: boolean;
      currency: string;
    }>;
  };
  savings_progress?: {
    state: string;
    reason?: string;
    items: Array<{
      id: string;
      name: string;
      target: string;
      contributed: string;
      progress_percent: number;
      target_date: string | null;
      currency: string;
    }>;
  };
  recent_transactions?: {
    state: string;
    reason?: string;
    items: Array<{
      id: string;
      title: string;
      amount: string;
      amount_minor?: number;
      transaction_type?: string;
      currency: string;
      account_name: string | null;
      category_name: string | null;
      occurred_on: string;
      status: string;
    }>;
  };
  spending_by_category?: {
    state: string;
    reason?: string;
    categories: Array<{
      category_name: string;
      amount: string;
      percentage: number;
    }>;
    total_spending?: string;
  };
}

export async function fetchDashboard(params?: {
  period?: string;
  start?: string;
  end?: string;
  currency?: string;
  as_of?: string;
}): Promise<DashboardResponse> {
  return ipcInvoke<DashboardResponse>("get_dashboard", { params: params ?? {} });
}

export async function fetchDashboardLayout(): Promise<{ widgets: WidgetLayoutItem[] }> {
  const widgets = await ipcInvoke<WidgetLayoutItem[]>("get_dashboard_layout");
  return { widgets };
}

export async function saveDashboardLayout(
  widgets: WidgetLayoutItem[]
): Promise<{ widgets: WidgetLayoutItem[] }> {
  const saved = await ipcInvoke<WidgetLayoutItem[]>("save_dashboard_layout", { widgets });
  return { widgets: saved };
}

export async function resetDashboardLayout(): Promise<{ widgets: WidgetLayoutItem[] }> {
  const reset = await ipcInvoke<WidgetLayoutItem[]>("reset_dashboard_layout");
  return { widgets: reset };
}
