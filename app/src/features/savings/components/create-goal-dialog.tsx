import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Target, AlertCircle } from "lucide-react";
import { Account } from "@/features/accounts/types";
import { createSavingsGoal } from "../api/savings-api";
import {
  Button,
  DialogShell,
  Field,
  SelectInput,
  TextInput,
  TextareaInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface CreateGoalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
}

export const CreateGoalDialog: React.FC<CreateGoalDialogProps> = ({
  open,
  onOpenChange,
  accounts,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const activeAccounts = accounts.filter((a) => !a.is_archived);

  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [targetDate, setTargetDate] = useState("");
  const [strategy, setStrategy] = useState<"linked_account" | "earmark">("linked_account");
  const [linkedAccountId, setLinkedAccountId] = useState(activeAccounts[0]?.id || "");
  const [notes, setNotes] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: createSavingsGoal,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["savings-goals"] });
      onOpenChange(false);
      resetForm();
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : t("Failed to create savings goal.");
      setErrorMessage(msg);
    },
  });

  const resetForm = () => {
    setName("");
    setTargetAmount("");
    setTargetDate("");
    setNotes("");
    setErrorMessage(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage(t("Goal name is required."));
      return;
    }
    const amt = parseFloat(targetAmount);
    if (isNaN(amt) || amt <= 0) {
      setErrorMessage(t("Target amount must be a positive number."));
      return;
    }

    mutation.mutate({
      name: name.trim(),
      target_amount: targetAmount,
      currency,
      target_date: targetDate || null,
      strategy,
      linked_account_id: strategy === "linked_account" ? linkedAccountId : null,
      notes: notes.trim() || null,
    });
  };

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={t("Create Savings Goal")}
      description={t(
        "Separate dedicated funds or earmark existing account cash toward a target."
      )}
      icon={<Target className="w-4 h-4" />}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <Field label={t("Goal Name")} required>
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              invalid={invalid}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("e.g. Emergency Fund, Japan Trip")}
              required
            />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Target Amount")} required>
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                invalid={invalid}
                type="number"
                step="0.01"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="1000.00"
                className="font-mono"
                required
              />
            )}
          </Field>
          <Field label={t("Currency")}>
            {({ id, describedBy }) => (
              <SelectInput
                id={id}
                aria-describedby={describedBy}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                <option value="USD">USD ($)</option>
                <option value="KHR">KHR (៛)</option>
              </SelectInput>
            )}
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Funding Strategy")}>
            {({ id, describedBy }) => (
              <SelectInput
                id={id}
                aria-describedby={describedBy}
                value={strategy}
                onChange={(e) =>
                  setStrategy(e.target.value as "linked_account" | "earmark")
                }
              >
                <option value="linked_account">{t("Dedicated Account")}</option>
                <option value="earmark">{t("Reserved Earmark")}</option>
              </SelectInput>
            )}
          </Field>
          <Field label={t("Target Date")}>
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            )}
          </Field>
        </div>

        {strategy === "linked_account" && (
          <Field label={t("Backing Account")}>
            {({ id, describedBy }) => (
              <SelectInput
                id={id}
                aria-describedby={describedBy}
                value={linkedAccountId}
                onChange={(e) => setLinkedAccountId(e.target.value)}
              >
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
        )}

        <Field label={t("Notes (Optional)")}>
          {({ id, describedBy }) => (
            <TextareaInput
              id={id}
              aria-describedby={describedBy}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("What is this goal for?")}
              rows={2}
            />
          )}
        </Field>

        <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button type="submit" variant="primary" disabled={mutation.isPending}>
            {mutation.isPending ? t("Creating...") : t("Create Goal")}
          </Button>
        </div>
      </form>
    </DialogShell>
  );
};
