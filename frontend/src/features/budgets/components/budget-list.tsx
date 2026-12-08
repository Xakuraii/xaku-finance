import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, PiggyBank, TrendingDown, DollarSign, Wallet } from "lucide-react";
import { fetchBudgetOverview, fetchBudgets } from "../api/budgets-api";
import { BudgetCard } from "./budget-card";
import { CreateBudgetDialog } from "./create-budget-dialog";
import { Budget, BudgetOverview } from "../types";

interface BudgetListProps {
  categories?: Array<{ id: string; name: string; kind: string }>;
  defaultCurrency?: string;
}

export const BudgetList: React.FC<BudgetListProps> = ({
  categories = [],
  defaultCurrency = "USD",
}) => {
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [requestedCurrency, setRequestedCurrency] = useState<string>();

  const { data: budgets = [], isLoading: budgetsLoading, error: listError, refetch } = useQuery<Budget[]>({
    queryKey: ["budgets", includeArchived],
    queryFn: () => fetchBudgets(includeArchived),
  });

  const currencies = [...new Set([defaultCurrency, ...budgets.filter((b) => !b.is_archived).map((b) => b.currency)])];
  const summaryCurrency = requestedCurrency && currencies.includes(requestedCurrency)
    ? requestedCurrency
    : defaultCurrency;
  const { data: overview, error: overviewError, refetch: refetchOverview } = useQuery<BudgetOverview>({
    queryKey: ["budgets", "overview", summaryCurrency],
    queryFn: () => fetchBudgetOverview(summaryCurrency),
  });

  return (
    <div className="space-y-6">
      {/* Header and Action */}
      <div className="workspace-page-header">
        <div>
          <h1 className="workspace-page-title">
            <PiggyBank className="w-6 h-6 text-gold" />
            Budgets
          </h1>
          <p className="text-xs text-muted mt-1">
            Set spending limits and see what remains this period.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="rounded border-[var(--border)] accent-[var(--accent)]"
            />
            Show archived
          </label>
          <button
            type="button"
            onClick={() => {
              setEditingBudget(null);
              setCreateDialogOpen(true);
            }}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-gold hover:opacity-90 transition-all cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New Budget
          </button>
        </div>
      </div>

      <section aria-label="Current budget totals" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold">Current budget totals</h2>
          <label className="flex items-center gap-2 text-xs text-muted">
            Totals currency
            <select
              value={summaryCurrency}
              onChange={(event) => setRequestedCurrency(event.target.value)}
              className="rounded-lg border border-subtle bg-surface px-2.5 py-2 text-main"
            >
              {currencies.map((code) => <option key={code} value={code}>{code}</option>)}
            </select>
          </label>
        </div>
        {overview ? (
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { label: "Budgeted", value: overview.total_budgeted, Icon: Wallet },
              { label: "Spent", value: overview.total_spent, Icon: TrendingDown },
              { label: "Remaining", value: overview.total_remaining, Icon: DollarSign },
            ].map(({ label, value, Icon }) => (
              <div key={label} className="rounded-xl border border-subtle bg-surface p-4">
                <dt className="flex items-center gap-2 text-xs text-muted">
                  <Icon className="size-4 text-gold" aria-hidden="true" />
                  {label}
                </dt>
                <dd className="mt-1 break-words font-tabular text-xl font-bold">
                  {value} <span className="text-xs font-normal text-muted">{overview.currency}</span>
                </dd>
              </div>
            ))}
          </dl>
        ) : overviewError ? (
          <div role="alert" className="rounded-xl border border-subtle bg-surface p-4 text-sm text-negative">
            Could not load budget totals.
            <button type="button" onClick={() => void refetchOverview()} className="ml-2 cursor-pointer font-semibold text-gold">Try again</button>
          </div>
        ) : (
          <p role="status" className="text-sm text-muted">Loading budget totals…</p>
        )}
      </section>

      {/* Budgets Grid */}
      {budgetsLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-40 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse"
            />
          ))}
        </div>
      ) : listError && budgets.length === 0 ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-surface p-4 text-sm">
          <p className="text-negative">Could not load budgets. {listError.message}</p>
          <button type="button" onClick={() => void refetch()} className="cursor-pointer font-semibold text-gold">Try again</button>
        </div>
      ) : budgets.length === 0 ? (
        <div className="py-12 text-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-raised)] text-muted">
          <PiggyBank className="w-10 h-10 mx-auto mb-3 opacity-60 text-gold" />
          <h3 className="font-semibold text-main">No active budgets</h3>
          <p className="text-xs text-muted max-w-sm mx-auto mt-1 mb-4">
            Create your first budget to monitor spending against your monthly and weekly goals.
          </p>
          <button
            type="button"
            onClick={() => setCreateDialogOpen(true)}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-gold hover:opacity-90 transition-all cursor-pointer"
          >
            Create Budget
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgets.map((b) => (
            <BudgetCard
              key={b.id}
              budget={b}
              onEdit={(target) => {
                setEditingBudget(target);
                setCreateDialogOpen(true);
              }}
            />
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <CreateBudgetDialog
        open={createDialogOpen}
        onOpenChange={(v) => {
          setCreateDialogOpen(v);
          if (!v) setEditingBudget(null);
        }}
        categories={categories}
        defaultCurrency={defaultCurrency}
        editingBudget={editingBudget}
      />
    </div>
  );
};
