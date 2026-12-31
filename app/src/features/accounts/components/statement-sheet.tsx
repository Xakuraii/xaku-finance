import React, { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  RotateCcw,
  ShieldCheck,
  Wallet,
  ArrowRightLeft,
  UploadCloud,
  Pencil,
  Calendar,
  History,
  MinusCircle,
  Smartphone,
  CreditCard,
  Banknote,
  Trash2,
  PlusCircle,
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
import {
  convertMajorToUsdAndKhr,
  formatKhr,
  formatUsd,
  parseNumeric,
  useCurrency,
} from "@/lib/currency-context";
import { formatAccountType } from "@/lib/format";
import { CreateTransactionDrawer } from "@/features/transactions/components/create-transaction-drawer";
import { queryKeys } from "@/lib/query-keys";
import {
  Button,
  Card,
  CardContent,
  CheckboxField,
  DataTableContainer,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/i18n-context";

export const StatementSheet: React.FC = () => {
  const { t } = useI18n();
  const { mode, dualPrimary, usdToKhrRate } = useCurrency();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isTransferHistoryOpen, setIsTransferHistoryOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isQuickMoneyOpen, setIsQuickMoneyOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [customGroupNames, setCustomGroupNames] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("xaku_custom_money_groups");
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [newGroupName, setNewGroupName] = useState("");
  const [showCustomGroupInput, setShowCustomGroupInput] = useState(false);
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
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.is_archived),
    [accounts]
  );

  const handleAddCustomGroup = () => {
    const trimmed = newGroupName.trim();
    if (!trimmed || customGroupNames.includes(trimmed)) return;
    const next = [...customGroupNames, trimmed];
    setCustomGroupNames(next);
    try {
      localStorage.setItem("xaku_custom_money_groups", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    setNewGroupName("");
    setShowCustomGroupInput(false);
  };

  const displayedAccounts = useMemo(() => {
    let list = accounts;
    if (groupFilter) {
      list = list.filter((a) => a.storage_group === groupFilter);
    }
    if (typeFilter !== "all") {
      if (typeFilter === "credit_card") {
        list = list.filter((a) => a.nature === "liability" || a.account_type === "credit_card");
      } else if (typeFilter === "savings") {
        list = list.filter((a) => a.account_type === "savings" || a.account_type === "investment");
      } else {
        list = list.filter((a) => a.storage_group === typeFilter && a.nature !== "liability");
      }
    }
    return list;
  }, [accounts, groupFilter, typeFilter]);

  const moneyGroups = useMemo(() => {
    const empty = () => ({ usd: 0, khr: 0, creditUsd: 0, count: 0 });
    const phone = empty();
    const card = empty();
    const cash = empty();
    const other = empty();

    for (const acc of activeAccounts) {
      const target =
        acc.storage_group === "bank_phone"
          ? phone
          : acc.storage_group === "bank_card"
          ? card
          : acc.storage_group === "cash_manual"
          ? cash
          : other;
      target.count += 1;
      if (acc.nature === "liability") {
        target.creditUsd += Math.max(0, parseNumeric(acc.balance));
        continue;
      }
      const amt = parseNumeric(acc.balance);
      if (acc.currency.toUpperCase() === "KHR") {
        target.khr += amt;
      } else {
        target.usd += amt;
      }
    }

    const totalUsd = phone.usd + card.usd + cash.usd + other.usd;
    const totalKhr = phone.khr + card.khr + cash.khr + other.khr;
    const totalCreditUsd = phone.creditUsd + card.creditUsd + cash.creditUsd + other.creditUsd;
    const combinedSum = (u: number, k: number) => {
      const fromKhr = convertMajorToUsdAndKhr(k, "KHR", usdToKhrRate);
      const sumUsd = u + fromKhr.usd;
      const sumKhr = u * usdToKhrRate + k;
      const useKhrPrimary = mode === "KHR" || (mode === "BOTH" && dualPrimary === "KHR");
      return {
        primary: useKhrPrimary ? formatKhr(sumKhr) : formatUsd(sumUsd),
        secondary: useKhrPrimary ? formatUsd(sumUsd) : formatKhr(sumKhr),
      };
    };

    return {
      total: combinedSum(totalUsd, totalKhr),
      totalUsd,
      totalKhr,
      totalCreditUsd,
      buckets: [
        {
          key: "bank_phone",
          group: t("In Bank"),
          title: t("Phone App Account"),
          icon: <Smartphone className="w-4 h-4" />,
          tone: "bg-[var(--info-bg)] text-[var(--info)] border-[var(--info-border)]",
          usd: phone.usd,
          khr: phone.khr,
          creditUsd: phone.creditUsd,
          count: phone.count,
          combined: combinedSum(phone.usd, phone.khr),
        },
        {
          key: "bank_card",
          group: t("In Bank"),
          title: t("Physical Card (Outside Phone)"),
          icon: <CreditCard className="w-4 h-4" />,
          tone: "bg-[var(--accent-subtle)] text-[var(--accent-text)] border-[var(--accent-border)]",
          usd: card.usd,
          khr: card.khr,
          creditUsd: card.creditUsd,
          count: card.count,
          combined: combinedSum(card.usd, card.khr),
        },
        {
          key: "cash_manual",
          group: t("Cash"),
          title: t("Cash (Manual)"),
          icon: <Banknote className="w-4 h-4" />,
          tone: "bg-[var(--positive-bg)] text-[var(--positive)] border-[var(--positive-border)]",
          usd: cash.usd,
          khr: cash.khr,
          creditUsd: cash.creditUsd,
          count: cash.count,
          combined: combinedSum(cash.usd, cash.khr),
        },
      ],
    };
  }, [activeAccounts, dualPrimary, mode, t, usdToKhrRate]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Money")}
        subtitle={t("Your bank app accounts, physical cards, and manual cash — separate USD & KHR plus combined total.")}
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
              variant="secondary"
              size="sm"
              leftIcon={<PlusCircle className="w-3.5 h-3.5 text-[var(--positive)]" />}
              onClick={() => setIsQuickMoneyOpen(true)}
              disabled={activeAccounts.length === 0}
            >
              {t("Add / Spend Money")}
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

      {/* Combined Total + Money Location Cards (Bank Phone / Card / Cash Manual — USD & KHR) */}
      {activeAccounts.length > 0 && (
        <div className="space-y-4">
          <Card padding="sm" className="bg-[var(--surface)] border-[var(--accent-border)]">
            <CardContent className="p-2 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {t("Combined Total Money (USD + KHR)")}
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-3">
                  <span className="font-display text-2xl sm:text-3xl font-extrabold font-tabular text-[var(--accent-text)]">
                    {moneyGroups.total.primary}
                  </span>
                  <span className="text-sm font-mono text-[var(--text-muted)] tabular-nums">
                    {moneyGroups.total.secondary}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5">
                  <div className="text-[10px] uppercase text-[var(--text-faint)]">USD ($)</div>
                  <div className="font-mono text-sm font-bold text-[var(--text)]">
                    {formatUsd(moneyGroups.totalUsd)}
                  </div>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5">
                  <div className="text-[10px] uppercase text-[var(--text-faint)]">KHR (៛)</div>
                  <div className="font-mono text-sm font-bold text-[var(--text)]">
                    {formatKhr(moneyGroups.totalKhr)}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {moneyGroups.buckets.map((b) => {
              const isSelected = groupFilter === b.key;
              return (
                <button
                  key={b.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setGroupFilter((prev) => (prev === b.key ? null : b.key))}
                  className={cn(
                    "text-left flex flex-col gap-3 rounded-[var(--radius-xl)] border bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)] cursor-pointer transition-all hover:border-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]",
                    isSelected
                      ? "border-[var(--accent)] ring-1 ring-[var(--accent-soft)]"
                      : "border-[var(--border)]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] border",
                          b.tone
                        )}
                      >
                        {b.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                          {b.group}
                        </div>
                        <div className="text-xs sm:text-[13px] font-semibold text-[var(--text)] truncate">
                          {b.title}
                        </div>
                      </div>
                    </div>
                    <StatusBadge tone={isSelected ? "accent" : "neutral"}>
                      {t("{count} accts", { count: b.count })}
                    </StatusBadge>
                  </div>

                  <div>
                    <div className="font-tabular text-lg font-bold text-[var(--text)]">
                      {b.combined.primary}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                      {b.combined.secondary}
                    </div>
                    {b.creditUsd > 0 && (
                      <div className="mt-1 text-[10px] font-mono text-[var(--negative)]">
                        {t("Credit owed: {amount}", { amount: formatUsd(b.creditUsd) })}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 mt-auto pt-2 border-t border-[var(--border-subtle)] w-full">
                    <div className="rounded-[var(--radius-md)] bg-[var(--surface-raised)] px-2.5 py-1.5">
                      <div className="text-[10px] text-[var(--text-faint)]">USD ($)</div>
                      <div className="font-mono text-xs font-semibold text-[var(--text)] truncate">
                        {formatUsd(b.usd)}
                      </div>
                    </div>
                    <div className="rounded-[var(--radius-md)] bg-[var(--surface-raised)] px-2.5 py-1.5">
                      <div className="text-[10px] text-[var(--text-faint)]">KHR (៛)</div>
                      <div className="font-mono text-xs font-semibold text-[var(--text)] truncate">
                        {formatKhr(b.khr)}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Pills + Custom Money Method Names */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("Filter accounts by type")}>
          {[
            { id: "all", label: t("All") },
            { id: "bank_phone", label: t("Phone Bank App") },
            { id: "bank_card", label: t("Physical Card") },
            { id: "cash_manual", label: t("Cash in Hand") },
            { id: "savings", label: t("Savings & Invest") },
            { id: "credit_card", label: t("Credit Card") },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={typeFilter === opt.id}
              onClick={() => {
                setTypeFilter(opt.id);
                setGroupFilter(null);
              }}
              className={cn(
                "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                typeFilter === opt.id
                  ? "bg-[var(--accent)] text-[var(--on-accent)] border-transparent font-semibold"
                  : "bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)] hover:border-[var(--border-strong)]"
              )}
            >
              {opt.label}
            </button>
          ))}
          {customGroupNames.map((gName) => (
            <span
              key={gName}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-secondary)]"
            >
              {gName}
              <button
                type="button"
                aria-label={t("Remove custom method {name}", { name: gName })}
                onClick={() => {
                  const next = customGroupNames.filter((x) => x !== gName);
                  setCustomGroupNames(next);
                  try {
                    localStorage.setItem("xaku_custom_money_groups", JSON.stringify(next));
                  } catch {
                    // ignore
                  }
                }}
                className="text-[var(--text-faint)] hover:text-[var(--negative)] cursor-pointer ml-0.5"
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          {showCustomGroupInput ? (
            <>
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddCustomGroup();
                }}
                placeholder={t("e.g. Safe Box, E-Wallet")}
                className="h-7 px-2.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
              <Button variant="primary" size="xs" onClick={handleAddCustomGroup}>
                {t("Save")}
              </Button>
              <Button variant="ghost" size="xs" onClick={() => setShowCustomGroupInput(false)}>
                {t("Cancel")}
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              size="xs"
              leftIcon={<Plus className="w-3 h-3" />}
              onClick={() => setShowCustomGroupInput(true)}
            >
              {t("Custom Method")}
            </Button>
          )}
        </div>
      </div>

      {/* Statement Table */}
      <DataTableContainer ariaLabel={t("Account table")}>
        <table className="w-full text-left text-sm min-w-[640px]">
          <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <tr>
              <th scope="col" className="py-3 px-4">{t("Account / Wallet")}</th>
              <th scope="col" className="py-3 px-4">{t("Where It's Kept")}</th>
              <th scope="col" className="py-3 px-4">{t("Currency")}</th>
              <th scope="col" className="py-3 px-4">{t("Available to Spend")}</th>
              <th scope="col" className="py-3 px-4 text-right">{t("Current Balance")}</th>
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
              displayedAccounts.map((acc) => (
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
                    <div>{t(formatAccountType(acc.account_type))}</div>
                    <div className="mt-1">
                      <StatusBadge
                        tone={
                          acc.storage_group === "cash_manual"
                            ? "positive"
                            : acc.storage_group === "bank_card"
                            ? "accent"
                            : acc.storage_group === "bank_phone"
                            ? "info"
                            : "neutral"
                        }
                      >
                        {acc.storage_group === "bank_phone"
                          ? t("Phone App")
                          : acc.storage_group === "bank_card"
                          ? t("Physical Card")
                          : acc.storage_group === "cash_manual"
                          ? t("Cash (Manual)")
                          : t("Other")}
                      </StatusBadge>
                    </div>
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
                          leftIcon={<Trash2 className="w-3.5 h-3.5 text-[var(--negative)]" />}
                          onClick={() => setAccountToArchive(acc)}
                          className="hover:text-[var(--negative)]"
                          title={t("Delete / remove account")}
                        >
                          {t("Delete")}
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

      <CreateTransactionDrawer
        isOpen={isQuickMoneyOpen}
        onClose={() => setIsQuickMoneyOpen(false)}
      />
    </div>
  );
};
