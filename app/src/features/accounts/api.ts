import { ipcInvoke } from "@/lib/ipc/client";
import { formatMoney } from "@/lib/money";
import { Account, CreateAccountInput } from "./types";

interface RustAccountRecord {
  id: string;
  name: string;
  account_type: Account["account_type"];
  storage_group?: Account["storage_group"];
  currency: string;
  nature: Account["nature"];
  description?: string | null;
  is_spendable: boolean;
  allows_negative_balance: boolean;
  display_order: number;
  opened_on: string;
  is_archived: boolean;
  archived_at?: string | null;
  archive_reason?: string | null;
  balance_minor: number;
  balance: string;
  minor_unit: number;
  created_at: string;
  updated_at: string;
}

function mapAccount(r: RustAccountRecord): Account {
  const inferredGroup: Account["storage_group"] =
    r.account_type === "cash"
      ? "cash_manual"
      : r.account_type === "credit_card"
      ? "bank_card"
      : r.account_type === "checking" ||
        r.account_type === "savings" ||
        r.account_type === "ewallet"
      ? "bank_phone"
      : "other";
  return {
    id: r.id,
    name: r.name,
    account_type: r.account_type,
    storage_group: r.storage_group ?? inferredGroup,
    currency: r.currency,
    minor_unit: r.minor_unit ?? 2,
    nature: r.nature,
    description: r.description ?? null,
    is_spendable: r.is_spendable,
    allows_negative_balance: r.allows_negative_balance,
    display_order: r.display_order,
    opened_on: r.opened_on,
    is_archived: r.is_archived,
    archived_at: r.archived_at ?? null,
    archive_reason: r.archive_reason ?? null,
    balance: r.balance,
    balance_minor: r.balance_minor,
    balance_display: formatMoney(r.balance_minor, r.currency, "en-US", r.minor_unit ?? 2),
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export async function getAccounts(includeArchived: boolean = false): Promise<Account[]> {
  const rows = await ipcInvoke<RustAccountRecord[]>("list_accounts", { includeArchived });
  return rows.map(mapAccount);
}

export async function getAccount(id: string): Promise<Account> {
  const row = await ipcInvoke<RustAccountRecord>("get_account", { accountId: id });
  return mapAccount(row);
}

export async function createAccount(data: CreateAccountInput): Promise<Account> {
  const row = await ipcInvoke<RustAccountRecord>("create_account", { input: data });
  return mapAccount(row);
}

export async function updateAccount(
  id: string,
  data: {
    name?: string;
    storage_group?: Account["storage_group"];
    description?: string;
    is_spendable?: boolean;
    allows_negative_balance?: boolean;
    display_order?: number;
  }
): Promise<Account> {
  const row = await ipcInvoke<RustAccountRecord>("update_account", {
    accountId: id,
    input: data,
  });
  return mapAccount(row);
}

export async function archiveAccount(
  id: string,
  data: { reason: string; acknowledge_balance?: boolean }
): Promise<Account> {
  const row = await ipcInvoke<RustAccountRecord>("archive_account", {
    accountId: id,
    input: data,
  });
  return mapAccount(row);
}

export async function restoreAccount(id: string): Promise<Account> {
  const row = await ipcInvoke<RustAccountRecord>("restore_account", { accountId: id });
  return mapAccount(row);
}

export async function setOpeningBalance(
  id: string,
  data: { amount: string; as_of: string }
): Promise<Account> {
  const row = await ipcInvoke<RustAccountRecord>("set_opening_balance", {
    accountId: id,
    input: data,
  });
  return mapAccount(row);
}
