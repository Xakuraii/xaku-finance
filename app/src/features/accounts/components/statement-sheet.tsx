import React, { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Archive,
  RotateCcw,
  ShieldCheck,
  Wallet,
  ArrowRightLeft,
  UploadCloud,
  Pencil,
  Calendar,
  History,
  MinusCircle,
} from "lucide-react";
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
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CheckboxField,
  DataTableContainer,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { RankedHorizontalBarChart, getCategoryColor } from "@/components/charts";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/i18n-context";

export const StatementSheet: React.FC = () => {
  const { t } = useI18n();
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

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.is_archived),
    [accounts]
  );

  // Group positive account balances by native currency so USD & KHR are never silently mixed
  const allocationByCurrency = useMemo(() => {
    const groups = new Map<string, Account[]>();
    for (const acc of activeAccounts) {
      const code = acc.currency.toUpperCase();
      const list = groups.get(code) ?? [];
      list.push(acc);
      groups.set(code, list);
    }
    return Array.from(groups.entries()).map(([curr, list]) => {
      const sorted = [...list].sort((a, b) => b.balance_minor - a.balance_minor);
      const totalAbs = sorted.reduce((sum, a) => sum + Math.max(0, a.balance_minor), 0);
      return {
        currency: curr,
        items: sorted.map((a, idx) => {
          const val = Math.max(0, a.balance_minor);
          const pct = totalAbs > 0 ? (val / totalAbs) * 100 : 0;
          return {
            key: a.id,
            label: a.name,
            value: val,
            displayValue: `${a.balance} ${a.currency}`,
            percentage: totalAbs > 0 ? pct : undefined,
            subtitle: t(formatAccountType(a.account_type)),
            color: getCategoryColor(idx),
          };
        }),
      };
    });
  }, [activeAccounts, t]);

  const spendableCount = activeAccounts.filter((a) => a.is_spendable).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Accounts")}
        subtitle={t("Manage checking, cash, savings, and credit balances derived strictly from ledger postings.")}
        icon={<Wallet className="w-5 h-5" />}
        actions={
          <>
            <CheckboxField
              label={t("Show Archived")}
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="mr-1"
            />
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<UploadCloud className="w-3.5 h-3.5 text-[var(--accent-text)]" />}
              onClick={() => setIsImportOpen(true)}
            >
              {t("Import statement")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<History className="w-3.5 h-3.5" />}
              onClick={() => setIsTransferHistoryOpen(true)}
            >
              {t("Transfers")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowRightLeft className="w-3.5 h-3.5 text-[var(--accent-text)]" />}
              onClick={() => setIsTransferOpen(true)}
              disabled={activeAccounts.length < 2}
            >
              {t("Transfer")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setIsCreateOpen(true)}
            >
              {t("New Account")}
            </Button>
          </>
        }
      />

      {/* Allocation & Summary Strip */}
      {activeAccounts.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <Card padding="sm" className="lg:col-span-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="type-label">{t("Account Directory")}</span>
              <Link
                to="/app/dashboard"
                className="text-xs font-medium text-[var(--accent-text)] hover:underline"
              >
                {t("View balance overview")}
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] p-2.5">
                <div className="text-[10px] text-[var(--text-faint)] uppercase">{t("Active")}</div>
                <div className="font-tabular text-lg font-bold text-[var(--text)]">
                  {activeAccounts.length}
                </div>
              </div>
              <div className="rounded-[var(--radius-md)] border border-[var(--positive-border)] bg-[var(--positive-bg)] p-2.5">
                <div className="text-[10px] text-[var(--positive)] uppercase">{t("Spendable")}</div>
                <div className="font-tabular text-lg font-bold text-[var(--text)]">
                  {spendableCount}
                </div>
              </div>
              <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] p-2.5">
                <div className="text-[10px] text-[var(--text-faint)] uppercase">{t("Excluded")}</div>
                <div className="font-tabular text-lg font-bold text-[var(--text)]">
                  {activeAccounts.length - spendableCount}
                </div>
              </div>
            </div>
          </Card>

          <Card padding="sm" className="lg:col-span-8">
            <CardHeader className="pb-2.5">
              <CardTitle className="text-xs uppercase tracking-wider text-[var(--text-muted)]">
                {t("Account Allocation (by native currency)")}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3 grid grid-cols-1 md:grid-cols-2 gap-5">
              {allocationByCurrency.map((group) => (
                <div key={group.currency} className="space-y-2">
                  <div className="text-[11px] font-mono font-semibold text-[var(--accent-text)]">
                    {t("{currency} Accounts", { currency: group.currency })}
                  </div>
                  <RankedHorizontalBarChart items={group.items} maxItems={5} />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Statement Table */}
      <DataTableContainer ariaLabel={t("Account table")}>
        <table className="w-full text-left text-sm min-w-[640px]">
          <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <tr>
              <th scope="col" className="py-3 px-4">{t("Account Name")}</th>
              <th scope="col" className="py-3 px-4">{t("Type")}</th>
              <th scope="col" className="py-3 px-4">{t("Currency")}</th>
              <th scope="col" className="py-3 px-4">{t("Spendable")}</th>
              <th scope="col" className="py-3 px-4 text-right">{t("Ledger Balance")}</th>
              <th scope="col" className="py-3 px-4 text-right">{t("Actions")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)] font-normal">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="p-4">
                  <div className="space-y-2">
                    <Skeleton className="h-9 w-full" />
                    <Skeleton className="h-9 w-full" />
                    <Skeleton className="h-9 w-full" />
                  </div>
                </td>
              </tr>
            ) : error && accounts.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-4">
                  <ErrorState
                    title={t("Could not load accounts")}
                    message={error.message}
                    onRetry={() => void refetch()}
                  />
                </td>
              </tr>
            ) : accounts.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-4">
                  <EmptyState
                    icon={<Wallet className="w-5 h-5" />}
                    title={t("No accounts found")}
                    description={t("Add a checking account, cash wallet, or savings account to begin recording transactions.")}
                    action={
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Plus className="w-3.5 h-3.5" />}
                        onClick={() => setIsCreateOpen(true)}
                      >
                        {t("New Account")}
                      </Button>
                    }
                  />
                </td>
              </tr>
            ) : (
              accounts.map((acc) => (
                <tr
                  key={acc.id}
                  className={cn(
                    "hover:bg-[var(--surface-raised)]/70 transition-colors",
                    acc.is_archived && "opacity-60 bg-[var(--surface-inset)]"
                  )}
                >
                  <td className="py-3 px-4">
                    <div className="font-medium text-[var(--text)] flex items-center gap-2">
                      <span>{acc.name}</span>
                      {acc.is_archived && <StatusBadge tone="neutral">{t("Archived")}</StatusBadge>}
                    </div>
                    {acc.description && (
                      <div className="text-xs text-[var(--text-muted)] truncate max-w-xs mt-0.5">
                        {acc.description}
                      </div>
                    )}
                  </td>

                  <td className="py-3 px-4 text-xs text-[var(--text-muted)]">
                    {t(formatAccountType(acc.account_type))}
                  </td>

                  <td className="py-3 px-4">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] font-mono text-[11px] font-medium text-[var(--text)]">
                      {acc.currency}
                    </span>
                  </td>

                  <td className="py-3 px-4">
                    {acc.is_spendable ? (
                      <StatusBadge tone="positive" icon={<ShieldCheck className="w-3 h-3" />}>
                        {t("Spendable")}
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="neutral" icon={<MinusCircle className="w-3 h-3" />}>
                        {t("Excluded")}
                      </StatusBadge>
                    )}
                  </td>

                  <td className="py-3 px-4 text-right">
                    <MoneyDisplay
                      amountMinor={acc.balance_minor}
                      currency={acc.currency}
                      minorUnit={acc.minor_unit}
                      className="font-semibold text-sm"
                    />
                  </td>

                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {acc.is_archived ? (
                      <Button
                        variant="ghost"
                        size="xs"
                        leftIcon={<RotateCcw className="w-3.5 h-3.5 text-[var(--accent-text)]" />}
                        onClick={() => restoreMutation.mutate(acc.id)}
                      >
                        {t("Restore")}
                      </Button>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="xs"
                          leftIcon={<Calendar className="w-3.5 h-3.5" />}
                          onClick={() => setAccountForOpening(acc)}
                          title={t("Set opening balance")}
                        >
                          {t("Opening")}
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          leftIcon={<Pencil className="w-3.5 h-3.5" />}
                          onClick={() => setAccountToEdit(acc)}
                          title={t("Edit account")}
                        >
                          {t("Edit")}
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          leftIcon={<Archive className="w-3.5 h-3.5 text-[var(--negative)]" />}
                          onClick={() => setAccountToArchive(acc)}
                          className="hover:text-[var(--negative)]"
                          title={t("Archive account")}
                        >
                          {t("Archive")}
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </DataTableContainer>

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
