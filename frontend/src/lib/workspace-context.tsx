import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ipcInvoke, isTauriRuntime } from "@/lib/ipc/client";

export interface LocalWorkspace {
  workspace_id: string;
  display_name: string;
  reporting_currency: string;
  locale: string;
  timezone: string;
  theme: "light" | "dark" | "system";
  week_start: number;
  initialized_at: string;
}

export interface DesktopAppInfo {
  app_name: string;
  version: string;
  schema_version: number;
  cipher_version: string;
  data_dir: string;
  is_initialized: boolean;
  is_locked: boolean;
  platform: string;
  workspace: LocalWorkspace | null;
}

export interface InitializeWorkspacePayload {
  display_name?: string;
  reporting_currency?: string;
  locale?: string;
  timezone?: string;
  theme?: "light" | "dark" | "system";
  week_start?: number;
}

export interface WorkspaceContextValue {
  appInfo: DesktopAppInfo | null;
  workspace: LocalWorkspace | null;
  isInitialized: boolean;
  isLocked: boolean;
  isLoading: boolean;
  error: string | null;
  refreshAppInfo: () => Promise<void>;
  initializeWorkspace: (payload: InitializeWorkspacePayload) => Promise<DesktopAppInfo>;
}

const DEFAULT_FALLBACK_WORKSPACE: LocalWorkspace = {
  workspace_id: "local-workspace",
  display_name: "Personal Workspace",
  reporting_currency: "USD",
  locale: "en-US",
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  theme: "dark",
  week_start: 1,
  initialized_at: new Date().toISOString(),
};

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appInfo, setAppInfo] = useState<DesktopAppInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshAppInfo = useCallback(async () => {
    if (!isTauriRuntime()) {
      setAppInfo({
        app_name: "XakuFinance",
        version: "1.0.0-alpha.1",
        schema_version: 0,
        cipher_version: "preview-non-tauri",
        data_dir: "browser-preview",
        is_initialized: true,
        is_locked: false,
        platform: "web-preview",
        workspace: DEFAULT_FALLBACK_WORKSPACE,
      });
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const info = await ipcInvoke<DesktopAppInfo>("get_app_info");
      setAppInfo(info);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to initialize desktop workspace");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAppInfo();
  }, [refreshAppInfo]);

  const initializeWorkspace = useCallback(
    async (payload: InitializeWorkspacePayload): Promise<DesktopAppInfo> => {
      if (!isTauriRuntime()) {
        const updated: DesktopAppInfo = {
          app_name: "XakuFinance",
          version: "1.0.0-alpha.1",
          schema_version: 0,
          cipher_version: "preview-non-tauri",
          data_dir: "browser-preview",
          is_initialized: true,
          is_locked: false,
          platform: "web-preview",
          workspace: {
            ...DEFAULT_FALLBACK_WORKSPACE,
            display_name: payload.display_name?.trim() || "Personal Workspace",
            reporting_currency: payload.reporting_currency || "USD",
            locale: payload.locale || "en-US",
            timezone: payload.timezone || DEFAULT_FALLBACK_WORKSPACE.timezone,
            theme: payload.theme || "dark",
            week_start: payload.week_start ?? 1,
          },
        };
        setAppInfo(updated);
        return updated;
      }

      const info = await ipcInvoke<DesktopAppInfo>("initialize_workspace", { input: payload });
      setAppInfo(info);
      return info;
    },
    []
  );

  const workspace = appInfo?.workspace ?? null;
  const isInitialized = Boolean(appInfo?.is_initialized);
  const isLocked = Boolean(appInfo?.is_locked);

  return (
    <WorkspaceContext.Provider
      value={{
        appInfo,
        workspace,
        isInitialized,
        isLocked,
        isLoading,
        error,
        refreshAppInfo,
        initializeWorkspace,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    return {
      appInfo: null,
      workspace: DEFAULT_FALLBACK_WORKSPACE,
      isInitialized: true,
      isLocked: false,
      isLoading: false,
      error: null,
      refreshAppInfo: async () => {},
      initializeWorkspace: async () => ({
        app_name: "XakuFinance",
        version: "1.0.0-alpha.1",
        schema_version: 0,
        cipher_version: "test",
        data_dir: "test",
        is_initialized: true,
        is_locked: false,
        platform: "test",
        workspace: DEFAULT_FALLBACK_WORKSPACE,
      }),
    };
  }
  return ctx;
}
