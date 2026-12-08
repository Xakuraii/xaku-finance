import { ipcInvoke } from "@/lib/ipc/client";
import type { TransactionFilters } from "@/features/transactions/api";

export type ExportScope = "all" | "transactions" | "accounts" | "budgets" | "reports";
export type ExportFormat = "csv" | "xlsx" | "pdf" | "json";

export interface DataExportItem {
  id: string;
  scope: ExportScope;
  format: ExportFormat;
  status: "pending" | "processing" | "completed" | "failed" | "cancelled";
  file_path: string | null;
  file_size_bytes: number;
  error_message?: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface DataMapCategory {
  category: string;
  description: string;
  purpose: string;
  lawful_basis: string;
  retention: string;
  shared_with_third_parties: boolean;
}

export interface StorageDiagnostics {
  db_path: string;
  db_size_bytes: number;
  wal_size_bytes: number;
  backup_dir: string;
  cipher_version: string;
  schema_version: number;
  ledger_balanced: boolean;
  checked_entries: number;
  checked_postings: number;
  drift_details: string[];
}

export async function getDataMap(): Promise<DataMapCategory[]> {
  return [
    {
      category: "Accounts & Double-Entry Ledger",
      description: "Encrypted SQLite accounts, journal entries, and postings stored locally on this device.",
      purpose: "Accurate local financial accounting and net worth computation.",
      lawful_basis: "100% local user ownership",
      retention: "Retained on your computer until you reset or delete the vault.",
      shared_with_third_parties: false,
    },
    {
      category: "Transactions, Budgets, Goals & Debts",
      description: "Expenses, income, transfers, split lines, rollover periods, and savings/debt schedules.",
      purpose: "Personal budgeting, Safe-to-Spend pacing, and offline reporting.",
      lawful_basis: "100% local user ownership",
      retention: "Append-only history; archive/restore anytime.",
      shared_with_third_parties: false,
    },
    {
      category: "SQLCipher Encryption Key",
      description: "256-bit database key stored exclusively in your Windows Credential Manager / OS keystore.",
      purpose: "At-rest encryption of the embedded SQLite database.",
      lawful_basis: "Local OS protection",
      retention: "Bound to OS user account.",
      shared_with_third_parties: false,
    },
  ];
}

export async function getExports(): Promise<DataExportItem[]> {
  return ipcInvoke<DataExportItem[]>("list_exports");
}

export async function createExport(payload: {
  scope?: ExportScope;
  format: ExportFormat;
  destination_path: string;
  start?: string;
  end?: string;
  transaction_filters?: Omit<TransactionFilters, "cursor" | "limit">;
}): Promise<DataExportItem> {
  return ipcInvoke<DataExportItem>("export_data", { input: payload });
}

export async function getStorageDiagnostics(): Promise<StorageDiagnostics> {
  return ipcInvoke<StorageDiagnostics>("get_storage_diagnostics");
}

export async function resetLocalData(
  confirmPhrase: string
): Promise<{ reset: boolean; cleared_tables: number }> {
  return ipcInvoke("reset_local_data", { confirmPhrase });
}
