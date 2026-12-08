import React, { Suspense, lazy } from "react";
import { createBrowserRouter, Link, Navigate } from "react-router-dom";
import { BrandLogo } from "@/components/brand-logo";
import { isTauriRuntime } from "@/lib/ipc/client";

const LandingPage = lazy(() =>
  import("@/features/landing/landing-page").then((m) => ({
    default: m.LandingPage,
  }))
);

const AppShellLayout = lazy(() =>
  import("./app-shell-layout").then((m) => ({ default: m.AppShellLayout }))
);

const DesktopEntry = () =>
  isTauriRuntime() ? withSuspense(<AppShellLayout />) : (
    <main className="grid min-h-dvh place-items-center px-5">
      <div className="w-full max-w-md rounded-2xl border border-subtle bg-surface p-7 sm:p-9">
        <Link to="/" aria-label="XakuFinance home"><BrandLogo /></Link>
        <h1 className="mt-6 font-display text-2xl font-bold">Open your desktop workspace</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Your accounts and transactions are stored on your device. Install or open XakuFinance to manage them.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/download#download" className="rounded-lg bg-gold px-4 py-2.5 text-sm font-semibold">Download XakuFinance</Link>
          <Link to="/" className="rounded-lg border border-subtle px-4 py-2.5 text-sm font-medium">View product demo</Link>
        </div>
      </div>
    </main>
  );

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

const PageLoader: React.FC = () => (
  <div role="status" className="min-h-[40vh] flex items-center justify-center text-xs text-[var(--text-muted)]">
    <div className="flex items-center gap-2.5">
      <div className="w-4 h-4 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
      <span>Loading view...</span>
    </div>
  </div>
);

const withSuspense = (node: React.ReactNode) => (
  <Suspense fallback={<PageLoader />}>{node}</Suspense>
);

const RootEntry: React.FC = () =>
  isTauriRuntime() ? (
    <Navigate to="/app/dashboard" replace />
  ) : (
    withSuspense(<LandingPage />)
  );

export const router = createBrowserRouter([
  {
    path: "/",
    element: <RootEntry />,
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
    path: "*",
    element: <Navigate to="/" replace />,
  },
]);
