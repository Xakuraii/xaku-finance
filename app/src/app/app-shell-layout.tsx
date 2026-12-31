import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import * as Dialog from "@radix-ui/react-dialog";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Wallet,
  LayoutDashboard,
  ArrowLeftRight,
  Shield,
  PiggyBank,
  BarChart3,
  Target,
  CreditCard,
  UploadCloud,
  Settings,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Search,
  PlusCircle,
  CornerDownLeft,
  Pencil,
  Lock,
  AlertTriangle,
  BookOpen,
} from "lucide-react";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { PageFadeIn } from "@/components/ui/motion-primitives";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand-logo";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { ImportWizardDialog } from "@/features/imports/components/import-wizard-dialog";
import { CategoryTagManagerDialog } from "@/features/categories/components/category-tag-manager-dialog";
import { CreateTransactionDrawer } from "@/features/transactions/components/create-transaction-drawer";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAccounts } from "@/features/accounts/api";
import { reconcileLedger } from "@/features/transactions/api";
import {
  evaluateNotifications,
  getNotifications,
} from "@/features/notifications/api/notifications-api";
import { runScheduledBackupIfDue } from "@/features/backup/api/backup-api";
import {
  getAppLockStatus,
  lockAppNow,
  unlockApp,
  upsertExchangeRate,
} from "@/features/settings/api/settings-api";
import { queryKeys } from "@/lib/query-keys";
import { CurrencyDisplayMode, DEFAULT_USD_TO_KHR, useCurrency } from "@/lib/currency-context";
import { useWorkspace } from "@/lib/workspace-context";
import { useI18n } from "@/lib/i18n/i18n-context";
import { isTauriRuntime } from "@/lib/ipc/client";
import { cn } from "@/lib/utils";

type NavItem = {
  to: string;
  label: string;
  section: string;
  icon: React.ReactNode;
  keywords?: string;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      {
        to: "/app/dashboard",
        label: "Dashboard",
        section: "Overview",
        icon: <LayoutDashboard className="w-4 h-4" />,
        keywords: "home summary kpi net worth",
      },
      {
        to: "/app/analytics",
        label: "Analytics",
        section: "Overview",
        icon: <BarChart3 className="w-4 h-4" />,
        keywords: "intelligence charts reports safe to spend",
      },
    ],
  },
  {
    label: "Finance",
    items: [
      {
        to: "/app/accounts",
        label: "Money",
        section: "Finance",
        icon: <Wallet className="w-4 h-4" />,
        keywords: "money accounts balances ledger wallets bank card cash",
      },
      {
        to: "/app/transactions",
        label: "Transactions",
        section: "Finance",
        icon: <ArrowLeftRight className="w-4 h-4" />,
        keywords: "register expenses income splits journal",
      },
    ],
  },
  {
    label: "Planning",
    items: [
      {
        to: "/app/budgets",
        label: "Budgets",
        section: "Planning",
        icon: <PiggyBank className="w-4 h-4" />,
        keywords: "rollover limits spending cap",
      },
      {
        to: "/app/savings",
        label: "Savings",
        section: "Planning",
        icon: <Target className="w-4 h-4" />,
        keywords: "goals earmarks targets",
      },
      {
        to: "/app/debts",
        label: "Borrow & Lend",
        section: "Planning",
        icon: <CreditCard className="w-4 h-4" />,
        keywords: "debts liabilities loans borrow lend friend payoff apr",
      },
      {
        to: "/app/emergency-fund",
        label: "Emergency",
        section: "Planning",
        icon: <Shield className="w-4 h-4" />,
        keywords: "safety net runway cushion",
      },
    ],
  },
];

const EXTRA_ROUTES: Array<{ to: string; label: string; section: string }> = [
  { to: "/app/documentation", label: "Documentation", section: "Workspace" },
  { to: "/app/settings", label: "Settings", section: "Workspace" },
];

const navLinkClass = (isActive: boolean, collapsed: boolean) =>
  cn(
    "group relative flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-lg)] text-[13.5px] transition-all duration-150",
    isActive
      ? "bg-[var(--accent-subtle)] text-[var(--text)] font-semibold border border-[var(--accent-border)] shadow-[var(--shadow-sm)]"
      : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)]/80 font-medium border border-transparent",
    collapsed && "justify-center px-2"
  );

export const AppShellLayout: React.FC = () => {
  const { t } = useI18n();
  const { appInfo, workspace, isInitialized, isLoading, error, refreshAppInfo } = useWorkspace();
  const { mode, setMode, usdToKhrRate, setUsdToKhrRate } = useCurrency();
  const location = useLocation();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isCatTagOpen, setIsCatTagOpen] = useState(false);
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const queryClient = useQueryClient();
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [selectedCmdIdx, setSelectedCmdIdx] = useState(0);
  const mainRef = useRef<HTMLElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const previousPath = useRef(location.pathname);

  useEffect(() => {
    if (previousPath.current === location.pathname) return;
    previousPath.current = location.pathname;
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  const [isRatePopoverOpen, setIsRatePopoverOpen] = useState(false);
  const [draftRate, setDraftRate] = useState(String(usdToKhrRate));
  const [unlockSecret, setUnlockSecret] = useState("");
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);

  const saveRate = useMutation({
    mutationFn: (rate: string) =>
      upsertExchangeRate({
        base_currency: "USD",
        quote_currency: "KHR",
        rate,
        effective_date: new Intl.DateTimeFormat("sv-SE", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          timeZone: workspace?.timezone || "UTC",
        }).format(new Date()),
        source: "manual",
      }),
    onSuccess: (saved) => {
      setUsdToKhrRate(Number(saved.rate));
      setIsRatePopoverOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["settings", "exchange-rates"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });

  const { data: lockStatus, error: lockStatusError, refetch: refetchLock } = useQuery({
    queryKey: ["settings", "app-lock"],
    queryFn: getAppLockStatus,
    enabled: isInitialized && isTauriRuntime(),
    retry: false,
  });

  const isReady = isInitialized && lockStatus?.locked === false;

  useEffect(() => {
    if (!isReady) return;
    let cancelled = false;
    evaluateNotifications()
      .then(async (res) => {
        if (!cancelled && res.created_count > 0) {
          queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unreadCount });
          queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
          try {
            let granted = await isPermissionGranted();
            if (!granted) {
              const perm = await requestPermission();
              granted = perm === "granted";
            }
            if (granted) {
              const latest = await getNotifications({ unread: true, limit: 1 });
              const first = latest[0];
              if (first) {
                sendNotification({ title: first.title, body: first.body });
              }
            }
          } catch {
            // Desktop OS notification permission declined or unavailable
          }
        }
      })
      .catch(() => {});
    runScheduledBackupIfDue()
      .then((created) => {
        if (!cancelled && created) {
          queryClient.invalidateQueries({ queryKey: ["backups"] });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isReady, queryClient]);

  const { data: accounts = [] } = useQuery({
    queryKey: queryKeys.accounts.list(false),
    queryFn: () => getAccounts(false),
    enabled: isReady,
  });

  const { data: ledgerReconcile } = useQuery({
    queryKey: ["ledger", "reconcile"],
    queryFn: reconcileLedger,
    enabled: isReady,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!isReady || !lockStatus?.enabled || !lockStatus.auto_lock_minutes) return;
    const timeoutMs = lockStatus.auto_lock_minutes * 60_000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const resetTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void lockAppNow().then(() => refetchLock());
      }, timeoutMs);
    };
    const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "wheel", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [isReady, lockStatus?.enabled, lockStatus?.auto_lock_minutes, refetchLock]);

  useEffect(() => {
    if (!isReady) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandQuery("");
        setSelectedCmdIdx(0);
        setIsCommandOpen((prev) => !prev);
      } else if (e.key === "Escape" && isRatePopoverOpen) {
        setIsRatePopoverOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isReady, isRatePopoverOpen]);

  const currentRouteMeta = useMemo(() => {
    const allItems = [...NAV_GROUPS.flatMap((g) => g.items), ...EXTRA_ROUTES];
    const match = allItems.find((item) => location.pathname.startsWith(item.to));
    return match || { section: "Workspace", label: "Dashboard" };
  }, [location.pathname]);

  const commandOptions = useMemo(() => {
    const navCommands = [
      ...NAV_GROUPS.flatMap((g) =>
        g.items.map((item) => {
          const title = t(item.label);
          const section = t(item.section);
          return {
            id: `nav-${item.to}`,
            title,
            subtitle: t("{section} view", { section }),
            keywords: `${item.label} ${item.section} ${title} ${section} ${item.keywords || ""}`,
            icon: item.icon,
            group: t("Navigate"),
            action: () => navigate(item.to),
          };
        })
      ),
      {
        id: "nav-documentation",
        title: t("Documentation"),
        subtitle: t("Step-by-step guide for every tab"),
        keywords: `docs documentation help guide tutorial how to ${t("Documentation")}`,
        icon: <BookOpen className="w-4 h-4" />,
        group: t("Navigate"),
        action: () => navigate("/app/documentation"),
      },
      {
        id: "nav-settings",
        title: t("Settings & Backup"),
        subtitle: t("Preferences, Encryption, Backup & Storage"),
        keywords: `settings profile workspace security backup restore privacy export ${t("Settings & Backup")} ${t("Preferences, Encryption, Backup & Storage")}`,
        icon: <Settings className="w-4 h-4" />,
        group: t("Navigate"),
        action: () => navigate("/app/settings"),
      },
    ];

    const quickActions = [
      {
        id: "action-new-tx",
        title: t("Record New Transaction"),
        subtitle: t("Post expense, income, or multi-category split"),
        keywords: `new add record transaction expense income split ${t("Record New Transaction")} ${t("Post expense, income, or multi-category split")}`,
        icon: <PlusCircle className="w-4 h-4 text-[var(--accent-text)]" />,
        group: t("Action"),
        action: () => setIsRecordOpen(true),
      },
      {
        id: "action-import-csv",
        title: t("Import Bank Statement CSV"),
        subtitle: t("Open 4-step mapping & duplicate review wizard"),
        keywords: `import csv upload bank statement ${t("Import Bank Statement CSV")} ${t("Open 4-step mapping & duplicate review wizard")}`,
        icon: <UploadCloud className="w-4 h-4 text-[var(--accent-text)]" />,
        group: t("Action"),
        action: () => setIsImportOpen(true),
      },
      {
        id: "action-cat-tags",
        title: t("Manage Categories & Tags"),
        subtitle: t("Create, rename, or organize expense/income categories and tags"),
        keywords: `categories tags taxonomy labels ${t("Manage Categories & Tags")} ${t("Create, rename, or organize expense/income categories and tags")}`,
        icon: <Settings className="w-4 h-4 text-[var(--accent-text)]" />,
        group: t("Action"),
        action: () => setIsCatTagOpen(true),
      },
    ];

    const all = [...quickActions, ...navCommands];
    const q = commandQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [commandQuery, navigate, t]);

  const safeSelectedIdx =
    commandOptions.length === 0 ? 0 : Math.min(selectedCmdIdx, commandOptions.length - 1);

  if (isLoading || (isInitialized && !lockStatus && !lockStatusError)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-xs">
        <div className="flex flex-col items-center gap-3">
          <div className="w-6 h-6 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
          <span className="text-[var(--text-muted)]">{t("Opening encrypted local workspace...")}</span>
        </div>
      </div>
    );
  }

  if (error || lockStatusError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] px-4">
        <div className="max-w-md w-full rounded-[var(--radius-xl)] border border-[var(--negative-border)] bg-[var(--surface)] p-6 space-y-3 shadow-[var(--shadow-md)]">
          <h1 className="text-base font-semibold text-[var(--negative)]">
            {t("Could not open your workspace")}
          </h1>
          <p role="alert" className="text-sm text-[var(--text-muted)] leading-relaxed">
            {error
              ? error === "Failed to initialize desktop workspace"
                ? t(error)
                : error
              : lockStatusError?.message}
          </p>
          <Button
            variant="primary"
            size="md"
            onClick={() => (error ? void refreshAppInfo() : void refetchLock())}
          >
            {t("Try again")}
          </Button>
        </div>
      </div>
    );
  }

  if (lockStatus?.locked) {
    const handleUnlock = async (e: React.FormEvent) => {
      e.preventDefault();
      setUnlockError(null);
      setIsUnlocking(true);
      try {
        await unlockApp(unlockSecret);
        setUnlockSecret("");
        await refetchLock();
      } catch (err: unknown) {
        setUnlockError(err instanceof Error ? err.message : t("Incorrect PIN or password."));
      } finally {
        setIsUnlocking(false);
      }
    };

    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--text)] px-4">
        <div className="max-w-sm w-full rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-popover)] space-y-5">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="p-3 rounded-[var(--radius-lg)] bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-text)]">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-display text-lg font-bold text-[var(--text)]">
              {t("XakuFinance is Locked")}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              {lockStatus.mode === "password"
                ? t("Enter your local password to access your workspace.")
                : t("Enter your local PIN to access your workspace.")}
            </p>
          </div>
          {unlockError && (
            <div
              role="alert"
              className="p-2.5 rounded-[var(--radius-md)] bg-[var(--negative-bg)] border border-[var(--negative-border)] text-xs text-[var(--negative)] text-center"
            >
              {unlockError}
            </div>
          )}
          <form onSubmit={handleUnlock} className="space-y-3">
            <input
              type="password"
              value={unlockSecret}
              onChange={(e) => setUnlockSecret(e.target.value)}
              placeholder={lockStatus.mode === "password" ? t("Enter password") : t("Enter PIN")}
              autoFocus
              required
              aria-label={lockStatus.mode === "password" ? t("Password") : t("PIN")}
              className="w-full px-3.5 py-2.5 rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border)] text-sm text-[var(--text)] text-center tracking-widest focus:outline-none focus:border-[var(--accent)]"
            />
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={isUnlocking}
              className="w-full"
            >
              {isUnlocking ? t("Verifying...") : t("Unlock Vault")}
            </Button>
          </form>
        </div>
      </div>
    );
  }

  const renderSidebar = ({ collapsed, isMobile }: { collapsed: boolean; isMobile?: boolean }) => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div
        className={cn(
          "flex items-center justify-between border-b border-[var(--border)] h-14 px-4",
          collapsed && "justify-center px-2"
        )}
      >
        <Link
          to="/app/dashboard"
          className="flex items-center shrink-0"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <BrandLogo
            iconOnly={collapsed}
            iconClassName={collapsed ? "w-8 h-8" : "w-8 h-8"}
            textClassName="text-[16px]"
          />
        </Link>
        {isMobile && (
          <div className="flex items-center gap-1.5">
            <LanguageSwitcher className="sm:hidden" />
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="p-1.5 rounded-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
              title={t("Close menu")}
              aria-label={t("Close navigation menu")}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Nav Groups */}
      <nav
        className="flex-1 overflow-y-auto py-5 px-3 space-y-6"
        aria-label={t("Workspace Navigation")}
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-3 mb-2 text-[10.5px] font-semibold uppercase tracking-widest text-[var(--text-faint)]">
                {t(group.label)}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileSidebarOpen(false)}
                  className={({ isActive }) => navLinkClass(isActive, collapsed)}
                  aria-label={collapsed ? t(item.label) : undefined}
                  title={collapsed ? t(item.label) : undefined}
                >
                  {({ isActive }) => (
                    <>
                      {isActive && !collapsed && (
                        <motion.span
                          layoutId={isMobile ? "mobile-nav-indicator" : "desktop-nav-indicator"}
                          aria-hidden="true"
                          transition={
                            reduced
                              ? { duration: 0 }
                              : { type: "spring", stiffness: 520, damping: 38 }
                          }
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[var(--accent)]"
                        />
                      )}
                      <span
                        className={cn(
                          "shrink-0 transition-colors",
                          isActive ? "text-[var(--accent-text)]" : "text-[var(--text-muted)] group-hover:text-[var(--text)]"
                        )}
                      >
                        {item.icon}
                      </span>
                      {!collapsed && <span className="truncate">{t(item.label)}</span>}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Actions */}
      <div className="border-t border-[var(--border)] px-2.5 py-2.5 space-y-0.5">
        <button
          type="button"
          onClick={() => {
            setIsImportOpen(true);
            setMobileSidebarOpen(false);
          }}
          className={cn(
            "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[var(--radius-md)] text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)]/65 transition-colors cursor-pointer",
            collapsed && "justify-center px-2"
          )}
          aria-label={collapsed ? t("Import statement") : undefined}
          title={collapsed ? t("Import statement") : undefined}
        >
          <UploadCloud className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
          {!collapsed && <span className="truncate">{t("Import statement")}</span>}
        </button>

        <NavLink
          to="/app/documentation"
          onClick={() => setMobileSidebarOpen(false)}
          className={({ isActive }) => `w-full ${navLinkClass(isActive, collapsed)}`}
          aria-label={collapsed ? t("Documentation") : undefined}
          title={collapsed ? t("Documentation") : undefined}
        >
          {({ isActive }) => (
            <>
              {isActive && !collapsed && (
                <motion.span
                  layoutId={isMobile ? "mobile-nav-indicator" : "desktop-nav-indicator"}
                  aria-hidden="true"
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 520, damping: 38 }
                  }
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[var(--accent)]"
                />
              )}
              <BookOpen
                className={cn(
                  "w-4 h-4 shrink-0",
                  isActive ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]"
                )}
              />
              {!collapsed && <span className="truncate">{t("Documentation")}</span>}
            </>
          )}
        </NavLink>

        <NavLink
          to="/app/settings"
          onClick={() => setMobileSidebarOpen(false)}
          className={({ isActive }) => `w-full ${navLinkClass(isActive, collapsed)}`}
          aria-label={collapsed ? t("Settings") : undefined}
          title={collapsed ? t("Settings") : undefined}
        >
          {({ isActive }) => (
            <>
              {isActive && !collapsed && (
                <motion.span
                  layoutId={isMobile ? "mobile-nav-indicator" : "desktop-nav-indicator"}
                  aria-hidden="true"
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 520, damping: 38 }
                  }
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[var(--accent)]"
                />
              )}
              <Settings
                className={cn(
                  "w-4 h-4 shrink-0",
                  isActive ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]"
                )}
              />
              {!collapsed && <span className="truncate">{t("Settings")}</span>}
            </>
          )}
        </NavLink>
      </div>

      {/* Local Workspace Status */}
      <div className="border-t border-[var(--border)] px-2.5 py-2.5">
        <div
          className={cn(
            "flex items-center gap-2 px-2.5 py-2 rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border-subtle)]",
            collapsed && "justify-center px-2"
          )}
          title={t("Local encrypted SQLCipher workspace")}
        >
          <Lock className="w-3.5 h-3.5 text-[var(--positive)] shrink-0" />
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1 mb-0.5">
                <span className="text-[11px] font-semibold text-[var(--text)] truncate">
                  {workspace?.display_name || t("Personal Workspace")}
                </span>
                <span className="text-[10px] font-mono text-[var(--text-faint)] shrink-0">
                  {workspace?.reporting_currency || "USD"}
                </span>
              </div>
              <p className="text-[10px] text-[var(--text-faint)] truncate">
                {appInfo?.cipher_version ? t("Local · SQLCipher Encrypted") : t("Local · Desktop")}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text)]">
      <a
        href="#workspace-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-[var(--radius-md)] focus:bg-[var(--surface)] focus:border focus:border-[var(--border)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold"
      >
        {t("Skip to content")}
      </a>

      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden md:flex flex-col fixed left-0 top-0 h-full z-30 border-r border-[var(--border)] bg-[var(--surface)] transition-[width] duration-150",
          sidebarCollapsed ? "w-[72px]" : "w-[268px]"
        )}
      >
        {renderSidebar({ collapsed: sidebarCollapsed })}

        <button
          type="button"
          onClick={() => setSidebarCollapsed((v) => !v)}
          className="absolute -right-3 top-[72px] w-6 h-6 rounded-full border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--border-strong)] transition-colors shadow-xs cursor-pointer z-10"
          title={sidebarCollapsed ? t("Expand sidebar") : t("Collapse sidebar")}
          aria-label={sidebarCollapsed ? t("Expand sidebar") : t("Collapse sidebar")}
        >
          {sidebarCollapsed ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5" />
          )}
        </button>
      </aside>

      {/* Main Content Wrapper */}
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col min-h-screen transition-[margin] duration-150",
          sidebarCollapsed ? "md:ml-[72px]" : "md:ml-[268px]"
        )}
      >
        {/* Top Toolbar */}
        <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md">
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-6">
            {/* Left: Mobile Drawer Trigger & Breadcrumb */}
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <Dialog.Root open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
                <Dialog.Trigger asChild>
                  <button
                    type="button"
                    aria-label={t("Open navigation menu")}
                    className="grid size-9 cursor-pointer place-items-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)] md:hidden"
                  >
                    <Menu className="size-4.5" />
                  </button>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="fixed inset-0 z-40 bg-black/55" />
                  <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-[var(--border)] bg-[var(--surface)] shadow-xl">
                    <Dialog.Title className="sr-only">{t("Workspace navigation")}</Dialog.Title>
                    <Dialog.Description className="sr-only">
                      {t("Navigate across XakuFinance workspace sections.")}
                    </Dialog.Description>
                    {renderSidebar({ collapsed: false, isMobile: true })}
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>

              <Link to="/app/dashboard" className="md:hidden" aria-label={t("XakuFinance dashboard")}>
                <BrandLogo iconOnly iconClassName="size-7" />
              </Link>

              <div className="hidden md:flex items-center gap-2 text-xs">
                <span className="text-[var(--text-faint)] font-medium">
                  {t(currentRouteMeta.section)}
                </span>
                <span className="text-[var(--border-strong)]">/</span>
                <span className="font-semibold text-[var(--text)]">
                  {t(currentRouteMeta.label)}
                </span>
              </div>
            </div>

            {/* Right: Global Controls */}
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              {/* Dual-Currency Switcher + Manual Exchange Rate */}
              <div className="relative flex items-center">
                <div
                  className="inline-flex items-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] p-0.5 text-[11px]"
                  role="group"
                  aria-label={t("Currency display switcher")}
                >
                  {(
                    [
                      { value: "USD", label: "$ USD", short: "$" },
                      { value: "KHR", label: "៛ KHR", short: "៛" },
                      { value: "BOTH", label: "USD + KHR", short: "$+៛" },
                    ] as Array<{ value: CurrencyDisplayMode; label: string; short: string }>
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMode(opt.value)}
                      aria-pressed={mode === opt.value}
                      aria-label={
                        opt.value === "BOTH"
                          ? t("Show both currencies")
                          : t("Show {currency}", { currency: opt.value })
                      }
                      className={cn(
                        "px-2 py-1 rounded-[calc(var(--radius-md)-2px)] font-medium transition-colors cursor-pointer whitespace-nowrap",
                        mode === opt.value
                          ? "bg-[var(--accent)] text-[var(--on-accent)] font-semibold shadow-2xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text)]"
                      )}
                    >
                      <span className="hidden sm:inline">{opt.label}</span>
                      <span className="sm:hidden">{opt.short}</span>
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      saveRate.reset();
                      setDraftRate(String(usdToKhrRate));
                      setIsRatePopoverOpen((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text)] border-l border-[var(--border)] ml-0.5 cursor-pointer transition-colors"
                    title={t("Update USD to KHR exchange rate")}
                    aria-label={t("Update USD to KHR exchange rate")}
                    aria-expanded={isRatePopoverOpen}
                  >
                    <span className="hidden xl:inline">1$={usdToKhrRate.toLocaleString()}៛</span>
                    <Pencil className="w-2.5 h-2.5 text-[var(--accent-text)]" />
                  </button>
                </div>

                {isRatePopoverOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setIsRatePopoverOpen(false)}
                    />
                    <div
                      className="fixed right-3 top-14 mt-2 w-[min(18rem,calc(100vw-1.5rem))] md:absolute md:right-0 md:top-full rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-popover)] z-40 space-y-3"
                      role="dialog"
                      aria-label={t("Manual Exchange Rate Editor")}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--text)]">
                          {t("USD → KHR Rate")}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDraftRate(String(DEFAULT_USD_TO_KHR))}
                          className="text-[11px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                        >
                          {t("Reset ({rate})", { rate: DEFAULT_USD_TO_KHR.toLocaleString() })}
                        </button>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!saveRate.isPending) saveRate.mutate(draftRate.trim());
                        }}
                        className="space-y-2.5"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-[var(--text-muted)] shrink-0">
                            $1 =
                          </span>
                          <input
                            type="number"
                            min="100"
                            step="any"
                            required
                            disabled={saveRate.isPending}
                            value={draftRate}
                            onChange={(e) => setDraftRate(e.target.value)}
                            className="w-full rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border)] px-2.5 py-1.5 text-xs font-mono text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                            aria-label={t("Custom KHR per 1 USD rate")}
                          />
                          <span className="text-xs font-mono text-[var(--text-muted)] shrink-0">
                            ៛
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {[4000, 4050, 4100, 4150].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setDraftRate(String(preset))}
                              className={cn(
                                "px-2 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-mono border cursor-pointer transition-colors",
                                usdToKhrRate === preset
                                  ? "bg-[var(--accent)] text-[var(--on-accent)] border-transparent font-semibold"
                                  : "bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                              )}
                            >
                              {preset.toLocaleString()}៛
                            </button>
                          ))}
                        </div>

                        {saveRate.error && (
                          <p role="alert" className="text-xs text-[var(--negative)]">
                            {saveRate.error.message}
                          </p>
                        )}
                        <div className="flex justify-end gap-2 pt-1">
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => setIsRatePopoverOpen(false)}
                          >
                            {t("Cancel")}
                          </Button>
                          <Button
                            type="submit"
                            variant="primary"
                            size="xs"
                            loading={saveRate.isPending}
                          >
                            {t("Save rate")}
                          </Button>
                        </div>
                      </form>
                    </div>
                  </>
                )}
              </div>

              {/* Global Record CTA */}
              <Button
                variant="primary"
                size="sm"
                leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
                onClick={() => setIsRecordOpen(true)}
                className="hidden sm:inline-flex"
                title={t("Record a new transaction")}
              >
                {t("Record")}
              </Button>

              {/* Command Palette Trigger */}
              <button
                type="button"
                onClick={() => {
                  setCommandQuery("");
                  setSelectedCmdIdx(0);
                  setIsCommandOpen(true);
                }}
                className="inline-flex h-8 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--border-strong)] px-2.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                ref={searchTrigger}
                aria-label={t("Quick jump")}
                aria-keyshortcuts="Control+k Meta+k"
                title={t("Quick jump (Ctrl+K)")}
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">{t("Quick jump")}</span>
                <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded-[4px] bg-[var(--surface)] border border-[var(--border)] text-[var(--text-faint)]">
                  Ctrl K
                </kbd>
              </button>

              {ledgerReconcile && !ledgerReconcile.balanced && (
                <Link
                  to="/app/settings"
                  className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--negative-border)] bg-[var(--negative-bg)] px-2 py-1 text-[11px] font-medium text-[var(--negative)]"
                >
                  <AlertTriangle className="w-3 h-3" />
                  <span>{t("Review ledger")}</span>
                </Link>
              )}

              {lockStatus?.enabled && (
                <Button
                  variant="subtle"
                  size="sm"
                  leftIcon={<Lock className="w-3 h-3 text-[var(--accent-text)]" />}
                  onClick={() => void lockAppNow().then(() => refetchLock())}
                  title={t("Lock application screen")}
                >
                  <span className="hidden sm:inline">{t("Lock")}</span>
                </Button>
              )}

              <NotificationBell />
              <LanguageSwitcher className="hidden sm:inline-flex" />
              <AnimatedThemeToggler />
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main
          ref={mainRef}
          tabIndex={-1}
          id="workspace-content"
          className="mx-auto w-full min-w-0 max-w-[90rem] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7 focus:outline-none"
        >
          <PageFadeIn key={location.pathname}>
            <Outlet />
          </PageFadeIn>
        </main>
      </div>

      {/* Quick Action & Navigation Command Palette */}
      <Dialog.Root open={isCommandOpen} onOpenChange={setIsCommandOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
          <Dialog.Content
            className="fixed left-1/2 top-[12dvh] z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)] focus:outline-none"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              searchTrigger.current?.focus();
            }}
          >
            <Dialog.Title className="sr-only">{t("Quick jump")}</Dialog.Title>
            <Dialog.Description className="sr-only">
              {t("Search workspace pages and quick actions.")}
            </Dialog.Description>
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border)]">
              <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                aria-label={t("Search pages and actions")}
                value={commandQuery}
                onChange={(e) => {
                  setCommandQuery(e.target.value);
                  setSelectedCmdIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" && commandOptions.length > 0) {
                    e.preventDefault();
                    setSelectedCmdIdx((i) => Math.min(commandOptions.length - 1, i + 1));
                  } else if (e.key === "ArrowUp" && commandOptions.length > 0) {
                    e.preventDefault();
                    setSelectedCmdIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === "Enter" && commandOptions[safeSelectedIdx]) {
                    e.preventDefault();
                    commandOptions[safeSelectedIdx].action();
                    setIsCommandOpen(false);
                  }
                }}
                placeholder={t("Search pages and actions...")}
                className="w-full bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsCommandOpen(false)}
                className="text-[10px] font-mono px-1.5 py-0.5 rounded-[4px] bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-muted)] cursor-pointer"
              >
                Esc
              </button>
            </div>

            <div className="max-h-[min(22rem,65dvh)] overflow-y-auto p-2 space-y-0.5">
              {commandOptions.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                  {t("No matching navigation pages or actions found.")}
                </div>
              ) : (
                commandOptions.map((item, idx) => {
                  const isSelected = idx === safeSelectedIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedCmdIdx(idx)}
                      onClick={() => {
                        item.action();
                        setIsCommandOpen(false);
                      }}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[var(--radius-md)] text-left transition-colors cursor-pointer",
                        isSelected
                          ? "bg-[var(--surface-raised)] border border-[var(--border)]"
                          : "hover:bg-[var(--surface-raised)]/60 border border-transparent"
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-[var(--radius-md)] bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                          {item.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text)] truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[var(--text-faint)] truncate">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
                          {item.group}
                        </span>
                        {isSelected && (
                          <CornerDownLeft className="w-3 h-3 text-[var(--accent-text)]" />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Global Quick Record Transaction Drawer */}
      <CreateTransactionDrawer isOpen={isRecordOpen} onClose={() => setIsRecordOpen(false)} />

      {/* Global CSV Statement Import Dialog */}
      <ImportWizardDialog open={isImportOpen} onOpenChange={setIsImportOpen} accounts={accounts} />

      {/* Global Categories & Tags Manager */}
      <CategoryTagManagerDialog open={isCatTagOpen} onOpenChange={setIsCatTagOpen} />
    </div>
  );
};
