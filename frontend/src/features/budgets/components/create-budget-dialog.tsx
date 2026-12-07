import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Dialog from "@radix-ui/react-dialog";
import { X, Sparkles, PlusCircle, Pencil, CalendarPlus } from "lucide-react";
import {
  createBudget,
  createFinancialPeriod,
  fetchFinancialPeriods,
  updateBudget,
} from "../api/budgets-api";
import { listCurrencies } from "@/features/settings/api/settings-api";
import { Budget } from "../types";

interface CreateBudgetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Array<{ id: string; name: string; kind: string }>;
  defaultCurrency?: string;
  editingBudget?: Budget | null;
}

export const CreateBudgetDialog: React.FC<CreateBudgetDialogProps> = ({
  open,
  onOpenChange,
  categories,
  defaultCurrency = "USD",
  editingBudget = null,
}) => {
  const queryClient = useQueryClient();
  const expenseCategories = categories.filter((c) => c.kind === "expense");
  const isEditing = Boolean(editingBudget);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [amount, setAmount] = useState("");
  const [periodType, setPeriodType] = useState<"monthly" | "weekly" | "custom">("monthly");
  const [customPeriodId, setCustomPeriodId] = useState("");
  const [showNewPeriod, setShowNewPeriod] = useState(false);
  const [newPeriodName, setNewPeriodName] = useState("");
  const [newPeriodStart, setNewPeriodStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [newPeriodEnd, setNewPeriodEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });

  const [rolloverEnabled, setRolloverEnabled] = useState(false);
  const [rolloverCap, setRolloverCap] = useState("");
  const [isFlexible, setIsFlexible] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: periods = [] } = useQuery({
    queryKey: ["financial-periods"],
    queryFn: fetchFinancialPeriods,
    enabled: open && periodType === "custom",
  });

  const { data: currencies = [] } = useQuery({
    queryKey: ["settings", "currencies"],
    queryFn: () => listCurrencies(false),
    enabled: open && !isEditing,
  });

  useEffect(() => {
    if (!open) return;
    if (editingBudget) {
      setName(editingBudget.name);
      setCategoryId(editingBudget.category.id);
      setCurrency(editingBudget.currency);
      setAmount(editingBudget.base_amount);
      setPeriodType(editingBudget.period_type);
      setRolloverEnabled(editingBudget.rollover_enabled);
      setRolloverCap(editingBudget.rollover_cap || "");
      setIsFlexible(editingBudget.is_flexible);
      setErrorMessage(null);
    } else {
      setName("");
      setAmount("");
      setCurrency(defaultCurrency);
      setPeriodType("monthly");
      setCustomPeriodId("");
      setShowNewPeriod(false);
      setRolloverEnabled(false);
      setRolloverCap("");
      setIsFlexible(true);
      setErrorMessage(null);
    }
  }, [open, editingBudget, defaultCurrency]);

  useEffect(() => {
    if (!isEditing && !categoryId && expenseCategories.length > 0) {
      setCategoryId(expenseCategories[0].id);
    }
  }, [isEditing, categoryId, expenseCategories]);

  useEffect(() => {
    if (periodType === "custom" && !customPeriodId && periods.length > 0) {
      setCustomPeriodId(periods[0].id);
    }
  }, [periodType, customPeriodId, periods]);

  const createPeriodMutation = useMutation({
    mutationFn: () =>
      createFinancialPeriod({
        name: newPeriodName.trim(),
        kind: "custom",
        start_date: newPeriodStart,
        end_date: newPeriodEnd,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["financial-periods"] });
      setCustomPeriodId(created.id);
      setShowNewPeriod(false);
      setNewPeriodName("");
      setErrorMessage(null);
    },
    onError: (err: unknown) => {
      setErrorMessage(err instanceof Error ? err.message : "Failed to create custom period.");
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingBudget) {
        return updateBudget(editingBudget.id, {
          name: name.trim(),
          amount: amount.trim(),
          rollover_enabled: rolloverEnabled,
          rollover_cap: rolloverEnabled && rolloverCap.trim() ? rolloverCap.trim() : null,
          is_flexible: isFlexible,
        });
      }
      return createBudget({
        name: name.trim(),
        category_id: categoryId,
        amount: amount.trim(),
        currency,
        period_type: periodType,
        custom_period_id: periodType === "custom" ? customPeriodId || null : null,
        rollover_enabled: rolloverEnabled,
        rollover_cap: rolloverEnabled && rolloverCap.trim() ? rolloverCap.trim() : null,
        is_flexible: isFlexible,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save budget.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage("Please enter a budget name.");
      return;
    }
    if (!isEditing && !categoryId) {
      setErrorMessage("Please select an expense category.");
      return;
    }
    if (!amount || parseFloat(amount) <= 0) {
      setErrorMessage("Please enter a positive budget amount.");
      return;
    }
    if (!isEditing && periodType === "custom" && !customPeriodId) {
      setErrorMessage("Please select or create a custom financial period.");
      return;
    }

    saveMutation.mutate();
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl z-50 text-main max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <div className="flex items-center gap-2">
              {isEditing ? (
                <Pencil className="w-5 h-5 text-gold" />
              ) : (
                <PlusCircle className="w-5 h-5 text-gold" />
              )}
              <Dialog.Title className="text-lg font-bold text-main">
                {isEditing ? "Edit Budget" : "Create New Budget"}
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="text-muted hover:text-main p-1 rounded-lg transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {errorMessage && (
              <div className="p-3 text-xs bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] rounded-lg">
                {errorMessage}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-main mb-1">Budget Name</label>
              <input
                type="text"
                placeholder="e.g. Monthly Groceries"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-main focus:outline-none focus:border-[var(--accent)]"
                required
              />
            </div>

            {!isEditing && (
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-main mb-1">
                    Expense Category
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-main focus:outline-none focus:border-[var(--accent)]"
                    required
                  >
                    {expenseCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-main mb-1">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-main focus:outline-none focus:border-[var(--accent)]"
                  >
                    {currencies.length > 0 ? (
                      currencies.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="USD">USD</option>
                        <option value="KHR">KHR</option>
                      </>
                    )}
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-main mb-1">
                  Budget Amount ({currency})
                </label>
                <input
                  type="text"
                  placeholder="250.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-main font-mono focus:outline-none focus:border-[var(--accent)]"
                  required
                />
              </div>

              {!isEditing && (
                <div>
                  <label className="block text-xs font-medium text-main mb-1">Period Type</label>
                  <select
                    value={periodType}
                    onChange={(e) => setPeriodType(e.target.value as "monthly" | "weekly" | "custom")}
                    className="w-full bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-main focus:outline-none focus:border-[var(--accent)]"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="weekly">Weekly</option>
                    <option value="custom">Custom Period</option>
                  </select>
                </div>
              )}
            </div>

            {!isEditing && periodType === "custom" && (
              <div className="p-3 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <label className="font-medium text-main">Select Custom Period</label>
                  <button
                    type="button"
                    onClick={() => setShowNewPeriod((v) => !v)}
                    className="inline-flex items-center gap-1 text-gold hover:underline cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    {showNewPeriod ? "Cancel" : "New Period"}
                  </button>
                </div>

                {!showNewPeriod ? (
                  <select
                    value={customPeriodId}
                    onChange={(e) => setCustomPeriodId(e.target.value)}
                    className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-lg px-2.5 py-1.5 text-xs text-main"
                  >
                    <option value="">Select period...</option>
                    {periods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.start_date} → {p.end_date})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      placeholder="e.g. Q4 Sprint"
                      value={newPeriodName}
                      onChange={(e) => setNewPeriodName(e.target.value)}
                      className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-lg px-2.5 py-1.5 text-xs text-main"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={newPeriodStart}
                        onChange={(e) => setNewPeriodStart(e.target.value)}
                        className="bg-[var(--surface)] border border-[var(--border)] rounded-lg px-2 py-1 text-xs text-main"
                      />
                      <input
                        type="date"
                        value={newPeriodEnd}
                        onChange={(e) => setNewPeriodEnd(e.target.value)}
                        className="bg-[var(--surface)] border border-[var(--border)] rounded-lg px-2 py-1 text-xs text-main"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={createPeriodMutation.isPending || !newPeriodName.trim()}
                      onClick={() => createPeriodMutation.mutate()}
                      className="w-full py-1.5 rounded-lg bg-gold text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {createPeriodMutation.isPending ? "Saving..." : "Save Custom Period"}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 border-t border-[var(--border)]/60 space-y-3">
              <label className="flex items-center gap-2 text-xs text-main cursor-pointer">
                <input
                  type="checkbox"
                  checked={rolloverEnabled}
                  onChange={(e) => setRolloverEnabled(e.target.checked)}
                  className="rounded border-[var(--border)] accent-[#F0B90B]"
                />
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-gold" />
                  Enable Positive Rollover
                </span>
              </label>

              <label className="flex items-center gap-2 text-xs text-main cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFlexible}
                  onChange={(e) => setIsFlexible(e.target.checked)}
                  className="rounded border-[var(--border)] accent-[#F0B90B]"
                />
                <span>Flexible Budget (funds Safe-to-Spend &amp; Daily Allowance)</span>
              </label>

              {rolloverEnabled && (
                <div>
                  <label className="block text-xs text-muted mb-1">
                    Rollover Cap (Optional max limit)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 50.00"
                    value={rolloverCap}
                    onChange={(e) => setRolloverCap(e.target.value)}
                    className="w-full bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-main font-mono focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              )}
            </div>

            <div className="pt-4 flex justify-end gap-3 border-t border-[var(--border)]">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="px-4 py-2 text-xs font-medium text-muted hover:text-main rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#F0B90B] text-black hover:bg-[#FCD535] transition-all disabled:opacity-50 cursor-pointer"
              >
                {saveMutation.isPending
                  ? isEditing
                    ? "Saving..."
                    : "Creating..."
                  : isEditing
                  ? "Save Budget"
                  : "Create Budget"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
