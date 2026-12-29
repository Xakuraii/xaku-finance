import { ipcInvoke } from "@/lib/ipc/client";
import { formatMoney } from "@/lib/money";
import {
  CreateTransactionInput,
  Transaction,
  TransactionAudit,
  UpdateTransactionInput,
} from "./types";

export interface TransactionFilters {
  account_id?: string;
  category_id?: string;
  transaction_type?: string;
  status?: string;
  necessity?: string;
  from?: string;
  to?: string;
  tag?: string;
  q?: string;
  include_archived?: boolean;
  cursor?: string;
  limit?: number;
}

export interface PaginatedResponse<T> {
  results: T[];
  next_cursor: string | null;
  has_more: boolean;
}

interface RustTransactionSplit {
  id: string;
  category_id: string;
  category_name: string;
  amount_minor: number;
  amount: string;
  memo?: string | null;
}

interface RustTransactionRecord {
  id: string;
  account_id: string;
  account_name: string;
  currency: string;
  minor_unit: number;
  transaction_type: Transaction["type"];
  status: Transaction["status"];
  amount_minor: number;
  amount: string;
  occurred_on: string;
  title: string;
  description?: string | null;
  notes?: string | null;
  merchant?: string | null;
  category_id?: string | null;
  category_name?: string | null;
  necessity?: Transaction["necessity"];
  is_split: boolean;
  splits: RustTransactionSplit[];
  tags: string[];
  version: number;
  is_archived: boolean;
  archived_at?: string | null;
  created_at: string;
  updated_at: string;
}

interface RustTransactionAuditRecord {
  id: string;
  transaction_id: string;
  revision: number;
  reason: string;
  changed_fields: string[];
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  created_at: string;
}

export interface ReconciliationReport {
  balanced: boolean;
  checked_entries: number;
  checked_postings: number;
  checked_transactions: number;
  drift_details: string[];
}

function mapTransaction(r: RustTransactionRecord): Transaction {
  const signedMinor = r.transaction_type === "expense" ? -Math.abs(r.amount_minor) : r.amount_minor;
  return {
    id: r.id,
    account_id: r.account_id,
    account_name: r.account_name,
    type: r.transaction_type,
    status: r.status,
    amount: r.amount,
    amount_minor: signedMinor,
    amount_display: formatMoney(signedMinor, r.currency, "en-US", r.minor_unit ?? 2),
    currency: r.currency,
    minor_unit: r.minor_unit,
    occurred_on: r.occurred_on,
    title: r.title,
    description: r.description ?? undefined,
    notes: r.notes ?? undefined,
    merchant: r.merchant ?? undefined,
    category_id: r.category_id ?? null,
    category_name: r.category_name ?? null,
    is_split: r.is_split,
    splits: (r.splits || []).map((s) => ({
      id: s.id,
      category_id: s.category_id,
      category_name: s.category_name,
      amount: s.amount,
      amount_minor: s.amount_minor,
      memo: s.memo ?? undefined,
    })),
    tags: r.tags || [],
    necessity: r.necessity ?? null,
    version: r.version,
    is_archived: r.is_archived,
    archived_at: r.archived_at ?? null,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export async function getTransactions(
  filters: TransactionFilters = {}
): Promise<PaginatedResponse<Transaction>> {
  const res = await ipcInvoke<{
    results: RustTransactionRecord[];
    next_cursor: string | null;
    has_more: boolean;
  }>("list_transactions", { filters });

  return {
    results: res.results.map(mapTransaction),
    next_cursor: res.next_cursor,
    has_more: res.has_more,
  };
}

export async function getTransaction(id: string): Promise<Transaction> {
  const row = await ipcInvoke<RustTransactionRecord>("get_transaction", { transactionId: id });
  return mapTransaction(row);
}

export async function createTransaction(data: CreateTransactionInput): Promise<Transaction> {
  const row = await ipcInvoke<RustTransactionRecord>("create_transaction", {
    input: {
      transaction_type: data.type,
      account_id: data.account_id,
      amount: data.amount,
      currency: data.currency,
      occurred_on: data.occurred_on,
      title: data.title,
      category_id: data.category_id ?? null,
      splits: data.splits ?? null,
      tags: data.tags ?? null,
      necessity: data.necessity ?? null,
      status: data.status ?? "completed",
      description: data.description ?? null,
      notes: data.notes ?? null,
      merchant: data.merchant ?? null,
    },
  });
  return mapTransaction(row);
}

export async function updateTransaction(
  id: string,
  data: UpdateTransactionInput & { status?: Transaction["status"] }
): Promise<Transaction> {
  const row = await ipcInvoke<RustTransactionRecord>("update_transaction", {
    transactionId: id,
    input: data,
  });
  return mapTransaction(row);
}

export async function archiveTransaction(id: string, reason: string): Promise<Transaction> {
  const row = await ipcInvoke<RustTransactionRecord>("archive_transaction", {
    transactionId: id,
    reason,
  });
  return mapTransaction(row);
}

export async function restoreTransaction(id: string): Promise<Transaction> {
  const row = await ipcInvoke<RustTransactionRecord>("restore_transaction", {
    transactionId: id,
    reason: "User restored transaction",
  });
  return mapTransaction(row);
}

export async function getTransactionAudit(id: string): Promise<TransactionAudit[]> {
  const rows = await ipcInvoke<RustTransactionAuditRecord[]>("get_transaction_audit", {
    transactionId: id,
  });
  return rows.map((a) => ({
    id: a.id,
    revision: a.revision,
    action: a.revision === 1 ? "create" : "update",
    reason: a.reason,
    changed_fields: a.changed_fields,
    before: a.before,
    after: a.after,
    snapshot: a.after,
    actor_email: "local@xakufinance",
    created_at: a.created_at,
  }));
}

export async function reconcileLedger(): Promise<ReconciliationReport> {
  return ipcInvoke<ReconciliationReport>("reconcile_ledger");
}
