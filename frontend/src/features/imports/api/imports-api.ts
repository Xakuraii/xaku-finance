import { ipcInvoke } from "@/lib/ipc/client";
import { ColumnMapping, ImportJob, ImportRecord } from "../types";

export interface ImportPreview {
  file_name: string;
  file_format: string;
  headers: string[];
  sample_rows: Record<string, string>[];
  total_rows: number;
  suggested_mapping: ColumnMapping;
}

export async function previewImportFile(filePath: string): Promise<ImportPreview> {
  return ipcInvoke<ImportPreview>("preview_import_file", { filePath });
}

export async function stageImportFile(
  accountId: string,
  filePath: string,
  mapping: ColumnMapping
): Promise<ImportJob> {
  return ipcInvoke<ImportJob>("stage_import", {
    input: {
      account_id: accountId,
      file_path: filePath,
      mapping,
    },
  });
}

export async function fetchImportJobs(): Promise<ImportJob[]> {
  return ipcInvoke<ImportJob[]>("list_import_jobs");
}

export async function fetchImportRecords(jobId: string): Promise<ImportRecord[]> {
  return ipcInvoke<ImportRecord[]>("list_import_records", { jobId });
}

export async function resolveCandidate(
  jobId: string,
  candidateId: string,
  decision: "import" | "skip"
): Promise<ImportRecord> {
  return ipcInvoke<ImportRecord>("resolve_import_duplicate", {
    jobId,
    candidateId,
    decision,
  });
}

export async function commitJob(jobId: string): Promise<ImportJob> {
  return ipcInvoke<ImportJob>("commit_import_job", { jobId });
}

export async function cancelJob(jobId: string): Promise<ImportJob> {
  return ipcInvoke<ImportJob>("cancel_import_job", { jobId });
}
