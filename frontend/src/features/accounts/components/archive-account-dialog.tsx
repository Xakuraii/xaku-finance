import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { archiveAccount } from "../api";
import { Account } from "../types";
import { queryKeys } from "@/lib/query-keys";
import { IpcError } from "@/lib/ipc/client";
import { MoneyDisplay } from "@/components/money";
import { Button, CheckboxField, DialogShell, ErrorState, Field, TextInput } from "@/components/ui";

interface ArchiveAccountDialogProps {
  account: Account | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ArchiveAccountDialog: React.FC<ArchiveAccountDialogProps> = ({
  account,
  isOpen,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [acknowledge, setAcknowledge] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasNonZeroBalance = account ? account.balance_minor !== 0 : false;

  const mutation = useMutation({
    mutationFn: (data: { id: string; reason: string; acknowledge_balance: boolean }) =>
      archiveAccount(data.id, {
        reason: data.reason,
        acknowledge_balance: data.acknowledge_balance,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
      onClose();
      setReason("");
      setAcknowledge(false);
      setErrorMessage(null);
    },
    onError: (err: unknown) => {
      if (err instanceof IpcError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Failed to archive account.");
      }
    },
  });

  if (!account) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (hasNonZeroBalance && !acknowledge) {
      setErrorMessage("You must acknowledge the non-zero balance before archiving.");
      return;
    }

    mutation.mutate({
      id: account.id,
      reason: reason.trim(),
      acknowledge_balance: acknowledge,
    });
  };

  return (
    <DialogShell
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
      title="Archive Account"
      description="Hides this account from active lists while preserving all ledger history."
      icon={<AlertTriangle className="w-4 h-4 text-[var(--warning)]" />}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="archive-account-form"
            variant="danger"
            size="sm"
            loading={mutation.isPending}
          >
            {mutation.isPending ? "Archiving..." : "Archive Account"}
          </Button>
        </>
      }
    >
      <form id="archive-account-form" onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && <ErrorState message={errorMessage} />}

        <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
          Are you sure you want to archive{" "}
          <span className="font-semibold text-[var(--text)]">{account.name}</span>? All historical
          journal postings remain intact and can be restored anytime.
        </p>

        {hasNonZeroBalance && (
          <div className="rounded-[var(--radius-md)] border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--warning)] font-semibold">Current Balance:</span>
              <MoneyDisplay
                amountMinor={account.balance_minor}
                currency={account.currency}
                minorUnit={account.minor_unit}
                className="text-sm font-semibold"
              />
            </div>
            <CheckboxField
              checked={acknowledge}
              onChange={(e) => setAcknowledge(e.target.checked)}
              label="I acknowledge that this account has an active non-zero balance."
            />
          </div>
        )}

        <Field label="Reason for Archiving" required>
          {({ id }) => (
            <TextInput
              id={id}
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Account closed at branch, switched providers"
            />
          )}
        </Field>
      </form>
    </DialogShell>
  );
};
