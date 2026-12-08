import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { openPath, revealItemInDir } from "@tauri-apps/plugin-opener";
import { Plus, Search, Download, Tags, CheckCircle2, FolderOpen } from "lucide-react";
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
  const hasFilters = Object.values(filters).some(Boolean);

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
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-main tracking-tight">
            Transactions
          </h1>
          <p className="text-xs text-muted mt-1">
            Find, record, and review income and expenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCatTagOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] px-3 py-2 text-xs font-medium text-main cursor-pointer transition-colors"
          >
            <Tags className="w-3.5 h-3.5 text-gold" />
            Categories &amp; Tags
          </button>

          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={isExporting || invalidDates || deferredSearch !== searchQuery.trim() || transactions.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] px-3 py-2 text-xs font-medium text-main cursor-pointer transition-colors disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-gold" />
            {isExporting ? "Exporting…" : "Export CSV"}
          </button>

          <button
            onClick={() => setIsCreateOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-gold px-3.5 py-2 text-xs font-semibold cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Record Transaction
          </button>
        </div>
      </div>

      {exportedPath && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--positive-border)] bg-[var(--positive-bg)] px-4 py-2.5 text-xs text-[var(--positive)]">
          <span className="flex items-center gap-2 truncate">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">Export saved to {exportedPath}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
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

      {exportError && (
        <div role="alert" className="rounded-xl border border-[var(--negative-border)] bg-[var(--negative-bg)] px-4 py-2.5 text-xs text-[var(--negative)]">
          {exportError}
        </div>
      )}

      {/* Filter Bar */}
      <div className="grid gap-3 rounded-xl border border-subtle bg-surface p-4 text-sm">
        <div className="relative min-w-0">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-3.5" />
          <input
            type="text"
            aria-label="Search transactions"
            placeholder="Search by title, merchant, or notes"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] pl-9 pr-3 py-2.5 text-sm text-main focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 items-end gap-2 md:grid-cols-3 xl:grid-cols-5">
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            aria-label="Filter by account"
            className="rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] min-w-0 px-2.5 py-2 text-xs text-main focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="">All Accounts</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} ({acc.currency})
              </option>
            ))}
          </select>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-label="Filter by category"
            className="rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] min-w-0 px-2.5 py-2 text-xs text-main focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter by status"
            className="rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] min-w-0 px-2.5 py-2 text-xs text-main focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <label className="grid min-w-0 gap-1 text-xs text-muted">
            From
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-invalid={invalidDates}
              className="w-full min-w-0 rounded-lg border border-subtle bg-surface-raised px-2 py-2 text-main"
            />
          </label>
          <label className="grid min-w-0 gap-1 text-xs text-muted">
            To
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-invalid={invalidDates}
              className="w-full min-w-0 rounded-lg border border-subtle bg-surface-raised px-2 py-2 text-main"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted cursor-pointer select-none px-1.5">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="rounded border-[var(--border)] bg-[var(--surface)] accent-[var(--accent)]"
            />
            Show Archived
          </label>
          {hasFilters && (
            <button type="button" onClick={clearFilters} className="cursor-pointer px-2 py-1 text-xs font-semibold text-gold">
              Clear filters
            </button>
          )}
        </div>
      </div>

      {invalidDates ? (
        <p role="alert" className="rounded-xl border border-subtle bg-surface p-4 text-sm text-negative">
          The end date must be on or after the start date.
        </p>
      ) : (
        <>
          {error && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-surface p-4 text-sm">
              <span className="text-negative">Could not load transactions. {error.message}</span>
              <button type="button" onClick={() => void refetch()} className="cursor-pointer font-semibold text-gold">Retry</button>
            </div>
          )}
          {!error || transactions.length > 0 ? (
            <section className="min-w-0 space-y-2" aria-label="Transaction results">
              {!isLoading && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span role="status">{transactions.length} {transactions.length === 1 ? "transaction" : "transactions"}{hasMore ? " loaded" : ""}</span>
                  <Link to="/app/analytics" className="font-semibold text-gold hover:underline">View analytics</Link>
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
          <button
            type="button"
            onClick={() => fetchNextPage()}
            disabled={isFetchingNextPage}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] px-4 py-2 text-xs font-medium text-main cursor-pointer transition-colors disabled:opacity-50"
          >
            {isFetchingNextPage ? "Loading more transactions..." : "Load More Transactions"}
          </button>
        </div>
      )}

      <CreateTransactionDrawer
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />

      <CategoryTagManagerDialog
        open={isCatTagOpen}
        onOpenChange={setIsCatTagOpen}
      />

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
