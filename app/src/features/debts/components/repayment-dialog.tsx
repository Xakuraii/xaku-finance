import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDownRight, AlertCircle, Info } from "lucide-react";
import { Account } from "@/features/accounts/types";
import { Liability, RecordRepaymentPayload, recordDebtRepayment } from "../api/debts-api";
import { Button, DialogShell, Field, SelectInput, TextInput } from "@/components/ui";
import { StackedComparisonBar } from "@/components/charts";
import { localDateString } from "@/lib/format";
import { useI18n } from "@/lib/i18n/i18n-context";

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
  const { t } = useI18n();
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
  const [paidOn, setPaidOn] = useState(() => localDateString());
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

  const isLend = liability?.direction === "lend";

  const mutation = useMutation({
    mutationFn: (data: { liabilityId: string; payload: RecordRepaymentPayload }) =>
      recordDebtRepayment(data.liabilityId, data.payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      queryClient.invalidateQueries({ queryKey: ["debt-projection", liability?.id] });
      queryClient.invalidateQueries({ queryKey: ["debt-repayments", liability?.id] });
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : t("Failed to record repayment.");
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
      setErrorMessage(t("Total repayment must be greater than zero."));
      return;
    }

    if (pVal > parseFloat(liability.outstanding_principal)) {
      setErrorMessage(
        t(
          "Principal repayment ({amount} {currency}) cannot exceed outstanding principal ({outstanding} {currency}).",
          {
            amount: pVal.toFixed(2),
            currency: liability.currency,
            outstanding: liability.outstanding_principal,
          }
        )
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
      title={isLend ? t("Record Money Returned") : t("Record Debt Repayment")}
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
            {t("Double-Entry Accounting Effect")}
          </div>
          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            {isLend
              ? t(
                  "• Principal returned ({amount} {currency}) adds cash to your receiving account and reduces what your friend owes.",
                  { amount: pVal.toFixed(2), currency: liability.currency }
                )
              : t(
                  "• Principal ({amount} {currency}) lowers both cash and debt — net worth unchanged.",
                  { amount: pVal.toFixed(2), currency: liability.currency }
                )}
            {!isLend && (
              <>
                <br />
                {t(
                  "• Interest ({interest} {currency}) & Fees ({fees} {currency}) book as expense — net worth drops by {total} {currency}.",
                  {
                    interest: iVal.toFixed(2),
                    fees: fVal.toFixed(2),
                    total: (iVal + fVal).toFixed(2),
                    currency: liability.currency,
                  }
                )}
              </>
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label={isLend ? t("Receiving Account") : t("Paying Account")}>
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
            label={t("Principal Reduction")}
            hint={t("Max: {amount} {currency}", {
              amount: liability.outstanding_principal,
              currency: liability.currency,
            })}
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
            <Field label={t("Interest Expense")}>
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
            <Field label={t("Bank / Finance Fee")}>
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
              <span className="text-xs font-medium text-[var(--text-muted)]">{t("Total Payment")}</span>
              <span className="text-base font-bold text-[var(--text)] font-tabular">
                {totalVal} {liability.currency}
              </span>
            </div>
            <StackedComparisonBar
              ariaLabel={t("Current payment split between principal, interest, and fees")}
              height="sm"
              segments={[
                {
                  key: "principal",
                  label: t("Principal"),
                  value: pVal,
                  displayValue: `${pVal.toFixed(2)} ${liability.currency}`,
                  color: "var(--chart-income)",
                },
                {
                  key: "interest",
                  label: t("Interest"),
                  value: iVal,
                  displayValue: `${iVal.toFixed(2)} ${liability.currency}`,
                  color: "var(--chart-expense)",
                },
                {
                  key: "fee",
                  label: t("Fees"),
                  value: fVal,
                  displayValue: `${fVal.toFixed(2)} ${liability.currency}`,
                  color: "var(--chart-1)",
                },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label={t("Payment Date")}>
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
            <Field label={t("Note (Optional)")}>
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t("e.g. Check #104")}
                />
              )}
            </Field>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              {t("Cancel")}
            </Button>
            <Button type="submit" variant="primary" disabled={mutation.isPending}>
              {mutation.isPending
                ? t("Posting...")
                : isLend
                ? t("Confirm Return")
                : t("Confirm Repayment")}
            </Button>
          </div>
        </form>
      </div>
    </DialogShell>
  );
};
