import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowRightLeft, Calendar, Pencil } from "lucide-react";
import { Account } from "../types";
import { setOpeningBalance, updateAccount } from "../api";
import { archiveTransfer, getTransfers } from "@/features/transfers/api/transfers-api";
import { queryKeys } from "@/lib/query-keys";
import { IpcError } from "@/lib/ipc/client";
import { parseMoneyInput } from "@/lib/money";
import {
  Button,
  CheckboxField,
  DialogShell,
  EmptyState,
  ErrorState,
  Field,
  Skeleton,
  StatusBadge,
  TextInput,
} from "@/components/ui";
import { cn } from "@/lib/utils";

interface EditAccountDialogProps {
  account: Account | null;
  onClose: () => void;
}

const EditAccountForm: React.FC<{ account: Account; onClose: () => void }> = ({
  account,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const [name, setName] = useState(account.name);
  const [description, setDescription] = useState(account.description || "");
  const [isSpendable, setIsSpendable] = useState(account.is_spendable);
  const [allowsNegative, setAllowsNegative] = useState(account.allows_negative_balance);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      updateAccount(account.id, {
        name: name.trim(),
        description: description.trim() || undefined,
        is_spendable: isSpendable,
        allows_negative_balance: allowsNegative,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      onClose();
    },
    onError: (err: unknown) => {
      setErrMsg(
        err instanceof IpcError || err instanceof Error ? err.message : "Failed to update account."
      );
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        mutation.mutate();
      }}
      className="space-y-4"
    >
      {errMsg && <ErrorState message={errMsg} />}

      <Field label="Account Name" required>
        {({ id }) => (
          <TextInput
            id={id}
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>

      <Field label="Description" optional>
        {({ id }) => (
          <TextInput
            id={id}
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional account notes..."
          />
        )}
      </Field>

      <div className="space-y-2.5 pt-1">
        <CheckboxField
          checked={isSpendable}
          onChange={(e) => setIsSpendable(e.target.checked)}
          label="Include in Safe-to-Spend liquidity"
        />
        <CheckboxField
          checked={allowsNegative}
          onChange={(e) => setAllowsNegative(e.target.checked)}
          label="Allow negative balance (overdraft)"
        />
      </div>

      <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
        <Button variant="ghost" size="sm" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={mutation.isPending}>
          {mutation.isPending ? "Saving..." : "Save Changes"}
        </Button>
      </div>
    </form>
  );
};

export const EditAccountDialog: React.FC<EditAccountDialogProps> = ({ account, onClose }) => (
  <DialogShell
    open={Boolean(account)}
    onOpenChange={(open) => {
      if (!open) onClose();
    }}
    title="Edit Account"
    icon={<Pencil className="w-4 h-4" />}
  >
    {account && <EditAccountForm key={account.id} account={account} onClose={onClose} />}
  </DialogShell>
);

interface OpeningBalanceDialogProps {
  account: Account | null;
  onClose: () => void;
}

const OpeningBalanceForm: React.FC<{ account: Account; onClose: () => void }> = ({
  account,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [asOf, setAsOf] = useState(
    () => account.opened_on || new Date().toISOString().slice(0, 10)
  );
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (serialized: string) =>
      setOpeningBalance(account.id, {
        amount: serialized,
        as_of: asOf,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      onClose();
    },
    onError: (err: unknown) => {
      setErrMsg(
        err instanceof IpcError || err instanceof Error
          ? err.message
          : "Failed to set opening balance."
      );
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = parseMoneyInput(amount, account.minor_unit ?? 2);
        if (!parsed.ok) {
          setErrMsg("Enter a valid non-negative opening amount.");
          return;
        }
        mutation.mutate(parsed.serialized);
      }}
      className="space-y-4"
    >
      {errMsg && <ErrorState message={errMsg} />}

      <div className="grid grid-cols-2 gap-3">
        <Field label={`Amount (${account.currency})`} required>
          {({ id }) => (
            <TextInput
              id={id}
              type="text"
              inputMode="decimal"
              required
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-tabular"
            />
          )}
        </Field>
        <Field label="As-Of Date" required>
          {({ id }) => (
            <TextInput
              id={id}
              type="date"
              required
              value={asOf}
              onChange={(e) => setAsOf(e.target.value)}
              className="font-mono"
            />
          )}
        </Field>
      </div>

      <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
        <Button variant="ghost" size="sm" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={mutation.isPending}>
          {mutation.isPending ? "Posting..." : "Post Opening Balance"}
        </Button>
      </div>
    </form>
  );
};

export const OpeningBalanceDialog: React.FC<OpeningBalanceDialogProps> = ({ account, onClose }) => (
  <DialogShell
    open={Boolean(account)}
    onOpenChange={(open) => {
      if (!open) onClose();
    }}
    title={account ? `Set Opening Balance · ${account.name}` : "Set Opening Balance"}
    description={
      account
        ? `Posts an equity-backed opening balance entry (${account.currency}). Never counted as income.`
        : undefined
    }
    icon={<Calendar className="w-4 h-4" />}
  >
    {account && <OpeningBalanceForm key={account.id} account={account} onClose={onClose} />}
  </DialogShell>
);

interface TransferHistoryDialogProps {
  open: boolean;
  onClose: () => void;
}

export const TransferHistoryDialog: React.FC<TransferHistoryDialogProps> = ({ open, onClose }) => {
  const queryClient = useQueryClient();
  const [includeArchived, setIncludeArchived] = useState(false);

  const { data: transfers = [], isLoading } = useQuery({
    queryKey: ["transfers", includeArchived],
    queryFn: () => getTransfers(includeArchived),
    enabled: open,
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) =>
      archiveTransfer({ transferId: id, reason: "Archived from Transfer History" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transfers"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
    },
  });

  return (
    <DialogShell
      open={open}
      onOpenChange={(val) => {
        if (!val) onClose();
      }}
      title="Internal Transfers"
      description="Review same-currency and cross-currency FX transfers between your accounts."
      icon={<ArrowRightLeft className="w-4 h-4" />}
      size="xl"
    >
      <div className="space-y-3">
        <div className="flex justify-end">
          <CheckboxField
            label="Show reversed"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
          />
        </div>

        {isLoading ? (
          <div className="space-y-2 py-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : transfers.length === 0 ? (
          <EmptyState
            title="No transfers recorded yet"
            description="Transfer balances between your accounts to view movement history here."
            dashed
          />
        ) : (
          <div className="space-y-2.5">
            {transfers.map((tr) => (
              <div
                key={tr.id}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[var(--radius-lg)] border border-[var(--border)]",
                  tr.is_archived
                    ? "opacity-60 bg-[var(--surface-inset)]"
                    : "bg-[var(--surface-raised)]"
                )}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-semibold text-[var(--text)] flex items-center gap-2">
                    <span>{tr.source_account.name}</span>
                    <span className="text-[var(--accent-text)]">→</span>
                    <span>{tr.destination_account.name}</span>
                    {tr.is_archived && <StatusBadge tone="neutral">Reversed</StatusBadge>}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--text-muted)]">
                    {tr.occurred_on} · Rate {tr.rate}
                    {tr.notes ? ` · ${tr.notes}` : ""}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right font-tabular text-xs">
                    <div className="font-semibold text-[var(--text)]">
                      -{tr.amount} {tr.source_account.currency}
                    </div>
                    <div className="text-[11px] text-[var(--positive)]">
                      +{tr.destination_amount} {tr.destination_account.currency}
                    </div>
                  </div>
                  {!tr.is_archived && (
                    <button
                      type="button"
                      disabled={archiveMutation.isPending}
                      onClick={() => archiveMutation.mutate(tr.id)}
                      className="p-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--negative)] hover:border-[var(--negative-border)] cursor-pointer transition-colors"
                      title="Reverse / archive transfer"
                      aria-label="Reverse transfer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DialogShell>
  );
};
