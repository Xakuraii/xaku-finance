import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PlusCircle, AlertCircle, Info } from "lucide-react";
import { Account } from "@/features/accounts/types";
import {
  RecordContributionPayload,
  SavingsGoal,
  recordSavingsContribution,
} from "../api/savings-api";
import { formatMoney } from "@/lib/money";
import {
  Button,
  DialogShell,
  Field,
  SegmentedControl,
  SelectInput,
  TextInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface ContributeDialogProps {
  goal: SavingsGoal | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
}

export const ContributeDialog: React.FC<ContributeDialogProps> = ({
  goal,
  open,
  onOpenChange,
  accounts,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const eligibleAccounts = accounts.filter(
    (a) => !a.is_archived && a.currency === goal?.currency
  );

  const [kind, setKind] = useState<"earmark" | "withdrawal" | "adjustment">("earmark");
  const [amount, setAmount] = useState("");
  const [lossAmount, setLossAmount] = useState("");
  const [accountId, setAccountId] = useState(
    goal?.linked_account_id || eligibleAccounts[0]?.id || ""
  );
  const [note, setNote] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !goal) return;
    const defaultAcc =
      goal.linked_account_id ||
      accounts.find((a) => !a.is_archived && a.currency === goal.currency)?.id ||
      "";
    setAccountId(defaultAcc);
    setKind("earmark");
    setAmount("");
    setLossAmount("");
    setNote("");
    setErrorMessage(null);
  }, [open, goal?.id, goal, accounts]);

  const mutation = useMutation({
    mutationFn: (data: { goalId: string; payload: RecordContributionPayload }) =>
      recordSavingsContribution(data.goalId, data.payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["savings-goals"] });
      queryClient.invalidateQueries({ queryKey: ["savings-projection", goal?.id] });
      queryClient.invalidateQueries({ queryKey: ["savings-contributions", goal?.id] });
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : t("Failed to record contribution.");
      setErrorMessage(msg);
    },
  });

  if (!goal) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) {
      setErrorMessage(t("Please enter a positive amount."));
      return;
    }

    mutation.mutate({
      goalId: goal.id,
      payload: {
        kind,
        amount,
        account_id: accountId,
        note: note.trim() || null,
        loss_amount:
          kind === "withdrawal" && lossAmount.trim() ? lossAmount.trim() : null,
      },
    });
  };

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={
        goal.saving_method === "piggy_bank" && kind === "withdrawal"
          ? t("Break Piggy Bank / Withdraw")
          : t("Contribute to Goal")
      }
      description={goal.name}
      icon={<PlusCircle className="w-4 h-4" />}
      size="md"
    >
      <div className="space-y-4">
        {errorMessage && (
          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {kind === "earmark" && (
          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-text)] text-xs flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {t(
                "An earmark reserves existing funds for this goal without moving cash between accounts. Net worth and account balances remain unchanged."
              )}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <SegmentedControl
            value={kind}
            onChange={(val) => setKind(val as "earmark" | "withdrawal" | "adjustment")}
            options={[
              { value: "earmark", label: t("Earmark") },
              {
                value: "withdrawal",
                label:
                  goal.saving_method === "piggy_bank"
                    ? t("Break / Withdraw")
                    : t("Withdrawal"),
              },
              { value: "adjustment", label: t("Adjustment") },
            ]}
            className="w-full"
            ariaLabel={t("Contribution kind")}
          />

          <Field label={t("Source Account")}>
            {({ id, describedBy }) => (
              <SelectInput
                id={id}
                aria-describedby={describedBy}
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {eligibleAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>

          <Field
            label={t("Amount")}
            hint={
              kind === "earmark" && goal.linked_account_id === accountId
                ? t("Max capacity: {amount}", {
                    amount: formatMoney(
                      goal.unallocated_capacity,
                      goal.currency,
                      "en-US",
                      goal.minor_unit ?? 2
                    ),
                  })
                : undefined
            }
            required
          >
            {({ id, describedBy, invalid }) => (
              <div className="relative">
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="100.00"
                  className="font-mono pr-14"
                  required
                />
                <span className="absolute right-3 top-2.5 text-xs text-[var(--text-muted)]">
                  {goal.currency}
                </span>
              </div>
            )}
          </Field>

          {kind === "withdrawal" && (
            <Field
              label={
                goal.saving_method === "bank_savings"
                  ? t("Bank Fee / Penalty (Optional)")
                  : t("Lost / Damaged Cash (Optional)")
              }
              hint={
                goal.saving_method === "bank_savings" && goal.bank_fee_percent
                  ? t("Leave blank to auto-apply {pct}% policy fee. Net received = amount − fee.", {
                      pct: goal.bank_fee_percent,
                    })
                  : t("If cash was lost or damaged, enter it here. Recorded as a real expense so balances stay exact.")
              }
            >
              {({ id, describedBy }) => (
                <div className="relative">
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="number"
                    step="0.01"
                    min="0"
                    value={lossAmount}
                    onChange={(e) => setLossAmount(e.target.value)}
                    placeholder="0.00"
                    className="font-mono pr-14"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-[var(--text-muted)]">
                    {goal.currency}
                  </span>
                </div>
              )}
            </Field>
          )}

          <Field label={t("Note (Optional)")}>
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("Reason or description")}
              />
            )}
          </Field>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              {t("Cancel")}
            </Button>
            <Button type="submit" variant="primary" disabled={mutation.isPending}>
              {mutation.isPending ? t("Recording...") : t("Record")}
            </Button>
          </div>
        </form>
      </div>
    </DialogShell>
  );
};
