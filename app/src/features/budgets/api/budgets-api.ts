import { ipcInvoke } from "@/lib/ipc/client";
import {
  Budget,
  BudgetOverview,
  BudgetPeriod,
  CreateBudgetPayload,
  CreateFinancialPeriodPayload,
  FinancialPeriod,
  UpdateBudgetPayload,
} from "../types";

export async function fetchFinancialPeriods(): Promise<FinancialPeriod[]> {
  return ipcInvoke<FinancialPeriod[]>("list_financial_periods");
}

export async function createFinancialPeriod(
  payload: CreateFinancialPeriodPayload
): Promise<FinancialPeriod> {
  return ipcInvoke<FinancialPeriod>("create_financial_period", { input: payload });
}

export async function fetchBudgets(includeArchived: boolean | unknown = false): Promise<Budget[]> {
  return ipcInvoke<Budget[]>("list_budgets", {
    includeArchived: typeof includeArchived === "boolean" ? includeArchived : false,
  });
}

export async function fetchBudgetOverview(currency?: string): Promise<BudgetOverview> {
  return ipcInvoke<BudgetOverview>("get_budget_overview", { currency: currency ?? null });
}

export async function createBudget(payload: CreateBudgetPayload): Promise<Budget> {
  return ipcInvoke<Budget>("create_budget", {
    input: {
      ...payload,
      warn_at_percent:
        payload.warn_at_percent !== undefined ? String(payload.warn_at_percent) : undefined,
      alert_at_percent:
        payload.alert_at_percent !== undefined ? String(payload.alert_at_percent) : undefined,
    },
  });
}

export async function updateBudget(
  budgetId: string,
  payload: UpdateBudgetPayload
): Promise<Budget> {
  return ipcInvoke<Budget>("update_budget", {
    budgetId,
    input: payload,
  });
}

export async function closeBudgetPeriod(
  budgetId: string
): Promise<{ closed_period: BudgetPeriod; next_period?: BudgetPeriod | null }> {
  const closed = await ipcInvoke<BudgetPeriod>("close_budget_period", {
    budgetId,
    periodId: null,
  });
  return { closed_period: closed, next_period: null };
}

export async function archiveBudget(budgetId: string): Promise<Budget> {
  return ipcInvoke<Budget>("archive_budget", { budgetId });
}

export async function fetchBudgetPeriods(budgetId: string): Promise<BudgetPeriod[]> {
  return ipcInvoke<BudgetPeriod[]>("list_budget_periods", { budgetId });
}
