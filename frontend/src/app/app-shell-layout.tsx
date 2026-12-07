import React, { useEffect, useMemo, useState } from "react";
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
  CheckCircle2,
  CornerDownLeft,
  Pencil,
  Lock,
} from "lucide-react";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { BrandLogo } from "@/components/brand-logo";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { ImportWizardDialog } from "@/features/imports/components/import-wizard-dialog";
import { CategoryTagManagerDialog } from "@/features/categories/components/category-tag-manager-dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { isTauriRuntime } from "@/lib/ipc/client";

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
        label: "Accounts",
        section: "Finance",
        icon: <Wallet className="w-4 h-4" />,
        keywords: "balances ledger wallets bank checking",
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
        label: "Debts",
        section: "Planning",
        icon: <CreditCard className="w-4 h-4" />,
        keywords: "liabilities loans payoff apr",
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
  { to: "/app/settings", label: "Settings & Backup", section: "Workspace" },
];

const navLinkClass = (isActive: boolean, collapsed: boolean) =>
  `relative flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150 ${
    isActive
      ? "bg-[var(--accent)]/14 text-[var(--accent-text)] border border-[var(--accent)]/30 font-semibold shadow-2xs"
      : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] border border-transparent"
  } ${collapsed ? "justify-center px-2" : ""}`;

export const AppShellLayout: React.FC = () => {
  const { appInfo, workspace, isInitialized, isLoading, error } = useWorkspace();
  const { mode, setMode, usdToKhrRate, setUsdToKhrRate } = useCurrency();
  const location = useLocation();
  const navigate = useNavigate();
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isCatTagOpen, setIsCatTagOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const queryClient = useQueryClient();
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [isRatePopoverOpen, setIsRatePopoverOpen] = useState(false);
  const [draftRate, setDraftRate] = useState(String(usdToKhrRate));
  const [unlockSecret, setUnlockSecret] = useState("");
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);

  const persistFxRate = (nextRate: number) => {
    setUsdToKhrRate(nextRate);
    if (isTauriRuntime()) {
      void upsertExchangeRate({
        base_currency: "USD",
        quote_currency: "KHR",
        rate: String(nextRate),
        effective_date: new Date().toISOString().slice(0, 10),
        source: "manual",
      })
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
          queryClient.invalidateQueries({ queryKey: ["analytics"] });
          queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
        })
        .catch(() => {});
    }
  };

  const { data: lockStatus, refetch: refetchLock } = useQuery({
    queryKey: ["settings", "app-lock"],
    queryFn: getAppLockStatus,
    enabled: isInitialized && isTauriRuntime(),
    retry: false,
  });

  useEffect(() => {
    if (!isInitialized || !isTauriRuntime() || lockStatus?.locked) return;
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
  }, [isInitialized, lockStatus?.locked, queryClient]);

  const { data: accounts = [] } = useQuery({
    queryKey: queryKeys.accounts.list(false),
    queryFn: () => getAccounts(false),
    enabled: isInitialized && !lockStatus?.locked,
  });

  const { data: ledgerReconcile } = useQuery({
    queryKey: ["ledger", "reconcile"],
    queryFn: reconcileLedger,
    enabled: isInitialized && !lockStatus?.locked,
    staleTime: 30_000,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setIsCommandOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const currentRouteMeta = useMemo(() => {
    const allItems = [...NAV_GROUPS.flatMap((g) => g.items), ...EXTRA_ROUTES];
    const match = allItems.find((item) => location.pathname.startsWith(item.to));
    return match || { section: "Workspace", label: "Financial Control" };
  }, [location.pathname]);

  const commandOptions = useMemo(() => {
    const navCommands = [
      ...NAV_GROUPS.flatMap((g) =>
        g.items.map((item) => ({
          id: `nav-${item.to}`,
          title: item.label,
          subtitle: `${item.section} view`,
          keywords: `${item.label} ${item.section} ${item.keywords || ""}`,
          icon: item.icon,
          group: "Navigate",
          action: () => navigate(item.to),
        }))
      ),
      {
        id: "nav-settings",
        title: "Settings & Backup",
        subtitle: "Preferences, Encryption, Backup & Storage",
        keywords: "settings profile workspace security backup restore privacy export",
        icon: <Settings className="w-4 h-4" />,
        group: "Navigate",
        action: () => navigate("/app/settings"),
      },
    ];

    const quickActions = [
      {
        id: "action-new-tx",
        title: "Record New Transaction",
        subtitle: "Post expense, income, or multi-category split",
        keywords: "new add record transaction expense income split",
        icon: <PlusCircle className="w-4 h-4 text-[var(--accent-text)]" />,
        group: "Quick Action",
        action: () => navigate("/app/transactions?action=new"),
      },
      {
        id: "action-import-csv",
        title: "Import Bank Statement CSV",
        subtitle: "Open 4-step mapping & duplicate review wizard",
        keywords: "import csv upload bank statement",
        icon: <UploadCloud className="w-4 h-4 text-[var(--accent-text)]" />,
        group: "Quick Action",
        action: () => setIsImportOpen(true),
      },
      {
        id: "action-cat-tags",
        title: "Manage Categories & Tags",
        subtitle: "Create, rename, or organize expense/income categories and tags",
        keywords: "categories tags taxonomy labels",
        icon: <Settings className="w-4 h-4 text-[var(--accent-text)]" />,
        group: "Quick Action",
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
  }, [commandQuery, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-xs">
        <div className="flex flex-col items-center gap-3">
          <div className="w-6 h-6 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
          <span className="text-[var(--text-muted)]">Opening encrypted local workspace...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] px-4">
        <div className="max-w-md w-full rounded-2xl border border-[var(--negative-border)] bg-[var(--surface)] p-6 space-y-3">
          <h1 className="text-base font-semibold text-[var(--negative)]">
            Unable to Open Local Financial Vault
          </h1>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{error}</p>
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
        setUnlockError(err instanceof Error ? err.message : "Incorrect PIN or password.");
      } finally {
        setIsUnlocking(false);
      }
    };

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0b0e11] text-[var(--text)] px-4">
        <div className="max-w-sm w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl space-y-5">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="p-3 rounded-xl bg-gold/10 border border-gold/30 text-gold">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-main">XakuFinance is Locked</h1>
            <p className="text-xs text-muted">
              Enter your local {lockStatus.mode === "password" ? "password" : "PIN"} to access your workspace.
            </p>
          </div>
          {unlockError && (
            <div className="p-2.5 rounded-lg bg-[var(--negative-bg)] border border-[var(--negative-border)] text-xs text-[var(--negative)] text-center">
              {unlockError}
            </div>
          )}
          <form onSubmit={handleUnlock} className="space-y-3">
            <input
              type="password"
              value={unlockSecret}
              onChange={(e) => setUnlockSecret(e.target.value)}
              placeholder={lockStatus.mode === "password" ? "Enter password" : "Enter PIN"}
              autoFocus
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] text-sm text-main text-center tracking-widest focus:outline-none focus:border-gold"
            />
            <button
              type="submit"
              disabled={isUnlocking}
              className="w-full py-2.5 rounded-xl bg-gold text-black font-semibold text-sm hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {isUnlocking ? "Verifying..." : "Unlock Vault"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const SidebarContent = ({ collapsed, isMobile }: { collapsed: boolean; isMobile?: boolean }) => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div
        className={`flex items-center justify-between border-b border-[var(--border)] h-16 px-4 ${
          collapsed ? "justify-center px-2" : ""
        }`}
      >
        <Link
          to="/app/dashboard"
          className="flex items-center group shrink-0"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <BrandLogo
            iconOnly={collapsed}
            iconClassName={
              collapsed
                ? "w-9 h-9 group-hover:scale-105 transition-transform"
                : "w-10 h-10 group-hover:scale-105 transition-transform"
            }
            textClassName="text-lg"
          />
        </Link>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
            title="Close menu"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-5" aria-label="Workspace Navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-faint)]">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileSidebarOpen(false)}
                  className={({ isActive }) => navLinkClass(isActive, collapsed)}
                  title={collapsed ? item.label : undefined}
                >
                  <span className="shrink-0">{item.icon}</span>
                  {!collapsed && <span>{item.label}</span>}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Actions */}
      <div className="border-t border-[var(--border)] px-2 py-3 space-y-0.5">
        <button
          type="button"
          onClick={() => {
            setIsImportOpen(true);
            setMobileSidebarOpen(false);
          }}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] transition-all cursor-pointer ${
            collapsed ? "justify-center px-2" : ""
          }`}
          title={collapsed ? "Import CSV" : undefined}
        >
          <UploadCloud className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
          {!collapsed && <span>Import CSV</span>}
        </button>

        <NavLink
          to="/app/settings"
          onClick={() => setMobileSidebarOpen(false)}
          className={({ isActive }) => `w-full ${navLinkClass(isActive, collapsed)}`}
          title={collapsed ? "Settings" : undefined}
        >
          <Settings className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Settings</span>}
        </NavLink>
      </div>

      {/* Local Workspace Status */}
      <div className="border-t border-[var(--border)] px-2 py-3">
        <div
          className={`flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--surface-raised)] ${
            collapsed ? "justify-center px-2" : ""
          }`}
          title="Local encrypted SQLCipher workspace"
        >
          <Lock className="w-3.5 h-3.5 text-[var(--positive)] shrink-0" />
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1 mb-0.5">
                <span className="text-[11px] font-medium text-[var(--text)] truncate">
                  {workspace?.display_name || "Personal Workspace"}
                </span>
                <span className="text-[10px] font-mono text-[var(--text-faint)]">
                  ({workspace?.reporting_currency || "USD"})
                </span>
              </div>
              <p className="text-[10px] text-[var(--text-faint)] truncate">
                Local · {appInfo?.cipher_version ? "Encrypted" : "Desktop"}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text)] transition-colors duration-200">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col fixed left-0 top-0 h-full z-30 border-r border-[var(--border)] bg-[var(--surface)] transition-all duration-200 ${
          sidebarCollapsed ? "w-16" : "w-60"
        }`}
      >
        <SidebarContent collapsed={sidebarCollapsed} />

        {/* Collapse Toggle */}
        <button
          type="button"
          onClick={() => setSidebarCollapsed((v) => !v)}
          className="absolute -right-3 top-20 w-6 h-6 rounded-full border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] transition-all shadow-xs cursor-pointer z-10"
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {sidebarCollapsed ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5" />
          )}
        </button>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}
      <aside
        className={`md:hidden fixed left-0 top-0 h-full z-50 w-64 border-r border-[var(--border)] bg-[var(--surface)] transition-transform duration-200 ${
          mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <SidebarContent collapsed={false} isMobile={true} />
      </aside>

      {/* Main Area */}
      <div
        className={`flex-1 flex flex-col min-h-screen transition-all duration-200 ${
          sidebarCollapsed ? "md:ml-16" : "md:ml-60"
        }`}
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md">
          <div className="h-16 px-4 sm:px-6 flex items-center justify-between gap-3">
            {/* Mobile hamburger & logo */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="md:hidden flex items-center justify-center w-8 h-8 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Open navigation menu"
              >
                <Menu className="w-4 h-4" />
              </button>

              <Link to="/app/dashboard" className="md:hidden flex items-center group">
                <BrandLogo
                  iconClassName="w-10 h-10 sm:w-12 sm:h-12"
                  textClassName="text-lg sm:text-xl"
                />
              </Link>

              {/* Desktop Dynamic Breadcrumb */}
              <div className="hidden md:flex items-center gap-2 text-xs">
                <span className="text-[var(--text-faint)] font-medium">
                  {currentRouteMeta.section}
                </span>
                <span className="text-[var(--text-faint)]">/</span>
                <span className="font-semibold text-[var(--text)]">
                  {currentRouteMeta.label}
                </span>
              </div>
            </div>

            {/* Right controls */}
            <div className="flex items-center gap-2 sm:gap-2.5">
              {/* Interactive Dual-Currency Switcher ($ USD | ៛ KHR | Both) + Manual Exchange Rate */}
              <div className="relative flex items-center gap-1.5">
                <div
                  className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-0.5 text-[11px]"
                  role="group"
                  aria-label="Currency display switcher"
                >
                  {(
                    [
                      { value: "USD", label: "$ USD", short: "$" },
                      { value: "KHR", label: "៛ KHR", short: "៛" },
                      { value: "BOTH", label: "$ + ៛ Both", short: "$+៛" },
                    ] as Array<{ value: CurrencyDisplayMode; label: string; short: string }>
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMode(opt.value)}
                      className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        mode === opt.value
                          ? "bg-gold shadow-xs font-semibold"
                          : "text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      <span className="hidden sm:inline">{opt.label}</span>
                      <span className="sm:hidden">{opt.short}</span>
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      setDraftRate(String(usdToKhrRate));
                      setIsRatePopoverOpen((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text)] border-l border-[var(--border)] ml-0.5 cursor-pointer transition-colors"
                    title="Update USD to KHR exchange rate manually"
                    aria-label="Update USD to KHR exchange rate"
                  >
                    <span className="hidden md:inline">1$={usdToKhrRate.toLocaleString()}៛</span>
                    <Pencil className="w-2.5 h-2.5 text-gold" />
                  </button>
                </div>

                {isRatePopoverOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setIsRatePopoverOpen(false)}
                    />
                    <div
                      className="absolute right-0 top-full mt-2 w-72 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl z-40 space-y-3"
                      role="dialog"
                      aria-label="Manual Exchange Rate Editor"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-main">
                          USD → KHR Exchange Rate
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            persistFxRate(DEFAULT_USD_TO_KHR);
                            setDraftRate(String(DEFAULT_USD_TO_KHR));
                          }}
                          className="text-[10px] text-gold hover:underline cursor-pointer"
                        >
                          Reset ({DEFAULT_USD_TO_KHR.toLocaleString()})
                        </button>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const parsed = parseFloat(draftRate);
                          if (Number.isFinite(parsed) && parsed > 0) {
                            persistFxRate(parsed);
                            setIsRatePopoverOpen(false);
                          }
                        }}
                        className="space-y-2.5"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-muted shrink-0">$1 =</span>
                          <input
                            type="number"
                            min="100"
                            step="any"
                            value={draftRate}
                            onChange={(e) => setDraftRate(e.target.value)}
                            className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-2.5 py-1.5 text-xs font-mono text-main focus:border-[var(--accent)] focus:outline-none"
                            aria-label="Custom KHR per 1 USD rate"
                          />
                          <span className="text-xs font-mono text-muted shrink-0">៛</span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {[4000, 4050, 4100, 4150].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                setDraftRate(String(preset));
                                persistFxRate(preset);
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
                                usdToKhrRate === preset
                                  ? "bg-gold border-transparent font-semibold"
                                  : "bg-[var(--surface-raised)] border-[var(--border)] text-muted hover:text-main"
                              }`}
                            >
                              {preset.toLocaleString()}៛
                            </button>
                          ))}
                        </div>

                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setIsRatePopoverOpen(false)}
                            className="px-2.5 py-1 text-[11px] text-muted hover:text-main cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="px-3 py-1 rounded-lg bg-gold text-[11px] font-semibold cursor-pointer"
                          >
                            Apply Rate
                          </button>
                        </div>
                      </form>
                    </div>
                  </>
                )}
              </div>

              {/* Quick New Transaction CTA */}
              <button
                type="button"
                onClick={() => navigate("/app/transactions?action=new")}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-gold px-3 py-1.5 text-xs font-semibold shadow-xs cursor-pointer transition-transform active:scale-[0.98]"
                title="Record a new transaction"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Record</span>
              </button>

              {/* Quick Command Palette Trigger */}
              <button
                type="button"
                onClick={() => {
                  setCommandQuery("");
                  setIsCommandOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface-hover)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title="Open Quick Command Palette (Ctrl/Cmd + K)"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Quick jump</span>
                <kbd className="hidden md:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-faint)]">
                  ⌘K
                </kbd>
              </button>

              {/* Live Ledger Reconciliation Pill */}
              {ledgerReconcile && !ledgerReconcile.balanced ? (
                <button
                  type="button"
                  onClick={() => navigate("/app/settings")}
                  className="hidden xl:inline-flex items-center gap-1.5 rounded-lg bg-[var(--negative-bg)] border border-[var(--negative-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--negative)] cursor-pointer"
                  title="Ledger reconciliation drift detected"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Drift Detected</span>
                </button>
              ) : (
                <span
                  className="hidden xl:inline-flex items-center gap-1.5 rounded-lg bg-[var(--positive-bg)] border border-[var(--positive-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--positive)]"
                  title={
                    ledgerReconcile
                      ? `Verified ${ledgerReconcile.checked_entries} journal entries · 0 drift`
                      : "Double-entry ledger verified"
                  }
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>0 Drift · Reconciled</span>
                </span>
              )}

              {lockStatus?.enabled && (
                <button
                  type="button"
                  onClick={() => void lockAppNow().then(() => refetchLock())}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-main cursor-pointer"
                  title="Lock application screen"
                >
                  <Lock className="w-3 h-3 text-gold" />
                  <span className="hidden sm:inline">Lock</span>
                </button>
              )}

              {workspace && (
                <span className="hidden lg:inline-flex items-center gap-1 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-2.5 py-1 text-[11px] text-[var(--text-muted)] font-medium">
                  <Shield className="w-3 h-3 text-[var(--accent-text)]" />
                  <span>{workspace.display_name}</span>
                  <span className="font-mono text-[var(--text-faint)]">
                    ({workspace.reporting_currency})
                  </span>
                </span>
              )}
              <NotificationBell />
              <AnimatedThemeToggler variant="circle" />
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 px-4 sm:px-6 py-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Quick Action & Navigation Command Palette */}
      {isCommandOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setIsCommandOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Quick Command Palette"
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border)]">
              <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                autoFocus
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && commandOptions.length > 0) {
                    e.preventDefault();
                    commandOptions[0].action();
                    setIsCommandOpen(false);
                  }
                }}
                placeholder="Type a command or jump to page (e.g. analytics, budgets, record)..."
                className="w-full bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsCommandOpen(false)}
                className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-muted)] cursor-pointer"
              >
                ESC
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {commandOptions.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                  No matching navigation pages or actions found.
                </div>
              ) : (
                commandOptions.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      item.action();
                      setIsCommandOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                      idx === 0
                        ? "bg-[var(--surface-raised)] border border-[var(--border)]"
                        : "hover:bg-[var(--surface-raised)] border border-transparent"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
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
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
                        {item.group}
                      </span>
                      {idx === 0 && (
                        <CornerDownLeft className="w-3 h-3 text-[var(--text-faint)]" />
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global CSV Statement Import Dialog */}
      <ImportWizardDialog
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        accounts={accounts}
      />

      {/* Global Categories & Tags Manager */}
      <CategoryTagManagerDialog
        open={isCatTagOpen}
        onOpenChange={setIsCatTagOpen}
      />
    </div>
  );
};
