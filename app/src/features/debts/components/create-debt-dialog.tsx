import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CreditCard, AlertCircle, Info } from "lucide-react";
import { Account } from "@/features/accounts/types";
import { createLiability } from "../api/debts-api";
import {
  Button,
  DialogShell,
  Field,
  SelectInput,
  TextInput,
  TextareaInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface CreateDebtDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
}

export const CreateDebtDialog: React.FC<CreateDebtDialogProps> = ({
  open,
  onOpenChange,
  accounts,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const activeAccounts = accounts.filter((a) => !a.is_archived);

  const [name, setName] = useState("");
  const [originalPrincipal, setOriginalPrincipal] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [liabilityType, setLiabilityType] = useState("personal_loan");
  const [interestRate, setInterestRate] = useState("");
  const [interestType, setInterestType] = useState("simple");
  const [lender, setLender] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [nextDueDate, setNextDueDate] = useState("");
  const [disburseAccountId, setDisburseAccountId] = useState("");
  const [notes, setNotes] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: createLiability,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      onOpenChange(false);
      resetForm();
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : t("Failed to create liability.");
      setErrorMessage(msg);
    },
  });

  const resetForm = () => {
    setName("");
    setOriginalPrincipal("");
    setInterestRate("");
    setLender("");
    setDueDay("");
    setNextDueDate("");
    setDisburseAccountId("");
    setNotes("");
    setErrorMessage(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage(t("Liability name is required."));
      return;
    }
    const amt = parseFloat(originalPrincipal);
    if (isNaN(amt) || amt <= 0) {
      setErrorMessage(t("Principal amount must be a positive number."));
      return;
    }

    mutation.mutate({
      name: name.trim(),
      original_principal: originalPrincipal,
      currency,
      liability_type: liabilityType,
      interest_rate: interestRate ? interestRate : null,
      interest_type: interestRate ? interestType : "none",
      lender: lender.trim() || null,
      due_day: dueDay ? parseInt(dueDay, 10) : null,
      next_due_date: nextDueDate || null,
      initial_disbursement_account_id: disburseAccountId || null,
      notes: notes.trim() || null,
    });
  };

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={t("Add Liability / Loan")}
      description={t("Track principal, interest terms, and double-entry repayments.")}
      icon={<CreditCard className="w-4 h-4" />}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <Field label={t("Loan / Liability Name")} required>
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              invalid={invalid}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("e.g. Student Loan, Auto Financing, Mortgage")}
              required
            />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Original Principal")} required>
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                invalid={invalid}
                type="number"
                step="0.01"
                value={originalPrincipal}
                onChange={(e) => setOriginalPrincipal(e.target.value)}
                placeholder="5000.00"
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
          <Field label={t("Liability Type")}>
            {({ id, describedBy }) => (
              <SelectInput
                id={id}
                aria-describedby={describedBy}
                value={liabilityType}
                onChange={(e) => setLiabilityType(e.target.value)}
              >
                <option value="personal_loan">{t("Personal Loan")}</option>
                <option value="student_loan">{t("Student Loan")}</option>
                <option value="credit_card">{t("Credit Card")}</option>
                <option value="mortgage">{t("Mortgage")}</option>
                <option value="family_loan">{t("Family Loan")}</option>
                <option value="other">{t("Other Liability")}</option>
              </SelectInput>
            )}
          </Field>
          <Field label={t("Lender / Creditor")}>
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="text"
                value={lender}
                onChange={(e) => setLender(e.target.value)}
                placeholder={t("e.g. ABA Bank, Family member")}
              />
            )}
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Interest Rate (% APR)")}>
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="number"
                step="0.0001"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                placeholder="5.2500"
                className="font-mono"
              />
            )}
          </Field>
          <Field label={t("Interest Type")}>
            {({ id, describedBy }) => (
              <SelectInput
                id={id}
                aria-describedby={describedBy}
                value={interestType}
                onChange={(e) => setInterestType(e.target.value)}
              >
                <option value="simple">{t("Simple")}</option>
                <option value="compound">{t("Compound")}</option>
                <option value="none">{t("Interest-free")}</option>
              </SelectInput>
            )}
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Monthly Due Day (1–31)")}>
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="number"
                min={1}
                max={31}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                placeholder="15"
              />
            )}
          </Field>
          <Field label={t("Next Due Date")}>
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
              />
            )}
          </Field>
        </div>

        <div className="p-3 rounded-[var(--radius-md)] bg-[var(--accent-soft)] border border-[var(--accent-border)] space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)]">
            <Info className="w-4 h-4 shrink-0" />
            {t("Initial Disbursement (Optional)")}
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            {t("If this is a newly borrowed loan deposited into an account, select the receiving account to credit assets and book double-entry liability.")}
          </p>
          <SelectInput
            value={disburseAccountId}
            onChange={(e) => setDisburseAccountId(e.target.value)}
          >
            <option value="">{t("Do not disburse (Pre-existing loan)")}</option>
            {activeAccounts
              .filter((a) => a.currency === currency)
              .map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {t("Deposit to: {name} ({currency})", { name: acc.name, currency: acc.currency })}
                </option>
              ))}
          </SelectInput>
        </div>

        <Field label={t("Notes (Optional)")}>
          {({ id, describedBy }) => (
            <TextareaInput
              id={id}
              aria-describedby={describedBy}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("Loan terms, account numbers, or details")}
              rows={2}
            />
          )}
        </Field>

        <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button type="submit" variant="primary" disabled={mutation.isPending}>
            {mutation.isPending ? t("Creating...") : t("Add Liability")}
          </Button>
        </div>
      </form>
    </DialogShell>
  );
};
