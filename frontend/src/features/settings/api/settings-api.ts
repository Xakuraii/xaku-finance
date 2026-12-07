import { ipcInvoke } from "@/lib/ipc/client";

export interface UserProfileData {
  id: string;
  display_name: string;
  timezone: string;
  locale: string;
  reporting_currency: string;
  week_start: number;
  theme: "light" | "dark" | "system";
  created_at: string;
}

export interface WorkspaceSettingsData {
  id: string;
  name: string;
  display_name: string;
  reporting_currency: string;
  locale: string;
  timezone: string;
  theme: "light" | "dark" | "system";
  week_start: number;
  ledger_seq: number;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceSummaryData {
  id: string;
  name: string;
  display_name: string;
  reporting_currency: string;
  timezone: string;
  week_start: number;
  ledger_seq: number;
  accounts_count: number;
  transactions_count: number;
  budgets_count: number;
  savings_goals_count: number;
  debts_count: number;
  created_at: string;
}

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  minor_unit: number;
  is_active: boolean;
}

export interface ExchangeRateRecord {
  id: string;
  base_currency: string;
  quote_currency: string;
  rate: string;
  effective_date: string;
  source: string;
  created_at: string;
}

export interface AppLockStatus {
  enabled: boolean;
  locked: boolean;
  mode: "pin" | "password" | null;
  auto_lock_minutes: number;
}

export async function getWorkspaceSettings(): Promise<WorkspaceSettingsData> {
  return ipcInvoke<WorkspaceSettingsData>("get_workspace_settings");
}

export async function updateWorkspaceSettings(
  payload: Partial<
    Pick<
      WorkspaceSettingsData,
      "name" | "display_name" | "reporting_currency" | "locale" | "timezone" | "theme" | "week_start"
    >
  >
): Promise<WorkspaceSettingsData> {
  return ipcInvoke<WorkspaceSettingsData>("update_workspace_settings", { input: payload });
}

export async function getMe(): Promise<UserProfileData> {
  const ws = await getWorkspaceSettings();
  return {
    id: ws.id,
    display_name: ws.display_name,
    timezone: ws.timezone,
    locale: ws.locale,
    reporting_currency: ws.reporting_currency,
    week_start: ws.week_start,
    theme: ws.theme,
    created_at: ws.created_at,
  };
}

export async function updateMe(
  payload: Partial<Omit<UserProfileData, "id" | "created_at">>
): Promise<UserProfileData> {
  const ws = await updateWorkspaceSettings(payload);
  return {
    id: ws.id,
    display_name: ws.display_name,
    timezone: ws.timezone,
    locale: ws.locale,
    reporting_currency: ws.reporting_currency,
    week_start: ws.week_start,
    theme: ws.theme,
    created_at: ws.created_at,
  };
}

export async function getWorkspaceSummary(): Promise<WorkspaceSummaryData> {
  return ipcInvoke<WorkspaceSummaryData>("get_workspace_summary");
}

export async function listCurrencies(includeInactive = false): Promise<CurrencyInfo[]> {
  return ipcInvoke<CurrencyInfo[]>("list_currencies", { includeInactive });
}

export async function upsertCurrency(input: {
  code: string;
  name: string;
  symbol: string;
  minor_unit: number;
  is_active?: boolean;
}): Promise<CurrencyInfo> {
  return ipcInvoke<CurrencyInfo>("upsert_currency", { input });
}

export async function listExchangeRates(
  baseCurrency?: string,
  quoteCurrency?: string
): Promise<ExchangeRateRecord[]> {
  return ipcInvoke<ExchangeRateRecord[]>("list_exchange_rates", {
    baseCurrency: baseCurrency ?? null,
    quoteCurrency: quoteCurrency ?? null,
  });
}

export async function upsertExchangeRate(input: {
  base_currency: string;
  quote_currency: string;
  rate: string;
  effective_date: string;
  source?: string;
}): Promise<ExchangeRateRecord> {
  return ipcInvoke<ExchangeRateRecord>("upsert_exchange_rate", { input });
}

export async function getAppLockStatus(): Promise<AppLockStatus> {
  return ipcInvoke<AppLockStatus>("get_app_lock_status");
}

export async function setAppLock(input: {
  secret: string;
  mode?: "pin" | "password";
  auto_lock_minutes?: number;
  current_secret?: string;
}): Promise<AppLockStatus> {
  return ipcInvoke<AppLockStatus>("set_app_lock", { input });
}

export async function unlockApp(secret: string): Promise<AppLockStatus> {
  return ipcInvoke<AppLockStatus>("unlock_app", { secret });
}

export async function lockAppNow(): Promise<AppLockStatus> {
  return ipcInvoke<AppLockStatus>("lock_app_now");
}

export interface VaultHealthReport {
  ok: boolean;
  cipher_version: string;
  schema_version: number;
  integrity_ok: boolean;
  foreign_keys_ok: boolean;
  journal_mode: string;
  synchronous: number;
}

export async function runVaultHealthCheck(): Promise<VaultHealthReport> {
  return ipcInvoke<VaultHealthReport>("health_check");
}

export async function disableAppLock(currentSecret?: string): Promise<AppLockStatus> {
  return ipcInvoke<AppLockStatus>("disable_app_lock", {
    currentSecret: currentSecret ?? null,
  });
}
