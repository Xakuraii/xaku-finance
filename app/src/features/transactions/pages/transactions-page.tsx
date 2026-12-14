import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { openPath, revealItemInDir } from "@tauri-apps/plugin-opener";
import { Plus, Search, Download, Tags, CheckCircle2, FolderOpen, ArrowLeftRight } from "lucide-react";
import { getTransactions } from "../api";
import { Transaction } from "../types";
import { TransactionsTable } from "../components/transactions-table";
import { CreateTransactionDrawer } from "../components/create-transaction-drawer";
import { TransactionAuditDrawer } from "../components/transaction-audit-drawer";
import { CategoryTagManagerDialog } from "@/features/categories/components/category-tag-manager-dialog";
import { createExport } from "@/features/privacy/api/privacy-api";
import { getAccounts } from "@/features/accounts/api";
import { fetchCategories } from "@/features/categories/api";
import { queryKeys } from "@/lib/query-keys";
import {
  Button,
  CheckboxField,
  ErrorState,
  FilterBar,
  PageHeader,
  SelectInput,
  StatusBadge,
  TextInput,
} from "@/components/ui";

export const TransactionsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isCatTagOpen, setIsCatTagOpen] = useState(false);
  const [exportedPath, setExportedPath] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery.trim());
  const invalidDates = Boolean(fromDate && toDate && fromDate > toDate);

  const filters = {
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
    setAccountId("");
    setCategoryId("");
    setStatus("");
    setFromDate("");
    setToDate("");
    setIncludeArchived(false);
    setSearchQuery("");
  };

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
        title: "Export Transactions (CSV)",
        filters: [{ name: "CSV File", extensions: ["csv"] }],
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
      setExportError(err instanceof Error ? err.message : "Failed to export CSV.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        subtitle="Find, record, and audit income, expenses, and multi-category splits."
        icon={<ArrowLeftRight className="w-5 h-5" />}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Tags className="w-3.5 h-3.5 text-[var(--accent-text)]" />}
              onClick={() => setIsCatTagOpen(true)}
            >
              Categories &amp; Tags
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
              {isExporting ? "Exporting..." : "Export CSV"}
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setIsCreateOpen(true)}
            >
              Record Transaction
            </Button>
          </>
        }
      />

      {exportedPath && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-xl)] border border-[var(--positive-border)] bg-[var(--positive-bg)] px-4 py-2.5 text-xs text-[var(--positive)]">
          <span className="flex items-center gap-2 truncate">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate font-mono">Export saved to {exportedPath}</span>
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void openPath(exportedPath)}
              className="underline font-semibold cursor-pointer"
            >
              Open
            </button>
            <button
              type="button"
              onClick={() => void revealItemInDir(exportedPath)}
              className="inline-flex items-center gap-1 underline font-semibold cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Folder
            </button>
          </div>
        </div>
      )}

      {exportError && <ErrorState title="CSV export failed" message={exportError} />}

      <FilterBar>
        <div className="relative min-w-0">
          <Search
            className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <TextInput
            type="text"
            aria-label="Search transactions"
            placeholder="Search by title, merchant, or notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="grid grid-cols-2 items-end gap-2.5 md:grid-cols-3 xl:grid-cols-5">
          <div>
            <label htmlFor="tx-filter-account" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Account
            </label>
            <SelectInput
              id="tx-filter-account"
              compact
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              aria-label="Filter by account"
            >
              <option value="">All Accounts</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </SelectInput>
          </div>

          <div>
            <label htmlFor="tx-filter-cat" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Category
            </label>
            <SelectInput
              id="tx-filter-cat"
              compact
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              aria-label="Filter by category"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </SelectInput>
          </div>

          <div>
            <label htmlFor="tx-filter-status" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Status
            </label>
            <SelectInput
              id="tx-filter-status"
              compact
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
              <option value="cancelled">Cancelled</option>
            </SelectInput>
          </div>

          <label className="grid min-w-0 gap-1 text-[11px] font-medium text-[var(--text-muted)]">
            From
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
            To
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
              label="Show Archived"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
            />
            {hasFilters && (
              <StatusBadge tone="accent">
                {activeFilterCount} filter{activeFilterCount === 1 ? "" : "s"} active
              </StatusBadge>
            )}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="cursor-pointer px-2 py-1 text-xs font-semibold text-[var(--accent-text)] hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      </FilterBar>

      {invalidDates ? (
        <ErrorState
          title="Invalid date range"
          message="The end date must be on or after the start date."
        />
      ) : (
        <>
          {error && (
            <ErrorState
              title="Could not load transactions"
              message={error.message}
              onRetry={() => void refetch()}
            />
          )}
          {!error || transactions.length > 0 ? (
            <section className="min-w-0 space-y-2.5" aria-label="Transaction results">
              {!isLoading && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span role="status">
                    {transactions.length}{" "}
                    {transactions.length === 1 ? "transaction" : "transactions"}
                    {hasMore ? " loaded" : ""}
                  </span>
                  <Link
                    to="/app/analytics"
                    className="font-semibold text-[var(--accent-text)] hover:underline"
                  >
                    View analytics
                  </Link>
                </div>
              )}
              <TransactionsTable
                transactions={transactions}
                isLoading={isLoading}
                hasFilters={hasFilters}
                onSelectTransaction={setSelectedTx}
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
            {isFetchingNextPage ? "Loading more transactions..." : "Load More Transactions"}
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
    </div>
  );
};
