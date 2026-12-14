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
import { useCurrency } from "@/lib/currency-context";

export const BudgetList: React.FC = () => {
  const { mode } = useCurrency();
  const primaryCurrency = mode === "KHR" ? "KHR" : "USD";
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
        title="Budgets & Spending Limits"
        subtitle="Track monthly envelopes, rollover balances, and flexible allowances feeding Safe-to-Spend."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <SegmentedControl
              value={showArchived ? "archived" : "active"}
              onChange={(val) => setShowArchived(val === "archived")}
              options={[
                { value: "active", label: "Active" },
                { value: "archived", label: "Archived" },
              ]}
              ariaLabel="Filter budgets by status"
            />
            <Button
              variant="primary"
              size="md"
              onClick={handleOpenCreate}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              New Budget
            </Button>
          </div>
        }
      />

      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label={`Total Allocated (${overview.currency})`}
            value={`${overview.total_budgeted} ${overview.currency}`}
            tone="accent"
            hint={`${overview.budgets.length} tracked envelope${overview.budgets.length === 1 ? "" : "s"}`}
          />
          <MetricCard
            label={`Total Spent (${overview.currency})`}
            value={`${overview.total_spent} ${overview.currency}`}
            tone={overview.total_remaining_minor < 0 ? "negative" : "default"}
          />
          <MetricCard
            label={`Remaining (${overview.currency})`}
            value={`${overview.total_remaining} ${overview.currency}`}
            tone={overview.total_remaining_minor >= 0 ? "positive" : "negative"}
          />
          <MetricCard
            label="Over-Budget Alerts"
            value={String(overBudgetCount)}
            tone={overBudgetCount > 0 ? "negative" : "positive"}
            hint={overBudgetCount > 0 ? "Envelopes exceeded limit" : "All active budgets within cap"}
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
          title="Unable to load budgets"
          message={error instanceof Error ? error.message : "Failed to load budget data."}
          onRetry={() => refetch()}
        />
      ) : visibleBudgets.length === 0 ? (
        <EmptyState
          icon={<PieChart className="w-7 h-7" />}
          title={showArchived ? "No archived budgets" : "No active budgets yet"}
          description={
            showArchived
              ? "Budgets you archive will appear here for reference."
              : "Create a category budget to monitor spending limits, carry forward positive rollovers, and fund your daily spending allowance."
          }
          action={
            !showArchived ? (
              <Button
                variant="primary"
                size="md"
                onClick={handleOpenCreate}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Create First Budget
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
