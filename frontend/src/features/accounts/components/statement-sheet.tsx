import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Archive, RotateCcw, ShieldCheck, Wallet, ArrowRightLeft, UploadCloud, Pencil, Calendar, History } from "lucide-react";
import { getAccounts, restoreAccount } from "../api";
import { Account } from "../types";
import { CreateAccountDialog } from "./create-account-dialog";
import { ArchiveAccountDialog } from "./archive-account-dialog";
import {
  EditAccountDialog,
  OpeningBalanceDialog,
  TransferHistoryDialog,
} from "./account-actions-dialogs";
import { TransferDialog } from "@/features/transfers/components/transfer-dialog";
import { ImportWizardDialog } from "@/features/imports/components/import-wizard-dialog";
import { MoneyDisplay } from "@/components/money";
import { formatAccountType } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";

export const StatementSheet: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isTransferHistoryOpen, setIsTransferHistoryOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [accountToArchive, setAccountToArchive] = useState<Account | null>(null);
  const [accountToEdit, setAccountToEdit] = useState<Account | null>(null);
  const [accountForOpening, setAccountForOpening] = useState<Account | null>(null);

  const { data: accounts = [], isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.accounts.list(includeArchived),
    queryFn: () => getAccounts(includeArchived),
  });
  const closeCreate = () => {
    setIsCreateOpen(false);
    if (searchParams.get("action") === "new") {
      const next = new URLSearchParams(searchParams);
      next.delete("action");
      setSearchParams(next, { replace: true });
    }
  };

  const restoreMutation = useMutation({
    mutationFn: restoreAccount,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
    },
  });

  return (
    <div className="space-y-6">
      {/* Action header */}
      <div className="workspace-page-header">
        <div>
          <h1 className="workspace-page-title">
            Accounts
          </h1>
          <p className="text-xs text-muted mt-1">
            Track balances and move money between your accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <label className="flex items-center gap-2 text-xs text-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="rounded border-[var(--border)] bg-[var(--surface)] accent-[var(--accent)]"
            />
            Show Archived
          </label>

          <button
            onClick={() => setIsImportOpen(true)}
            className="flex items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] px-3 py-2 text-xs font-medium text-main cursor-pointer shadow-xs transition-colors"
            title="Import a CSV or spreadsheet statement"
          >
            <UploadCloud className="w-3.5 h-3.5 text-gold" />
            Import statement
          </button>

          <button
            onClick={() => setIsTransferHistoryOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] px-3 py-2 text-xs font-medium text-main cursor-pointer shadow-xs transition-colors"
            title="View & manage transfers"
          >
            <History className="w-3.5 h-3.5 text-muted" />
            Transfers
          </button>

          <button
            onClick={() => setIsTransferOpen(true)}
            className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] px-3.5 py-2 text-xs font-medium text-main cursor-pointer shadow-xs transition-colors"
          >
            <ArrowRightLeft className="w-4 h-4 text-gold" />
            Transfer
          </button>

          <button
            onClick={() => setIsCreateOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-gold px-3.5 py-2 text-xs font-semibold cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Account
          </button>
        </div>
      </div>

      {accounts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
          <span>{accounts.length} {accounts.length === 1 ? "account" : "accounts"}</span>
          <Link to="/app/dashboard" className="text-xs font-semibold text-gold hover:underline">View balance overview</Link>
        </div>
      )}

      {/* Statement Table */}
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-xs">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Account table">
          <table className="w-full text-left text-sm min-w-[620px]">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs font-medium text-[var(--text-muted)]">
              <tr>
                <th className="py-3 px-4">Account Name</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Spendable</th>
                <th className="py-3 px-4 text-right">Ledger Balance</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] font-normal">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-muted">
                    Loading accounts...
                  </td>
                </tr>
              ) : error && accounts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm">
                    <p role="alert" className="text-negative">Could not load accounts. {error.message}</p>
                    <button type="button" onClick={() => void refetch()} className="mt-2 cursor-pointer font-semibold text-gold">Try again</button>
                  </td>
                </tr>
              ) : accounts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-muted">
                    <Wallet className="w-8 h-8 mx-auto text-faint mb-2" />
                    <p className="text-sm font-medium text-main">No accounts found</p>
                    <p className="text-xs text-faint mt-1">
                      Add a checking account, cash wallet, or savings account to get started.
                    </p>
                  </td>
                </tr>
              ) : (
                accounts.map((acc) => (
                  <tr
                    key={acc.id}
                    className={`hover:bg-[var(--surface-raised)] transition-colors ${
                      acc.is_archived ? "opacity-60 bg-black/10" : ""
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-main flex items-center gap-2">
                        {acc.name}
                        {acc.is_archived && (
                          <span className="text-[10px] rounded bg-[var(--surface-raised)] border border-[var(--border)] px-1.5 py-0.5 text-faint">
                            Archived
                          </span>
                        )}
                      </div>
                      {acc.description && (
                        <div className="text-xs text-muted truncate max-w-xs">{acc.description}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted">
                      {formatAccountType(acc.account_type)}
                    </td>
                    <td className="py-3 px-4">
                      {acc.is_spendable ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-positive">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Spendable
                        </span>
                      ) : (
                        <span className="text-[11px] text-faint">Excluded</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <MoneyDisplay
                        amountMinor={acc.balance_minor}
                        currency={acc.currency}
                        minorUnit={acc.minor_unit}
                        className="font-medium text-sm"
                      />
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {acc.is_archived ? (
                        <button
                          onClick={() => restoreMutation.mutate(acc.id)}
                          className="inline-flex items-center gap-1 text-xs text-gold hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restore
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => setAccountForOpening(acc)}
                            className="inline-flex items-center gap-1 text-xs text-muted hover:text-gold cursor-pointer"
                            title="Set opening balance"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            Opening
                          </button>
                          <button
                            onClick={() => setAccountToEdit(acc)}
                            className="inline-flex items-center gap-1 text-xs text-muted hover:text-main cursor-pointer"
                            title="Edit account"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            onClick={() => setAccountToArchive(acc)}
                            className="inline-flex items-center gap-1 text-xs text-muted hover:text-negative cursor-pointer"
                            title="Archive account"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            Archive
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CreateAccountDialog
        isOpen={isCreateOpen || searchParams.get("action") === "new"}
        onClose={closeCreate}
      />

      <TransferDialog
        open={isTransferOpen}
        onOpenChange={setIsTransferOpen}
        accounts={accounts}
      />

      <ImportWizardDialog
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        accounts={accounts}
      />

      <ArchiveAccountDialog
        account={accountToArchive}
        isOpen={!!accountToArchive}
        onClose={() => setAccountToArchive(null)}
      />

      <EditAccountDialog
        account={accountToEdit}
        onClose={() => setAccountToEdit(null)}
      />

      <OpeningBalanceDialog
        account={accountForOpening}
        onClose={() => setAccountForOpening(null)}
      />

      <TransferHistoryDialog
        open={isTransferHistoryOpen}
        onClose={() => setIsTransferHistoryOpen(false)}
      />
    </div>
  );
};
