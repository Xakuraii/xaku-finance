import React, { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, RefreshCw } from "lucide-react";
import { Account } from "@/features/accounts/types";
import { createTransfer } from "../api/transfers-api";
import { queryKeys } from "@/lib/query-keys";
import {
  Button,
  DialogShell,
  ErrorState,
  Field,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/ui";
import { localDateString } from "@/lib/format";
import { useI18n } from "@/lib/i18n/i18n-context";

interface TransferDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
}

export const TransferDialog: React.FC<TransferDialogProps> = ({
  open,
  onOpenChange,
  accounts,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const spendableAccounts = accounts.filter((a) => !a.is_archived);

  const [sourceAccountId, setSourceAccountId] = useState<string>(
    spendableAccounts[0]?.id || ""
  );
  const [destAccountId, setDestAccountId] = useState<string>(
    spendableAccounts[1]?.id || spendableAccounts[0]?.id || ""
  );
  const [amount, setAmount] = useState<string>("");
  const [rate, setRate] = useState<string>("");
  const [customDestAmount, setCustomDestAmount] = useState<string | null>(null);
  const [referenceRate, setReferenceRate] = useState<string>("");
  const [transferFee, setTransferFee] = useState<string>("0.00");
  const [occurredOn, setOccurredOn] = useState<string>(() => localDateString());
  const [notes, setNotes] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const sourceAccount = accounts.find((a) => a.id === sourceAccountId);
  const destAccount = accounts.find((a) => a.id === destAccountId);
  const isCrossCurrency = Boolean(
    sourceAccount && destAccount && sourceAccount.currency !== destAccount.currency
  );

  const derivedDestAmount = useMemo(() => {
    if (!isCrossCurrency) return amount;
    if (customDestAmount !== null) return customDestAmount;
    const parsedAmt = parseFloat(amount);
    const parsedRate = parseFloat(rate);
    if (!Number.isNaN(parsedAmt) && !Number.isNaN(parsedRate) && parsedRate > 0) {
      return (parsedAmt * parsedRate).toFixed(2);
    }
    return "";
  }, [amount, rate, isCrossCurrency, customDestAmount]);

  const resetForm = () => {
    setAmount("");
    setRate("");
    setCustomDestAmount(null);
    setReferenceRate("");
    setTransferFee("0.00");
    setNotes("");
    setErrorMessage(null);
  };

  const mutation = useMutation({
    mutationFn: createTransfer,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.transfers.all });
      onOpenChange(false);
      resetForm();
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error
          ? err.message
          : t("Failed to execute transfer. Please check input parameters.");
      setErrorMessage(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!sourceAccountId || !destAccountId) {
      setErrorMessage(t("Please select both source and destination accounts."));
      return;
    }
    if (sourceAccountId === destAccountId) {
      setErrorMessage(t("Source and destination accounts must be different."));
      return;
    }
    if (!amount || parseFloat(amount) <= 0) {
      setErrorMessage(t("Transfer amount must be greater than zero."));
      return;
    }
    if (isCrossCurrency && (!rate || parseFloat(rate) <= 0)) {
      setErrorMessage(t("Please provide a valid exchange rate for cross-currency transfer."));
      return;
    }

    mutation.mutate({
      source_account_id: sourceAccountId,
      destination_account_id: destAccountId,
      amount,
      destination_amount: isCrossCurrency ? derivedDestAmount : undefined,
      rate: isCrossCurrency ? rate : undefined,
      reference_rate: isCrossCurrency && referenceRate ? referenceRate : undefined,
      transfer_fee: transferFee,
      occurred_on: occurredOn,
      notes,
    });
  };

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={t("Internal Account Transfer")}
      description={t("Move funds between accounts without distorting income or expense reports.")}
      icon={<ArrowRightLeft className="w-4 h-4" />}
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button
            type="submit"
            form="transfer-dialog-form"
            variant="primary"
            size="sm"
            loading={mutation.isPending}
          >
            {mutation.isPending ? t("Transferring...") : t("Execute Transfer")}
          </Button>
        </>
      }
    >
      <form id="transfer-dialog-form" onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && <ErrorState message={errorMessage} />}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t("From Account")}>
            {({ id }) => (
              <SelectInput
                id={id}
                compact
                value={sourceAccountId}
                onChange={(e) => setSourceAccountId(e.target.value)}
              >
                {spendableAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>

          <Field label={t("To Account")}>
            {({ id }) => (
              <SelectInput
                id={id}
                compact
                value={destAccountId}
                onChange={(e) => setDestAccountId(e.target.value)}
              >
                {spendableAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
        </div>

        <Field label={t("Transfer Amount ({currency})", { currency: sourceAccount?.currency || "USD" })}>
          {({ id }) => (
            <TextInput
              id={id}
              type="text"
              inputMode="decimal"
              placeholder="100.00"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setCustomDestAmount(null);
              }}
              className="font-tabular"
            />
          )}
        </Field>

        {isCrossCurrency && (
          <div className="rounded-[var(--radius-lg)] bg-[var(--surface-raised)] border border-[var(--border)] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {t("Currency Conversion ({from} → {to})", {
                  from: sourceAccount?.currency ?? "",
                  to: destAccount?.currency ?? "",
                })}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field
                label={t("Exchange Rate (1 {from} = ? {to})", {
                  from: sourceAccount?.currency ?? "",
                  to: destAccount?.currency ?? "",
                })}
              >
                {({ id }) => (
                  <TextInput
                    id={id}
                    compact
                    type="text"
                    inputMode="decimal"
                    placeholder="4050.00"
                    value={rate}
                    onChange={(e) => {
                      setRate(e.target.value);
                      setCustomDestAmount(null);
                    }}
                    className="font-mono"
                  />
                )}
              </Field>

              <Field label={t("Receiving Amount ({currency})", { currency: destAccount?.currency ?? "" })}>
                {({ id }) => (
                  <TextInput
                    id={id}
                    compact
                    type="text"
                    inputMode="decimal"
                    placeholder="405000.00"
                    value={derivedDestAmount}
                    onChange={(e) => setCustomDestAmount(e.target.value)}
                    className="font-tabular"
                  />
                )}
              </Field>
            </div>

            <Field
              label={t("Market Reference Rate")}
              optional
              hint={t("Difference between market reference and exchange rate is recorded as an explicit conversion fee.")}
            >
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  compact
                  type="text"
                  inputMode="decimal"
                  aria-describedby={describedBy}
                  placeholder="4100.00"
                  value={referenceRate}
                  onChange={(e) => setReferenceRate(e.target.value)}
                  className="font-mono"
                />
              )}
            </Field>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t("Bank Transfer Fee ({currency})", { currency: sourceAccount?.currency || "USD" })}>
            {({ id }) => (
              <TextInput
                id={id}
                compact
                type="text"
                inputMode="decimal"
                value={transferFee}
                onChange={(e) => setTransferFee(e.target.value)}
                className="font-tabular"
              />
            )}
          </Field>

          <Field label={t("Transfer Date")}>
            {({ id }) => (
              <TextInput
                id={id}
                compact
                type="date"
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
                className="font-mono"
              />
            )}
          </Field>
        </div>

        <Field label={t("Notes")} optional>
          {({ id }) => (
            <TextareaInput
              id={id}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("Reason or reference for transfer")}
              rows={2}
            />
          )}
        </Field>
      </form>
    </DialogShell>
  );
};
