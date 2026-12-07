import React, { Suspense, lazy } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppShellLayout } from "./app-shell-layout";
import { isTauriRuntime } from "@/lib/ipc/client";

const LandingPage = lazy(() =>
  import("@/features/landing/landing-page").then((m) => ({
    default: m.LandingPage,
  }))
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
  <div className="min-h-[40vh] flex items-center justify-center text-xs text-[var(--text-muted)]">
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
    element: <AppShellLayout />,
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
