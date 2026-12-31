import React, { Suspense, lazy } from "react";
import { createBrowserRouter, isRouteErrorResponse, Link, Navigate, useRouteError } from "react-router-dom";
import { BrandLogo } from "@/components/brand-logo";
import { isTauriRuntime } from "@/lib/ipc/client";
import { useI18n } from "@/lib/i18n/i18n-context";

const LandingPage = lazy(() =>
  import("@/features/landing/landing-page").then((m) => ({
    default: m.LandingPage,
  }))
);

const AppShellLayout = lazy(() =>
  import("./app-shell-layout").then((m) => ({ default: m.AppShellLayout }))
);

const DesktopEntry: React.FC = () => {
  const { t } = useI18n();
  return isTauriRuntime() ? (
    withSuspense(<AppShellLayout />)
  ) : (
    <main className="grid min-h-dvh place-items-center bg-[var(--bg)] px-5">
      <div className="w-full max-w-md rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-7 sm:p-8 shadow-[var(--shadow-md)]">
        <Link to="/" aria-label={t("XakuFinance home")}>
          <BrandLogo />
        </Link>
        <h1 className="mt-6 font-display text-xl font-bold text-[var(--text)]">
          {t("Open your desktop workspace")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
          {t("Your accounts and double-entry ledger are stored locally on your device inside an encrypted SQLCipher vault. Install or open the XakuFinance desktop app to manage them.")}
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link
            to="/download#download"
            className="inline-flex h-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent)] px-4 text-xs sm:text-sm font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] transition-colors"
          >
            {t("Download XakuFinance")}
          </Link>
          <Link
            to="/"
            className="inline-flex h-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] px-4 text-xs sm:text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors"
          >
            {t("View product demo")}
          </Link>
        </div>
      </div>
    </main>
  );
};

const DashboardPage = lazy(() =>
  import("@/features/dashboard/pages/dashboard-page").then((m) => ({
    default: m.DashboardPage,
  }))
);
const StatementSheet = lazy(() =>
  import("@/features/accounts/components/statement-sheet").then((m) => ({
    default: m.StatementSheet,
  }))
);
const TransactionsPage = lazy(() =>
  import("@/features/transactions/pages/transactions-page").then((m) => ({
    default: m.TransactionsPage,
  }))
);
const BudgetsPage = lazy(() =>
  import("@/features/budgets/pages/budgets-page").then((m) => ({ default: m.BudgetsPage }))
);
const SavingsPage = lazy(() =>
  import("@/features/savings/pages/savings-page").then((m) => ({ default: m.SavingsPage }))
);
const DebtsPage = lazy(() =>
  import("@/features/debts/pages/debts-page").then((m) => ({ default: m.DebtsPage }))
);
const EmergencyFundPage = lazy(() =>
  import("@/features/emergency-fund/pages/emergency-fund-page").then((m) => ({
    default: m.EmergencyFundPage,
  }))
);
const AnalyticsPage = lazy(() =>
  import("@/features/analytics/pages/analytics-page").then((m) => ({
    default: m.AnalyticsPage,
  }))
);
const SettingsPage = lazy(() =>
  import("@/features/settings/pages/settings-page").then((m) => ({ default: m.SettingsPage }))
);
const DocumentationPage = lazy(() =>
  import("@/features/docs/pages/documentation-page").then((m) => ({
    default: m.DocumentationPage,
  }))
);

const PageLoader: React.FC = () => {
  const { t } = useI18n();
  return (
    <div
      role="status"
      className="min-h-[40vh] flex items-center justify-center text-xs text-[var(--text-muted)]"
    >
      <div className="flex items-center gap-2.5">
        <div className="w-4 h-4 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
        <span>{t("Loading view...")}</span>
      </div>
    </div>
  );
};

const withSuspense = (node: React.ReactNode) => (
  <Suspense fallback={<PageLoader />}>{node}</Suspense>
);

const RootEntry: React.FC = () =>
  isTauriRuntime() ? (
    <Navigate to="/app/dashboard" replace />
  ) : (
    withSuspense(<LandingPage />)
  );

const RouteErrorFallback: React.FC = () => {
  const { t } = useI18n();
  const error = useRouteError();
  const detail = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
    ? error.message
    : t("An unexpected interface error occurred.");

  return (
    <main className="grid min-h-[60vh] place-items-center bg-[var(--bg)] px-5 py-12">
      <div className="w-full max-w-md rounded-[var(--radius-xl)] border border-[var(--negative-border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-md)] space-y-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-lg font-bold text-[var(--negative)]">
            {t("View encountered an error")}
          </h1>
          <p className="text-xs font-mono text-[var(--text-muted)] break-words">{detail}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
          >
            {t("Reload View")}
          </button>
          <Link
            to="/app/dashboard"
            className="inline-flex h-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] px-4 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors"
          >
            {t("Back to Dashboard")}
          </Link>
        </div>
      </div>
    </main>
  );
};

export const router = createBrowserRouter([
  {
    path: "/",
    element: <RootEntry />,
    errorElement: <RouteErrorFallback />,
  },
  {
    path: "/download",
    element: withSuspense(<LandingPage />),
  },
  {
    path: "/landing",
    element: withSuspense(<LandingPage />),
  },
  {
    path: "/welcome",
    element: <Navigate to="/" replace />,
  },
  {
    path: "/app",
    element: <DesktopEntry />,
    errorElement: <RouteErrorFallback />,
    children: [
      {
        index: true,
        element: <Navigate to="/app/dashboard" replace />,
      },
      {
        path: "dashboard",
        element: withSuspense(<DashboardPage />),
      },
      {
        path: "accounts",
        element: withSuspense(<StatementSheet />),
      },
      {
        path: "transactions",
        element: withSuspense(<TransactionsPage />),
      },
      {
        path: "budgets",
        element: withSuspense(<BudgetsPage />),
      },
      {
        path: "savings",
        element: withSuspense(<SavingsPage />),
      },
      {
        path: "debts",
        element: withSuspense(<DebtsPage />),
      },
      {
        path: "emergency-fund",
        element: withSuspense(<EmergencyFundPage />),
      },
      {
        path: "analytics",
        element: withSuspense(<AnalyticsPage />),
      },
      {
        path: "settings",
        element: withSuspense(<SettingsPage />),
      },
      {
        path: "documentation",
        element: withSuspense(<DocumentationPage />),
      },
    ],
  },
  {
    path: "/settings",
    element: <Navigate to="/app/settings" replace />,
  },
  {
    path: "/dashboard",
    element: <Navigate to="/app/dashboard" replace />,
  },
  {
    path: "/accounts",
    element: <Navigate to="/app/accounts" replace />,
  },
  {
    path: "/transactions",
    element: <Navigate to="/app/transactions" replace />,
  },
  {
    path: "/budgets",
    element: <Navigate to="/app/budgets" replace />,
  },
  {
    path: "/savings",
    element: <Navigate to="/app/savings" replace />,
  },
  {
    path: "/debts",
    element: <Navigate to="/app/debts" replace />,
  },
  {
    path: "/emergency-fund",
    element: <Navigate to="/app/emergency-fund" replace />,
  },
  {
    path: "/analytics",
    element: <Navigate to="/app/analytics" replace />,
  },
  {
    path: "/documentation",
    element: <Navigate to="/app/documentation" replace />,
  },
  {
    path: "*",
    element: <Navigate to="/" replace />,
  },
]);
