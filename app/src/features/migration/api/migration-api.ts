import { ipcInvoke } from "@/lib/ipc/client";

export interface LegacyWorkspacePreview {
  workspace_id: string;
  name: string;
  reporting_currency: string;
  timezone: string;
  ledger_seq: number;
  counts: Record<string, number>;
  account_balance_totals_by_currency: Record<string, number>;
}

export interface LegacyMigrationPreview {
  format: string;
  schema_version: number;
  source_app_version: string;
  exported_at: string;
  workspaces: LegacyWorkspacePreview[];
  warnings: string[];
}

export interface AccountBalanceCheck {
  account_id: string;
  account_name: string;
  currency_code: string;
  expected_minor: number;
  actual_minor: number;
  matched: boolean;
}

export interface LegacyMigrationReport {
  workspace_id: string;
  workspace_name: string;
  reporting_currency: string;
  migrated_counts: Record<string, number>;
  account_checks: AccountBalanceCheck[];
  ledger_balanced: boolean;
  checked_entries: number;
  foreign_keys_ok: boolean;
  recovery_backup_path: string | null;
  warnings: string[];
}

export async function previewLegacyMigration(filePath: string): Promise<LegacyMigrationPreview> {
  return ipcInvoke<LegacyMigrationPreview>("preview_legacy_migration", { filePath });
}

export async function executeLegacyMigration(
  filePath: string,
  workspaceId?: string
): Promise<LegacyMigrationReport> {
  return ipcInvoke<LegacyMigrationReport>("execute_legacy_migration", {
    filePath,
    workspaceId: workspaceId || null,
  });
}
