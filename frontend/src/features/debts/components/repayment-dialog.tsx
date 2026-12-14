import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDownRight, AlertCircle, Info } from "lucide-react";
import { Account } from "@/features/accounts/types";
import { Liability, RecordRepaymentPayload, recordDebtRepayment } from "../api/debts-api";
import { Button, DialogShell, Field, SelectInput, TextInput } from "@/components/ui";
import { StackedComparisonBar } from "@/components/charts";

interface RepaymentDialogProps {
  liability: Liability | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
}

export const RepaymentDialog: React.FC<RepaymentDialogProps> = ({
  liability,
  open,
  onOpenChange,
  accounts,
}) => {
  const queryClient = useQueryClient();
  const eligibleAccounts = accounts.filter(
    (a) => !a.is_archived && a.currency === liability?.currency
  );

  const [payingAccountId, setPayingAccountId] = useState(
    liability?.linked_account_id || eligibleAccounts[0]?.id || ""
  );
  const [principalAmount, setPrincipalAmount] = useState("");
  const [interestAmount, setInterestAmount] = useState("0.00");
  const [feeAmount, setFeeAmount] = useState("0.00");
  const [paidOn, setPaidOn] = useState(new Date().toISOString().split("T")[0]);
  const [note, setNote] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !liability) return;
    const defaultAcc =
      liability.linked_account_id ||
      accounts.find((a) => !a.is_archived && a.currency === liability.currency)?.id ||
      "";
    setPayingAccountId(defaultAcc);
    setPrincipalAmount("");
    setInterestAmount("0.00");
    setFeeAmount("0.00");
    setNote("");
    setErrorMessage(null);
  }, [open, liability?.id, liability, accounts]);

  const mutation = useMutation({
    mutationFn: (data: { liabilityId: string; payload: RecordRepaymentPayload }) =>
      recordDebtRepayment(data.liabilityId, data.payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      queryClient.invalidateQueries({ queryKey: ["debt-projection", liability?.id] });
      queryClient.invalidateQueries({ queryKey: ["debt-repayments", liability?.id] });
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Failed to record repayment.";
      setErrorMessage(msg);
    },
  });

  if (!liability) return null;

  const pVal = parseFloat(principalAmount) || 0;
  const iVal = parseFloat(interestAmount) || 0;
  const fVal = parseFloat(feeAmount) || 0;
  const totalVal = (pVal + iVal + fVal).toFixed(2);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (pVal <= 0 && iVal <= 0 && fVal <= 0) {
      setErrorMessage("Total repayment must be greater than zero.");
      return;
    }

    if (pVal > parseFloat(liability.outstanding_principal)) {
      setErrorMessage(
        `Principal repayment (${pVal.toFixed(2)} ${liability.currency}) cannot exceed outstanding principal (${liability.outstanding_principal} ${liability.currency}).`
      );
      return;
    }

    mutation.mutate({
      liabilityId: liability.id,
      payload: {
        paying_account_id: payingAccountId,
        principal_amount: principalAmount || "0.00",
        interest_amount: interestAmount || "0.00",
        fee_amount: feeAmount || "0.00",
        paid_on: paidOn,
        note: note.trim() || null,
      },
    });
  };

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Record Debt Repayment"
      description={liability.name}
      icon={<ArrowDownRight className="w-4 h-4" />}
      size="md"
    >
      <div className="space-y-4">
        {errorMessage && (
          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="p-3 rounded-[var(--radius-md)] bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--accent-text)]">
            <Info className="w-4 h-4 shrink-0" />
            Double-Entry Accounting Effect
          </div>
          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            • Principal ({pVal.toFixed(2)} {liability.currency}) lowers both cash and debt — net worth unchanged.
            <br />• Interest ({iVal.toFixed(2)} {liability.currency}) &amp; Fees ({fVal.toFixed(2)}{" "}
            {liability.currency}) book as expense — net worth drops by {(iVal + fVal).toFixed(2)}{" "}
            {liability.currency}.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Paying Account">
            {({ id, describedBy }) => (
              <SelectInput
                id={id}
                aria-describedby={describedBy}
                value={payingAccountId}
                onChange={(e) => setPayingAccountId(e.target.value)}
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
            label="Principal Reduction"
            hint={`Max: ${liability.outstanding_principal} ${liability.currency}`}
          >
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="number"
                step="0.01"
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(e.target.value)}
                placeholder="0.00"
                className="font-mono"
              />
            )}
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Interest Expense">
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="number"
                  step="0.01"
                  value={interestAmount}
                  onChange={(e) => setInterestAmount(e.target.value)}
                  placeholder="0.00"
                  className="font-mono"
                />
              )}
            </Field>
            <Field label="Bank / Finance Fee">
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="number"
                  step="0.01"
                  value={feeAmount}
                  onChange={(e) => setFeeAmount(e.target.value)}
                  placeholder="0.00"
                  className="font-mono"
                />
              )}
            </Field>
          </div>

          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-muted)]">Total Payment</span>
              <span className="text-base font-bold text-[var(--text)] font-tabular">
                {totalVal} {liability.currency}
              </span>
            </div>
            <StackedComparisonBar
              ariaLabel="Current payment split between principal, interest, and fees"
              height="sm"
              segments={[
                {
                  key: "principal",
                  label: "Principal",
                  value: pVal,
                  displayValue: `${pVal.toFixed(2)} ${liability.currency}`,
                  color: "var(--chart-income)",
                },
                {
                  key: "interest",
                  label: "Interest",
                  value: iVal,
                  displayValue: `${iVal.toFixed(2)} ${liability.currency}`,
                  color: "var(--chart-expense)",
                },
                {
                  key: "fee",
                  label: "Fees",
                  value: fVal,
                  displayValue: `${fVal.toFixed(2)} ${liability.currency}`,
                  color: "var(--chart-1)",
                },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Payment Date">
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="date"
                  value={paidOn}
                  onChange={(e) => setPaidOn(e.target.value)}
                />
              )}
            </Field>
            <Field label="Note (Optional)">
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Check #104"
                />
              )}
            </Field>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={mutation.isPending}>
              {mutation.isPending ? "Posting..." : "Confirm Repayment"}
            </Button>
          </div>
        </form>
      </div>
    </DialogShell>
  );
};
