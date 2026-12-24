import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { SavingsGoal, updateSavingsGoal } from "../api/savings-api";
import {
  Button,
  DialogShell,
  Field,
  SelectInput,
  TextInput,
  TextareaInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface EditGoalDialogProps {
  goal: SavingsGoal | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const EditGoalDialog: React.FC<EditGoalDialogProps> = ({
  goal,
  open,
  onOpenChange,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [status, setStatus] = useState<"active" | "paused">("active");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !goal) return;
    setName(goal.name);
    setTargetAmount(goal.target_amount);
    setTargetDate(goal.target_date ?? "");
    setStatus(goal.status === "paused" ? "paused" : "active");
    setNotes(goal.notes ?? "");
    setError(null);
  }, [open, goal]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!goal) throw new Error(t("No goal selected"));
      const trimmedName = name.trim();
      const trimmedTarget = targetAmount.trim();
      if (!trimmedName) throw new Error(t("Goal name is required"));
      if (!trimmedTarget) throw new Error(t("Target amount is required"));
      return updateSavingsGoal(goal.id, {
        name: trimmedName,
        target_amount: trimmedTarget,
        target_date: targetDate.trim() ? targetDate.trim() : null,
        status,
        notes: notes.trim() ? notes.trim() : null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["savings-goals"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : t("Failed to update savings goal"));
    },
  });

  if (!goal) return null;

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={t("Edit Savings Goal")}
      description={t("Adjust target details or status for {name}.", { name: goal.name })}
      icon={<Pencil className="w-4 h-4" />}
      size="md"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          mutation.mutate();
        }}
        className="space-y-4"
      >
        {error && (
          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] text-xs">
            {error}
          </div>
        )}

        <Field label={t("Goal Name")} required>
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              invalid={invalid}
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Target ({currency})", { currency: goal.currency })} required>
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                invalid={invalid}
                type="text"
                inputMode="decimal"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="font-mono"
              />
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

        <Field label={t("Status")}>
          {({ id, describedBy }) => (
            <SelectInput
              id={id}
              aria-describedby={describedBy}
              value={status}
              onChange={(e) => setStatus(e.target.value as "active" | "paused")}
            >
              <option value="active">{t("Active")}</option>
              <option value="paused">{t("Paused")}</option>
            </SelectInput>
          )}
        </Field>

        <Field label={t("Notes")}>
          {({ id, describedBy }) => (
            <TextareaInput
              id={id}
              aria-describedby={describedBy}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("Optional target notes...")}
            />
          )}
        </Field>

        <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button type="submit" variant="primary" disabled={mutation.isPending}>
            {mutation.isPending ? t("Saving...") : t("Save Goal")}
          </Button>
        </div>
      </form>
    </DialogShell>
  );
};
