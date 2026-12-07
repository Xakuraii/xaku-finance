import { invoke } from "@tauri-apps/api/core";

export interface IpcErrorPayload {
  code: string;
  message: string;
  field?: string | null;
  details?: Record<string, unknown> | null;
}

export class IpcError extends Error {
  public readonly code: string;
  public readonly field?: string | null;
  public readonly details?: Record<string, unknown> | null;

  constructor(payload: IpcErrorPayload) {
    super(payload.message);
    this.name = "IpcError";
    this.code = payload.code;
    this.field = payload.field ?? null;
    this.details = payload.details ?? null;
  }
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

function normalizeIpcError(err: unknown): IpcError {
  if (err instanceof IpcError) {
    return err;
  }
  if (typeof err === "object" && err !== null) {
    const obj = err as Record<string, unknown>;
    if (typeof obj.code === "string" && typeof obj.message === "string") {
      return new IpcError({
        code: obj.code,
        message: obj.message,
        field: typeof obj.field === "string" ? obj.field : null,
        details:
          typeof obj.details === "object" && obj.details !== null
            ? (obj.details as Record<string, unknown>)
            : null,
      });
    }
    if (typeof obj.message === "string") {
      return new IpcError({ code: "IPC_ERROR", message: obj.message });
    }
  }
  return new IpcError({
    code: "IPC_ERROR",
    message: typeof err === "string" ? err : "Desktop IPC command failed",
  });
}

export async function ipcInvoke<T>(
  command: string,
  args?: Record<string, unknown>
): Promise<T> {
  if (!isTauriRuntime()) {
    throw new IpcError({
      code: "TAURI_UNAVAILABLE",
      message: `Desktop runtime is required for command '${command}'.`,
    });
  }
  try {
    return await invoke<T>(command, args);
  } catch (err) {
    throw normalizeIpcError(err);
  }
}
