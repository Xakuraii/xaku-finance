import { ipcInvoke } from "@/lib/ipc/client";

export interface BackupKdfMetadata {
  algorithm: string;
  salt_hex: string;
  m_cost: number;
  t_cost: number;
  p_cost: number;
}

export interface BackupManifest {
  format: string;
  schema_version: number;
  app_version: string;
  backup_id: string;
  backup_type: string;
  created_at: string;
  is_encrypted: boolean;
  is_portable: boolean;
  kdf: BackupKdfMetadata | null;
  db_file: string;
  db_sha256: string;
  db_size_bytes: number;
  record_counts: Record<string, number>;
}

export interface BackupRecord {
  id: string;
  backup_type: string;
  file_path: string;
  file_size_bytes: number;
  sha256: string;
  is_encrypted: boolean;
  is_portable: boolean;
  schema_version: number;
  verification_status: string;
  status: string;
  error_message: string | null;
  created_at: string;
}

export interface BackupVerificationReport {
  valid: boolean;
  manifest: BackupManifest;
  ledger_balanced: boolean;
  checked_entries: number;
  foreign_keys_ok: boolean;
  archive_sha256: string;
}

export interface RestoreReport {
  restored_at: string;
  source_path: string;
  pre_restore_backup_path: string | null;
  schema_version: number;
  ledger_balanced: boolean;
  checked_entries: number;
  record_counts: Record<string, number>;
}

export interface BackupSettings {
  auto_enabled: boolean;
  frequency: "daily" | "weekly" | "monthly";
  backup_on_exit: boolean;
  retention_count: number;
  last_auto_backup_at: string | null;
}

export async function createBackup(params: {
  destinationPath?: string | null;
  passphrase?: string | null;
  backupType?: string | null;
}): Promise<BackupRecord> {
  return ipcInvoke<BackupRecord>("create_backup", {
    destinationPath: params.destinationPath || null,
    passphrase: params.passphrase || null,
    backupType: params.backupType || "manual",
  });
}

export async function verifyBackup(
  filePath: string,
  passphrase?: string | null
): Promise<BackupVerificationReport> {
  return ipcInvoke<BackupVerificationReport>("verify_backup", {
    filePath,
    passphrase: passphrase || null,
  });
}

export async function restoreBackup(
  filePath: string,
  passphrase?: string | null
): Promise<RestoreReport> {
  return ipcInvoke<RestoreReport>("restore_backup", {
    filePath,
    passphrase: passphrase || null,
  });
}

export async function listBackups(): Promise<BackupRecord[]> {
  return ipcInvoke<BackupRecord[]>("list_backups");
}

export async function deleteBackup(
  backupId: string,
  deleteFile: boolean = true
): Promise<void> {
  return ipcInvoke<void>("delete_backup", { backupId, deleteFile });
}

export async function getBackupSettings(): Promise<BackupSettings> {
  return ipcInvoke<BackupSettings>("get_backup_settings");
}

export async function updateBackupSettings(input: {
  auto_enabled?: boolean;
  frequency?: "daily" | "weekly" | "monthly";
  backup_on_exit?: boolean;
  retention_count?: number;
}): Promise<BackupSettings> {
  return ipcInvoke<BackupSettings>("update_backup_settings", { input });
}

export async function runScheduledBackupIfDue(): Promise<BackupRecord | null> {
  return ipcInvoke<BackupRecord | null>("run_scheduled_backup_if_due");
}
