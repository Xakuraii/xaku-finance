import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, PieChart, AlertCircle } from "lucide-react";
import { fetchBudgets, fetchBudgetOverview } from "../api/budgets-api";
import { fetchCategories } from "@/features/categories/api";
import { Budget } from "../types";
import { BudgetCard } from "./budget-card";
import { CreateBudgetDialog } from "./create-budget-dialog";
import {
  Button,
  EmptyState,
  ErrorState,
  MetricCard,
  PageHeader,
  SegmentedControl,
  Skeleton,
} from "@/components/ui";
import {
  formatDualAmount,
  useCurrency,
} from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";

export const BudgetList: React.FC = () => {
  const { t } = useI18n();
  const { mode, dualPrimary, usdToKhrRate } = useCurrency();
  const primaryCurrency = mode === "KHR" || (mode === "BOTH" && dualPrimary === "KHR") ? "KHR" : "USD";
  const formatOverviewDual = (raw: string, curr: string) =>
    formatDualAmount(raw, curr, mode, usdToKhrRate);
  const [showArchived, setShowArchived] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);

  const {
    data: budgets = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["budgets", showArchived],
    queryFn: () => fetchBudgets(showArchived),
  });

  const { data: overview } = useQuery({
    queryKey: ["budget-overview", primaryCurrency],
    queryFn: () => fetchBudgetOverview(primaryCurrency),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => fetchCategories(),
  });

  const handleOpenCreate = () => {
    setEditingBudget(null);
    setDialogOpen(true);
  };

  const handleEdit = (budget: Budget) => {
    setEditingBudget(budget);
    setDialogOpen(true);
  };

  const visibleBudgets = showArchived
    ? budgets.filter((b) => b.is_archived)
    : budgets.filter((b) => !b.is_archived);

  const overBudgetCount = visibleBudgets.filter(
    (b) => b.current_period?.health_status === "over_budget"
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Budgets & Spending Limits")}
        subtitle={t(
          "Track monthly envelopes, rollover balances, and flexible allowances feeding Safe-to-Spend."
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <SegmentedControl
              value={showArchived ? "archived" : "active"}
              onChange={(val) => setShowArchived(val === "archived")}
              options={[
                { value: "active", label: t("Active") },
                { value: "archived", label: t("Archived") },
              ]}
              ariaLabel={t("Filter budgets by status")}
            />
            <Button
              variant="primary"
              size="md"
              onClick={handleOpenCreate}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              {t("New Budget")}
            </Button>
          </div>
        }
      />

      <div className="rounded-[var(--radius-xl)] border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-2">
        <PieChart className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
        <span>
          <strong className="text-[var(--text)]">{t("How Budgets Work:")}</strong>{" "}
          {t("Set a monthly spending limit for each category (like Food or Transport). Every expense you record automatically reduces what is left so you never overspend.")}
        </span>
      </div>

      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          <MetricCard
            label={t("Total Allocated ({currency})", { currency: overview.currency })}
            value={formatOverviewDual(overview.total_budgeted, overview.currency).primary}
            secondaryValue={formatOverviewDual(overview.total_budgeted, overview.currency).secondary}
            tone="accent"
            icon={<PieChart className="w-4 h-4" />}
            hint={
              overview.budgets.length === 1
                ? t("1 tracked envelope")
                : t("{count} tracked envelopes", { count: overview.budgets.length })
            }
          />
          <MetricCard
            label={t("Total Spent ({currency})", { currency: overview.currency })}
            value={formatOverviewDual(overview.total_spent, overview.currency).primary}
            secondaryValue={formatOverviewDual(overview.total_spent, overview.currency).secondary}
            tone={overview.total_remaining_minor < 0 ? "negative" : "default"}
            icon={<PieChart className="w-4 h-4" />}
            hint={
              overview.total_budgeted_minor > 0
                ? t("{percent}% used", {
                    percent: Math.min(
                      999,
                      (overview.total_spent_minor / overview.total_budgeted_minor) * 100
                    ).toFixed(0),
                  })
                : t("No allocation yet")
            }
          />
          <MetricCard
            label={t("Remaining ({currency})", { currency: overview.currency })}
            value={formatOverviewDual(overview.total_remaining, overview.currency).primary}
            secondaryValue={formatOverviewDual(overview.total_remaining, overview.currency).secondary}
            tone={overview.total_remaining_minor >= 0 ? "positive" : "negative"}
            icon={<PieChart className="w-4 h-4" />}
            hint={
              overview.total_remaining_minor >= 0
                ? t("Available within caps")
                : t("Over allocated total")
            }
          />
          <MetricCard
            label={t("Over-Budget Alerts")}
            value={String(overBudgetCount)}
            tone={overBudgetCount > 0 ? "negative" : "positive"}
            hint={
              overBudgetCount > 0
                ? t("Envelopes exceeded limit")
                : t("All active budgets within cap")
            }
            icon={<AlertCircle className="w-4 h-4" />}
          />
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
        </div>
      ) : error ? (
        <ErrorState
          title={t("Unable to load budgets")}
          message={error instanceof Error ? error.message : t("Failed to load budget data.")}
          onRetry={() => refetch()}
        />
      ) : visibleBudgets.length === 0 ? (
        <EmptyState
          icon={<PieChart className="w-7 h-7" />}
          title={showArchived ? t("No archived budgets") : t("No active budgets yet")}
          description={
            showArchived
              ? t("Budgets you archive will appear here for reference.")
              : t(
                  "Create a category budget to monitor spending limits, carry forward positive rollovers, and fund your daily spending allowance."
                )
          }
          action={
            !showArchived ? (
              <Button
                variant="primary"
                size="md"
                onClick={handleOpenCreate}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                {t("Create First Budget")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleBudgets.map((budget) => (
            <BudgetCard key={budget.id} budget={budget} onEdit={handleEdit} />
          ))}
        </div>
      )}

      <CreateBudgetDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingBudget(null);
        }}
        categories={categories}
        defaultCurrency={primaryCurrency}
        editingBudget={editingBudget}
      />
    </div>
  );
};
