import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowRightLeft, Calendar, Pencil, X, AlertCircle } from "lucide-react";
import { Account } from "../types";
import { setOpeningBalance, updateAccount } from "../api";
import { archiveTransfer, getTransfers } from "@/features/transfers/api/transfers-api";
import { queryKeys } from "@/lib/query-keys";
import { IpcError } from "@/lib/ipc/client";
import { parseMoneyInput } from "@/lib/money";

interface EditAccountDialogProps {
  account: Account | null;
  onClose: () => void;
}

export const EditAccountDialog: React.FC<EditAccountDialogProps> = ({ account, onClose }) => {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isSpendable, setIsSpendable] = useState(true);
  const [allowsNegative, setAllowsNegative] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (account) {
      setName(account.name);
      setDescription(account.description || "");
      setIsSpendable(account.is_spendable);
      setAllowsNegative(account.allows_negative_balance);
      setErrMsg(null);
    }
  }, [account]);

  const mutation = useMutation({
    mutationFn: () =>
      updateAccount(account!.id, {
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
      setErrMsg(err instanceof IpcError || err instanceof Error ? err.message : "Failed to update account.");
    },
  });

  if (!account) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3 mb-4">
          <div className="flex items-center gap-2">
            <Pencil className="w-4 h-4 text-gold" />
            <h2 className="text-base font-semibold text-main">Edit Account</h2>
          </div>
          <button onClick={onClose} className="text-muted hover:text-main cursor-pointer" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        {errMsg && (
          <div className="mb-3 flex items-center gap-2 rounded-lg bg-[var(--negative-bg)] border border-[var(--negative-border)] p-3 text-xs text-[var(--negative)]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errMsg}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Account Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 text-sm text-main focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional account notes..."
              className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 text-sm text-main focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs text-main cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isSpendable}
                onChange={(e) => setIsSpendable(e.target.checked)}
                className="rounded border-[var(--border)] accent-[var(--accent)]"
              />
              Include in Safe-to-Spend liquidity
            </label>
            <label className="flex items-center gap-2 text-xs text-main cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allowsNegative}
                onChange={(e) => setAllowsNegative(e.target.checked)}
                className="rounded border-[var(--border)] accent-[var(--accent)]"
              />
              Allow negative balance (overdraft)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
            <button type="button" onClick={onClose} className="px-3.5 py-1.5 text-xs text-muted hover:text-main cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="px-4 py-1.5 rounded-lg bg-gold text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {mutation.isPending ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface OpeningBalanceDialogProps {
  account: Account | null;
  onClose: () => void;
}

export const OpeningBalanceDialog: React.FC<OpeningBalanceDialogProps> = ({ account, onClose }) => {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [asOf, setAsOf] = useState(() => new Date().toISOString().slice(0, 10));
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (account) {
      setAmount("");
      setAsOf(account.opened_on || new Date().toISOString().slice(0, 10));
      setErrMsg(null);
    }
  }, [account]);

  const mutation = useMutation({
    mutationFn: (serialized: string) =>
      setOpeningBalance(account!.id, {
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
      setErrMsg(err instanceof IpcError || err instanceof Error ? err.message : "Failed to set opening balance.");
    },
  });

  if (!account) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3 mb-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-gold" />
            <h2 className="text-base font-semibold text-main">
              Set Opening Balance · {account.name}
            </h2>
          </div>
          <button onClick={onClose} className="text-muted hover:text-main cursor-pointer" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-muted mb-4">
          Posts an equity-backed opening balance entry ({account.currency}). Never counted as income.
        </p>

        {errMsg && (
          <div className="mb-3 flex items-center gap-2 rounded-lg bg-[var(--negative-bg)] border border-[var(--negative-border)] p-3 text-xs text-[var(--negative)]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errMsg}</span>
          </div>
        )}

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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                Amount ({account.currency})
              </label>
              <input
                type="text"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 text-sm font-mono text-main focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">As-Of Date</label>
              <input
                type="date"
                required
                value={asOf}
                onChange={(e) => setAsOf(e.target.value)}
                className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 text-sm text-main focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
            <button type="button" onClick={onClose} className="px-3.5 py-1.5 text-xs text-muted hover:text-main cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="px-4 py-1.5 rounded-lg bg-gold text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {mutation.isPending ? "Posting..." : "Post Opening Balance"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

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

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <ArrowRightLeft className="w-4 h-4 text-gold" />
            <div>
              <h2 className="text-base font-semibold text-main">Internal Transfers</h2>
              <p className="text-xs text-muted">
                Review same-currency and cross-currency FX transfers between your accounts.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-muted cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="rounded border-[var(--border)] accent-[var(--accent)]"
              />
              Show reversed
            </label>
            <button onClick={onClose} className="text-muted hover:text-main cursor-pointer" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-2.5">
          {isLoading ? (
            <div className="py-10 text-center text-xs text-muted">Loading transfers...</div>
          ) : transfers.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted border border-dashed border-[var(--border)] rounded-xl">
              No transfers recorded yet.
            </div>
          ) : (
            transfers.map((tr) => (
              <div
                key={tr.id}
                className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--border)] ${
                  tr.is_archived ? "opacity-60 bg-[var(--surface-raised)]" : "bg-[var(--surface-raised)]/40"
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-semibold text-main flex items-center gap-2">
                    <span>{tr.source_account.name}</span>
                    <span className="text-gold">→</span>
                    <span>{tr.destination_account.name}</span>
                    {tr.is_archived && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-muted">
                        Reversed
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-muted">
                    {tr.occurred_on} · Rate {tr.rate}
                    {tr.notes ? ` · ${tr.notes}` : ""}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right font-mono text-xs">
                    <div className="font-semibold text-main">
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
                      className="p-1.5 rounded-lg border border-[var(--border)] text-muted hover:text-[var(--negative)] hover:border-[var(--negative-border)] cursor-pointer"
                      title="Reverse / archive transfer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
