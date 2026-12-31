import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, PlusCircle, Pencil, CalendarPlus } from "lucide-react";
import {
  createBudget,
  createFinancialPeriod,
  fetchFinancialPeriods,
  updateBudget,
} from "../api/budgets-api";
import { listCurrencies } from "@/features/settings/api/settings-api";
import { Budget } from "../types";
import {
  Button,
  CheckboxField,
  DialogShell,
  Field,
  SelectInput,
  TextInput,
} from "@/components/ui";
import { localDateString } from "@/lib/format";
import { useI18n } from "@/lib/i18n/i18n-context";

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
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const expenseCategories = categories.filter((c) => c.kind === "expense");
  const isEditing = Boolean(editingBudget);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [amount, setAmount] = useState("");
  const [periodType, setPeriodType] = useState<"monthly" | "weekly" | "custom">("monthly");
  const [displayPeriodKind, setDisplayPeriodKind] = useState<
    "daily" | "weekly" | "monthly" | "yearly" | "custom"
  >("monthly");
  const [isRecurring, setIsRecurring] = useState(true);
  const [customPeriodId, setCustomPeriodId] = useState("");
  const [showNewPeriod, setShowNewPeriod] = useState(false);
  const [newPeriodName, setNewPeriodName] = useState("");
  const [newPeriodStart, setNewPeriodStart] = useState(() => localDateString());
  const [newPeriodEnd, setNewPeriodEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return localDateString(d);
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
      setDisplayPeriodKind(editingBudget.display_period_kind || editingBudget.period_type);
      setIsRecurring(editingBudget.is_recurring ?? editingBudget.period_type !== "custom");
      setRolloverEnabled(editingBudget.rollover_enabled);
      setRolloverCap(editingBudget.rollover_cap || "");
      setIsFlexible(editingBudget.is_flexible);
      setErrorMessage(null);
    } else {
      setName("");
      setAmount("");
      setCurrency(defaultCurrency);
      setPeriodType("monthly");
      setDisplayPeriodKind("monthly");
      setIsRecurring(true);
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
      setErrorMessage(err instanceof Error ? err.message : t("Failed to create custom period."));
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
          is_recurring: isRecurring,
          display_period_kind: displayPeriodKind,
        });
      }
      const effectivePeriodType =
        displayPeriodKind === "daily" || displayPeriodKind === "yearly"
          ? "custom"
          : displayPeriodKind;
      return createBudget({
        name: name.trim(),
        category_id: categoryId,
        amount: amount.trim(),
        currency,
        period_type: effectivePeriodType,
        display_period_kind: displayPeriodKind,
        is_recurring: isRecurring,
        custom_period_id: effectivePeriodType === "custom" ? customPeriodId || null : null,
        rollover_enabled: rolloverEnabled,
        rollover_cap: rolloverEnabled && rolloverCap.trim() ? rolloverCap.trim() : null,
        is_flexible: isFlexible,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["budget-overview"] });
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      setErrorMessage(err instanceof Error ? err.message : t("Failed to save budget."));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage(t("Please enter a budget name."));
      return;
    }
    if (!isEditing && !categoryId) {
      setErrorMessage(t("Please select an expense category."));
      return;
    }
    if (!amount || parseFloat(amount) <= 0) {
      setErrorMessage(t("Please enter a positive budget amount."));
      return;
    }
    if (!isEditing && periodType === "custom" && !customPeriodId) {
      setErrorMessage(t("Please select or create a custom financial period."));
      return;
    }

    saveMutation.mutate();
  };

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? t("Edit Budget") : t("Create New Budget")}
      description={
        isEditing
          ? t("Update envelope allocation, rollover rules, or Safe-to-Spend inclusion.")
          : t("Allocate a spending envelope for an expense category.")
      }
      icon={isEditing ? <Pencil className="w-4 h-4" /> : <PlusCircle className="w-4 h-4" />}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3 text-xs bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] rounded-[var(--radius-md)]">
            {errorMessage}
          </div>
        )}

        <Field label={t("Budget Name")} required>
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              invalid={invalid}
              type="text"
              placeholder={t("e.g. Monthly Groceries")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          )}
        </Field>

        {!isEditing && (
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <Field label={t("Expense Category")} required>
                {({ id, describedBy, invalid }) => (
                  <SelectInput
                    id={id}
                    aria-describedby={describedBy}
                    invalid={invalid}
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    required
                  >
                    {expenseCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </SelectInput>
                )}
              </Field>
            </div>

            <Field label={t("Currency")}>
              {({ id, describedBy }) => (
                <SelectInput
                  id={id}
                  aria-describedby={describedBy}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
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
                </SelectInput>
              )}
            </Field>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Budget Amount ({currency})", { currency })} required>
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                invalid={invalid}
                type="text"
                inputMode="decimal"
                placeholder="250.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="font-mono"
                required
              />
            )}
          </Field>

          {!isEditing && (
            <Field label={t("Period Type")}>
              {({ id, describedBy }) => (
                <SelectInput
                  id={id}
                  aria-describedby={describedBy}
                  value={displayPeriodKind}
                  onChange={(e) => {
                    const kind = e.target.value as
                      | "daily"
                      | "weekly"
                      | "monthly"
                      | "yearly"
                      | "custom";
                    setDisplayPeriodKind(kind);
                    setPeriodType(
                      kind === "daily" || kind === "yearly" ? "custom" : kind
                    );
                    if (kind === "custom") setIsRecurring(false);
                    else setIsRecurring(true);
                  }}
                >
                  <option value="daily">{t("Daily")}</option>
                  <option value="weekly">{t("Weekly")}</option>
                  <option value="monthly">{t("Monthly")}</option>
                  <option value="yearly">{t("Yearly")}</option>
                  <option value="custom">{t("Custom Period")}</option>
                </SelectInput>
              )}
            </Field>
          )}
        </div>

        <CheckboxField
          checked={isRecurring}
          onChange={(e) => setIsRecurring(e.target.checked)}
          label={t("Reuse automatically every period")}
          description={t(
            "When enabled, this spending limit repeats automatically when the current period ends. Turn off for a one-time budget."
          )}
        />

        {!isEditing && periodType === "custom" && (
          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border)] space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[var(--text)]">{t("Select Custom Period")}</span>
              <button
                type="button"
                onClick={() => setShowNewPeriod((v) => !v)}
                className="inline-flex items-center gap-1 text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                {showNewPeriod ? t("Cancel") : t("New Period")}
              </button>
            </div>

            {!showNewPeriod ? (
              <SelectInput
                value={customPeriodId}
                onChange={(e) => setCustomPeriodId(e.target.value)}
              >
                <option value="">{t("Select period...")}</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.start_date} → {p.end_date})
                  </option>
                ))}
              </SelectInput>
            ) : (
              <div className="space-y-2">
                <TextInput
                  type="text"
                  placeholder={t("e.g. Q4 Sprint")}
                  value={newPeriodName}
                  onChange={(e) => setNewPeriodName(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <TextInput
                    type="date"
                    value={newPeriodStart}
                    onChange={(e) => setNewPeriodStart(e.target.value)}
                  />
                  <TextInput
                    type="date"
                    value={newPeriodEnd}
                    onChange={(e) => setNewPeriodEnd(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  disabled={createPeriodMutation.isPending || !newPeriodName.trim()}
                  onClick={() => createPeriodMutation.mutate()}
                >
                  {createPeriodMutation.isPending ? t("Saving...") : t("Save Custom Period")}
                </Button>
              </div>
            )}
          </div>
        )}

        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
          <CheckboxField
            checked={rolloverEnabled}
            onChange={(e) => setRolloverEnabled(e.target.checked)}
            label={
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                {t("Enable Positive Rollover")}
              </span>
            }
          />

          <CheckboxField
            checked={isFlexible}
            onChange={(e) => setIsFlexible(e.target.checked)}
            label={t("Flexible Budget (funds Safe-to-Spend & Daily Allowance)")}
          />

          {rolloverEnabled && (
            <Field label={t("Rollover Cap (Optional max limit)")}>
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="text"
                  inputMode="decimal"
                  placeholder={t("e.g. 50.00")}
                  value={rolloverCap}
                  onChange={(e) => setRolloverCap(e.target.value)}
                  className="font-mono"
                />
              )}
            </Field>
          )}
        </div>

        <div className="pt-4 flex justify-end gap-2.5 border-t border-[var(--border-subtle)]">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button type="submit" variant="primary" disabled={saveMutation.isPending}>
            {saveMutation.isPending
              ? isEditing
                ? t("Saving...")
                : t("Creating...")
              : isEditing
              ? t("Save Budget")
              : t("Create Budget")}
          </Button>
        </div>
      </form>
    </DialogShell>
  );
};
