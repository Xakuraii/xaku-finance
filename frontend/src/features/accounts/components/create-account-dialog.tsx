import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X, AlertCircle } from "lucide-react";
import { createAccount } from "../api";
import { listCurrencies } from "@/features/settings/api/settings-api";
import { AccountType } from "../types";
import { queryKeys } from "@/lib/query-keys";
import { IpcError } from "@/lib/ipc/client";

interface CreateAccountDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreateAccountDialog: React.FC<CreateAccountDialogProps> = ({
  isOpen,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("checking");
  const [currency, setCurrency] = useState("USD");
  const [openingBalance, setOpeningBalance] = useState("");
  const [description, setDescription] = useState("");
  const [isSpendable, setIsSpendable] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: currencies = [] } = useQuery({
    queryKey: ["settings", "currencies"],
    queryFn: () => listCurrencies(false),
    enabled: isOpen,
  });

  const mutation = useMutation({
    mutationFn: createAccount,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      onClose();
      // Reset form
      setName("");
      setOpeningBalance("");
      setDescription("");
      setErrorMessage(null);
    },
    onError: (err: unknown) => {
      if (err instanceof IpcError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Failed to create account. Please check your inputs.");
      }
    },
  });

  if (!isOpen) return null;

  const handleTypeChange = (type: AccountType) => {
    setAccountType(type);
    if (type === "savings" || type === "investment" || type === "credit_card") {
      setIsSpendable(false);
    } else {
      setIsSpendable(true);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    mutation.mutate({
      name: name.trim(),
      account_type: accountType,
      currency,
      opening_balance: openingBalance.trim() ? openingBalance.trim() : undefined,
      is_spendable: accountType === "savings" ? false : isSpendable,
      description: description.trim() || undefined,
    });
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => { if (!open && !mutation.isPending) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-1/2 overflow-y-auto rounded-2xl border border-subtle bg-surface p-5 shadow-2xl sm:p-6">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-4 mb-4">
            <div>
              <Dialog.Title className="font-display text-lg font-bold">New account</Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-muted">Choose an account type and its currency.</Dialog.Description>
            </div>
            <Dialog.Close className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface-raised hover:text-main" aria-label="Close account setup" disabled={mutation.isPending}>
              <X className="size-5" />
            </Dialog.Close>
          </div>

          {errorMessage && (
            <div role="alert" className="mb-4 flex items-center gap-2 rounded bg-[var(--negative-bg)] border border-[var(--negative-border)] p-3 text-sm text-[var(--negative)]">
              <AlertCircle className="w-4 h-4 shrink-0 text-negative" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="account-name" className="block text-xs font-medium text-muted mb-1">Account Name</label>
              <input
                id="account-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Main Checking, ABA Mobile, Cash"
                className="w-full rounded bg-[var(--surface)] border border-[var(--border)] px-3 py-2 text-sm text-main focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="account-type" className="block text-xs font-medium text-muted mb-1">Account Type</label>
                <select
                  id="account-type"
                  value={accountType}
                  onChange={(e) => handleTypeChange(e.target.value as AccountType)}
                  className="w-full rounded bg-[var(--surface)] border border-[var(--border)] px-3 py-2 text-sm text-main focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="checking">Checking</option>
                  <option value="savings">Savings</option>
                  <option value="cash">Cash Wallet</option>
                  <option value="ewallet">E-Wallet</option>
                  <option value="credit_card">Credit Card</option>
                  <option value="investment">Investment</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label htmlFor="account-currency" className="block text-xs font-medium text-muted mb-1">Currency</label>
                <select
                  id="account-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded bg-[var(--surface)] border border-[var(--border)] px-3 py-2 text-sm text-main focus:border-[var(--accent)] focus:outline-none"
                >
                  {currencies.length > 0 ? (
                    currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol})
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="USD">USD ($)</option>
                      <option value="KHR">KHR (៛)</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="account-opening-balance" className="block text-xs font-medium text-muted mb-1">
                Opening Balance <span className="text-faint font-normal">(Optional)</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  id="account-opening-balance"
                  inputMode="decimal"
                  aria-describedby="account-opening-help"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded bg-[var(--surface)] border border-[var(--border)] px-3 py-2 text-sm text-main font-tabular focus:border-[var(--accent)] focus:outline-none"
                />
                <span className="absolute right-3 top-2 text-xs text-muted font-tabular">
                  {currency}
                </span>
              </div>
              <p id="account-opening-help" className="mt-1 text-xs text-faint">
                Enter the balance you already have in this account.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="isSpendable"
                checked={accountType === "savings" ? false : isSpendable}
                disabled={accountType === "savings"}
                onChange={(e) => setIsSpendable(e.target.checked)}
                className="rounded border-[var(--border)] bg-[var(--surface)] accent-[var(--accent)]"
              />
              <label
                htmlFor="isSpendable"
                className={`text-xs ${accountType === "savings" ? "text-faint" : "text-muted"}`}
              >
                Designate as Spendable (included in Safe-to-Spend calculations)
              </label>
            </div>

            <div>
              <label htmlFor="account-description" className="block text-xs font-medium text-muted mb-1">
                Description <span className="text-faint font-normal">(Optional)</span>
              </label>
              <textarea
                id="account-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Notes regarding this account..."
                className="w-full rounded bg-[var(--surface)] border border-[var(--border)] px-3 py-2 text-sm text-main focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={onClose}
                disabled={mutation.isPending}
                className="rounded px-4 py-2 text-xs font-medium text-muted hover:text-main cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={mutation.isPending}
                className="rounded bg-gold px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {mutation.isPending ? "Creating..." : "Create Account"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
