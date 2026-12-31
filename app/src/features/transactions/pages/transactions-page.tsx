import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { openPath, revealItemInDir } from "@tauri-apps/plugin-opener";
import { Plus, Search, Download, Tags, CheckCircle2, FolderOpen, ArrowLeftRight } from "lucide-react";
import { archiveTransaction, getTransactions } from "../api";
import { Transaction } from "../types";
import { TransactionsTable } from "../components/transactions-table";
import { CreateTransactionDrawer } from "../components/create-transaction-drawer";
import { TransactionAuditDrawer } from "../components/transaction-audit-drawer";
import { CategoryTagManagerDialog } from "@/features/categories/components/category-tag-manager-dialog";
import { createExport } from "@/features/privacy/api/privacy-api";
import { getAccounts } from "@/features/accounts/api";
import { AccountStorageGroup } from "@/features/accounts/types";
import { fetchCategories } from "@/features/categories/api";
import { queryKeys } from "@/lib/query-keys";
import {
  Button,
  CheckboxField,
  ConfirmDialog,
  ErrorState,
  FilterBar,
  PageHeader,
  SegmentedControl,
  SelectInput,
  StatusBadge,
  TextInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

export const TransactionsPage: React.FC = () => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isCatTagOpen, setIsCatTagOpen] = useState(false);
  const [exportedPath, setExportedPath] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);
  const [deleteAck, setDeleteAck] = useState(false);
  const initialType = searchParams.get("type");
  const [txType, setTxType] = useState<"" | "expense" | "income" | "transfer">(
    initialType === "expense" || initialType === "income" || initialType === "transfer"
      ? initialType
      : ""
  );
  const [accountId, setAccountId] = useState(() => searchParams.get("account") || "");
  const [categoryId, setCategoryId] = useState(() => searchParams.get("category") || "");
  const [status, setStatus] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery.trim());
  const invalidDates = Boolean(fromDate && toDate && fromDate > toDate);

  const filters = {
    transaction_type: txType || undefined,
    account_id: accountId || undefined,
    category_id: categoryId || undefined,
    status: status || undefined,
    from: fromDate || undefined,
    to: toDate || undefined,
    include_archived: includeArchived || undefined,
    q: deferredSearch || undefined,
  };
  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const hasFilters = activeFilterCount > 0;

  const clearFilters = () => {
    setTxType("");
    setAccountId("");
    setCategoryId("");
    setStatus("");
    setFromDate("");
    setToDate("");
    setIncludeArchived(false);
    setSearchQuery("");
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => archiveTransaction(id, "Deleted by user"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["savings-goals"] });
      setTxToDelete(null);
    },
  });

  useEffect(() => {
    if (searchParams.get("action") === "new") {
      setIsCreateOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("action");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const { data: accounts = [] } = useQuery({
    queryKey: queryKeys.accounts.list(false),
    queryFn: () => getAccounts(false),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => fetchCategories(false),
  });

  const {
    data,
    isLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    error,
    refetch,
  } = useInfiniteQuery({
    queryKey: queryKeys.transactions.list(filters),
    enabled: !invalidDates,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => getTransactions({ ...filters, cursor: pageParam, limit: 100 }),
    getNextPageParam: (lastPage) =>
      lastPage.has_more && lastPage.next_cursor ? lastPage.next_cursor : undefined,
  });

  const transactions = useMemo(
    () => data?.pages.flatMap((page) => page.results) || [],
    [data]
  );
  const hasMore = Boolean(hasNextPage);

  const handleExportCsv = async () => {
    setExportError(null);
    setExportedPath(null);
    setIsExporting(true);
    try {
      const chosen = await saveFileDialog({
        defaultPath: "xakufinance-transactions.csv",
        title: t("Export Transactions (CSV)"),
        filters: [{ name: t("CSV File"), extensions: ["csv"] }],
      });
      if (!chosen) return;
      const job = await createExport({
        scope: "transactions",
        format: "csv",
        destination_path: chosen,
        transaction_filters: filters,
      });
      setExportedPath(job.file_path || chosen);
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : t("Failed to export CSV."));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Transactions")}
        subtitle={t("Find, record, and audit income, expenses, and multi-category splits.")}
        icon={<ArrowLeftRight className="w-5 h-5" />}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Tags className="w-3.5 h-3.5 text-[var(--accent-text)]" />}
              onClick={() => setIsCatTagOpen(true)}
            >
              {t("Categories & Tags")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5 text-[var(--accent-text)]" />}
              disabled={
                isExporting ||
                invalidDates ||
                deferredSearch !== searchQuery.trim() ||
                transactions.length === 0
              }
              onClick={() => void handleExportCsv()}
            >
              {isExporting ? t("Exporting...") : t("Export CSV")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setIsCreateOpen(true)}
            >
              {t("Record Transaction")}
            </Button>
          </>
        }
      />

      {exportedPath && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-xl)] border border-[var(--positive-border)] bg-[var(--positive-bg)] px-4 py-2.5 text-xs text-[var(--positive)]">
          <span className="flex items-center gap-2 truncate">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate font-mono">{t("Export saved to {path}", { path: exportedPath })}</span>
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void openPath(exportedPath)}
              className="underline font-semibold cursor-pointer"
            >
              {t("Open")}
            </button>
            <button
              type="button"
              onClick={() => void revealItemInDir(exportedPath)}
              className="inline-flex items-center gap-1 underline font-semibold cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              {t("Folder")}
            </button>
          </div>
        </div>
      )}

      {exportError && <ErrorState title={t("CSV export failed")} message={exportError} />}

      <FilterBar>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            ariaLabel={t("Filter by spend or get")}
            size="xs"
            value={txType}
            onChange={(val) => setTxType(val)}
            options={[
              { value: "", label: t("All Types") },
              { value: "expense", label: t("Spend") },
              { value: "income", label: t("Get") },
              { value: "transfer", label: t("Transfer") },
            ]}
          />
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search
              className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <TextInput
              type="text"
              aria-label={t("Search transactions")}
              placeholder={t("Search by title, merchant, or notes...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 items-end gap-2.5 md:grid-cols-3 xl:grid-cols-5">
          <div>
            <label htmlFor="tx-filter-account" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              {t("Account")}
            </label>
            <SelectInput
              id="tx-filter-account"
              compact
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              aria-label={t("Filter by account")}
            >
              <option value="">{t("All Accounts")}</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </SelectInput>
          </div>

          <div>
            <label htmlFor="tx-filter-cat" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              {t("Category")}
            </label>
            <SelectInput
              id="tx-filter-cat"
              compact
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              aria-label={t("Filter by category")}
            >
              <option value="">{t("All Categories")}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </SelectInput>
          </div>

          <div>
            <label htmlFor="tx-filter-status" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              {t("Status")}
            </label>
            <SelectInput
              id="tx-filter-status"
              compact
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label={t("Filter by status")}
            >
              <option value="">{t("All Statuses")}</option>
              <option value="completed">{t("Completed")}</option>
              <option value="pending">{t("Pending")}</option>
              <option value="cancelled">{t("Cancelled")}</option>
            </SelectInput>
          </div>

          <label className="grid min-w-0 gap-1 text-[11px] font-medium text-[var(--text-muted)]">
            {t("From")}
            <TextInput
              compact
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              invalid={invalidDates}
              className="font-mono"
            />
          </label>

          <label className="grid min-w-0 gap-1 text-[11px] font-medium text-[var(--text-muted)]">
            {t("To")}
            <TextInput
              compact
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              invalid={invalidDates}
              className="font-mono"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-3">
            <CheckboxField
              label={t("Show Archived")}
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
            />
            {hasFilters && (
              <StatusBadge tone="accent">
                {activeFilterCount === 1
                  ? t("1 filter active")
                  : t("{count} filters active", { count: activeFilterCount })}
              </StatusBadge>
            )}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="cursor-pointer px-2 py-1 text-xs font-semibold text-[var(--accent-text)] hover:underline"
            >
              {t("Clear filters")}
            </button>
          )}
        </div>
      </FilterBar>

      {invalidDates ? (
        <ErrorState
          title={t("Invalid date range")}
          message={t("The end date must be on or after the start date.")}
        />
      ) : (
        <>
          {error && (
            <ErrorState
              title={t("Could not load transactions")}
              message={error.message}
              onRetry={() => void refetch()}
            />
          )}
          {!error || transactions.length > 0 ? (
            <section className="min-w-0 space-y-2.5" aria-label={t("Transaction results")}>
              {!isLoading && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span role="status">
                    {transactions.length === 1
                      ? hasMore
                        ? t("1 transaction loaded")
                        : t("1 transaction")
                      : hasMore
                      ? t("{count} transactions loaded", { count: transactions.length })
                      : t("{count} transactions", { count: transactions.length })}
                  </span>
                  <Link
                    to="/app/analytics"
                    className="font-semibold text-[var(--accent-text)] hover:underline"
                  >
                    {t("View analytics")}
                  </Link>
                </div>
              )}
              <TransactionsTable
                transactions={transactions}
                isLoading={isLoading}
                hasFilters={hasFilters}
                paymentMethodByAccountId={accounts.reduce<Record<string, AccountStorageGroup>>(
                  (acc, a) => {
                    acc[a.id] = a.storage_group;
                    return acc;
                  },
                  {}
                )}
                onSelectTransaction={setSelectedTx}
                onDeleteTransaction={setTxToDelete}
              />
            </section>
          ) : null}
        </>
      )}

      {!invalidDates && hasMore && (
        <div className="flex justify-center pt-1">
          <Button
            variant="secondary"
            size="sm"
            loading={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {isFetchingNextPage ? t("Loading more transactions...") : t("Load More Transactions")}
          </Button>
        </div>
      )}

      <CreateTransactionDrawer isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} />

      <CategoryTagManagerDialog open={isCatTagOpen} onOpenChange={setIsCatTagOpen} />

      <TransactionAuditDrawer
        transaction={selectedTx}
        isOpen={!!selectedTx}
        onClose={() => setSelectedTx(null)}
        onTransactionUpdated={(updated) => {
          if (updated.is_archived && !includeArchived) {
            setSelectedTx(null);
          } else {
            setSelectedTx(updated);
          }
        }}
      />
      <ConfirmDialog
        open={Boolean(txToDelete)}
        onOpenChange={(open) => {
          if (!open) {
            setTxToDelete(null);
            setDeleteAck(false);
          }
        }}
        title={
          txToDelete?.status === "completed"
            ? t("Warning: Delete completed transaction?")
            : t("Delete transaction?")
        }
        description={
          txToDelete
            ? txToDelete.status === "completed"
              ? t(
                  '"{title}" ({amount} {currency}) already changed your real balance and monthly totals. Deleting it reverses the entry across connected months and reports.',
                  {
                    title: txToDelete.title,
                    amount: txToDelete.amount,
                    currency: txToDelete.currency,
                  }
                )
              : t(
                  'Remove "{title}" ({amount} {currency})? Its ledger record will be reversed so your balance stays accurate.',
                  {
                    title: txToDelete.title,
                    amount: txToDelete.amount,
                    currency: txToDelete.currency,
                  }
                )
            : ""
        }
        consequence={
          txToDelete?.status === "completed" ? (
            <label className="mt-2 flex items-start gap-2 text-xs text-[var(--text)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={deleteAck}
                onChange={(e) => setDeleteAck(e.target.checked)}
                className="mt-0.5 accent-[var(--negative)] cursor-pointer"
              />
              <span>
                {t("I understand this will update my account balance and connected monthly reports.")}
              </span>
            </label>
          ) : undefined
        }
        confirmLabel={t("Delete Transaction")}
        tone="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (!txToDelete) return;
          if (txToDelete.status === "completed" && !deleteAck) return;
          deleteMutation.mutate(txToDelete.id);
          setDeleteAck(false);
        }}
      />
    </div>
  );
};
