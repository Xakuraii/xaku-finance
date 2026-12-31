import React, { useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Transaction } from "../types";
import { MoneyDisplay } from "@/components/money";
import { formatDate } from "@/lib/format";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, ChevronRight, Split, Trash2 } from "lucide-react";
import { DataTableContainer, EmptyState, Skeleton, StatusBadge } from "@/components/ui";
import { AccountStorageGroup } from "@/features/accounts/types";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/i18n-context";

interface TransactionsTableProps {
  transactions: Transaction[];
  isLoading: boolean;
  hasFilters?: boolean;
  paymentMethodByAccountId?: Record<string, AccountStorageGroup>;
  onSelectTransaction: (tx: Transaction) => void;
  onDeleteTransaction?: (tx: Transaction) => void;
}

const ROW_HEIGHT_PX = 56;

export const TransactionsTable: React.FC<TransactionsTableProps> = ({
  transactions,
  isLoading,
  hasFilters = false,
  paymentMethodByAccountId,
  onSelectTransaction,
  onDeleteTransaction,
}) => {
  const { t } = useI18n();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [expandedSplitIds, setExpandedSplitIds] = useState<Set<string>>(() => new Set());

  const toggleSplitExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedSplitIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const rowVirtualizer = useVirtualizer({
    count: transactions.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => ROW_HEIGHT_PX,
    overscan: 10,
    initialRect: { width: 1000, height: 600 },
    observeElementRect: (instance, cb) => {
      const el = instance.scrollElement;
      if (!el) return;
      const measure = () => {
        const rect = el.getBoundingClientRect();
        cb(
          rect.height > 0
            ? { width: rect.width, height: rect.height }
            : { width: 1000, height: 600 }
        );
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    },
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const paddingTop = virtualItems.length > 0 ? virtualItems[0].start : 0;
  const paddingBottom =
    virtualItems.length > 0
      ? Math.max(0, rowVirtualizer.getTotalSize() - virtualItems[virtualItems.length - 1].end)
      : 0;

  return (
    <DataTableContainer
      ariaLabel={t("Transaction table")}
      scrollRef={scrollContainerRef}
      maxHeightClass="max-h-[620px]"
    >
      <table className="w-full text-left text-sm min-w-[680px]">
        <thead className="sticky top-0 z-10 border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <tr>
            <th scope="col" className="py-3 px-4">{t("Date")}</th>
            <th scope="col" className="py-3 px-4">{t("Title / Merchant")}</th>
            <th scope="col" className="py-3 px-4">{t("Payment Method")}</th>
            <th scope="col" className="py-3 px-4">{t("Category")}</th>
            <th scope="col" className="py-3 px-4">{t("Status")}</th>
            <th scope="col" className="py-3 px-4 text-right">{t("Amount")}</th>
            <th scope="col" className="py-3 px-4 text-right">{t("Delete")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)] font-normal">
          {isLoading ? (
            <tr>
              <td colSpan={7} className="p-4">
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              </td>
            </tr>
          ) : transactions.length === 0 ? (
            <tr>
              <td colSpan={7} className="p-4">
                <EmptyState
                  title={
                    hasFilters
                      ? t("No matching transactions")
                      : t("No transactions recorded yet")
                  }
                  description={
                    hasFilters
                      ? t("Try changing or clearing your active search filters.")
                      : t("Add income or expenses to begin tracking your cash flow.")
                  }
                />
              </td>
            </tr>
          ) : (
            <>
              {paddingTop > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={7} style={{ height: paddingTop, padding: 0, border: 0 }} />
                </tr>
              )}
              {virtualItems.map((virtualRow) => {
                const tx = transactions[virtualRow.index];
                if (!tx) return null;
                const isPending = tx.status === "pending";
                const isExpense = tx.type === "expense";
                const isIncome = tx.type === "income";

                const isExpanded = tx.is_split && expandedSplitIds.has(tx.id);

                return (
                  <React.Fragment key={tx.id}>
                  <tr
                    data-index={virtualRow.index}
                    tabIndex={0}
                    onClick={() => onSelectTransaction(tx)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectTransaction(tx);
                      }
                    }}
                    className={cn(
                      "hover:bg-[var(--surface-raised)]/80 focus-visible:bg-[var(--surface-raised)] transition-colors cursor-pointer focus-visible:outline-none",
                      isPending && "border-l-2 border-l-[var(--warning)]",
                      tx.is_archived && "opacity-55"
                    )}
                  >
                    <td className="py-3 px-4 text-xs font-mono text-[var(--text-muted)] whitespace-nowrap">
                      {formatDate(tx.occurred_on)}
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-medium text-[var(--text)] flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[var(--radius-sm)]",
                            isIncome
                              ? "bg-[var(--positive-bg)] text-[var(--positive)]"
                              : isExpense
                              ? "bg-[var(--negative-bg)] text-[var(--negative)]"
                              : "bg-[var(--surface-raised)] text-[var(--text-muted)]"
                          )}
                        >
                          {isIncome ? (
                            <ArrowDownLeft className="w-3 h-3" />
                          ) : (
                            <ArrowUpRight className="w-3 h-3" />
                          )}
                        </span>
                        <span className="truncate max-w-[240px]">{tx.title}</span>
                        {tx.is_split && (
                          <button
                            type="button"
                            onClick={(e) => toggleSplitExpand(tx.id, e)}
                            aria-expanded={isExpanded}
                            title={t("Show split items")}
                            className="inline-flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-text)] cursor-pointer hover:border-[var(--accent)]"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-2.5 h-2.5" />
                            ) : (
                              <ChevronRight className="w-2.5 h-2.5" />
                            )}
                            <Split className="w-2.5 h-2.5" />
                            {t("Split")}
                          </button>
                        )}
                      </div>
                      {tx.merchant && (
                        <div className="text-[11px] text-[var(--text-faint)] pl-7 truncate max-w-[260px]">
                          {tx.merchant}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-xs text-[var(--text-muted)] whitespace-nowrap">
                      <div>{tx.account_name}</div>
                      {paymentMethodByAccountId?.[tx.account_id] && (
                        <div className="text-[10px] text-[var(--text-faint)] mt-0.5">
                          {paymentMethodByAccountId[tx.account_id] === "bank_phone"
                            ? t("Phone App")
                            : paymentMethodByAccountId[tx.account_id] === "bank_card"
                            ? t("Physical Card")
                            : paymentMethodByAccountId[tx.account_id] === "cash_manual"
                            ? t("Cash (Manual)")
                            : t("Other")}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-xs text-[var(--text-muted)]">
                      {tx.is_split
                        ? t("{count} splits", { count: tx.splits.length })
                        : tx.category_name || t("Uncategorized")}
                    </td>

                    <td className="py-3 px-4">
                      {tx.status === "pending" ? (
                        <StatusBadge tone="warning" dot>
                          {t("Pending")}
                        </StatusBadge>
                      ) : tx.status === "cancelled" ? (
                        <StatusBadge tone="neutral" dot>
                          {t("Cancelled")}
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone="positive" dot>
                          {t("Completed")}
                        </StatusBadge>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <MoneyDisplay
                        amountMinor={tx.amount_minor}
                        currency={tx.currency}
                        minorUnit={tx.minor_unit}
                        showSign={isIncome || isExpense}
                        colored
                        className="font-semibold text-sm"
                      />
                    </td>

                    <td className="py-3 px-4 text-right">
                      {!tx.is_archived && onDeleteTransaction ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteTransaction(tx);
                          }}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--negative)] hover:bg-[var(--negative-bg)] cursor-pointer transition-colors"
                          title={t("Delete transaction (reverses balance)")}
                          aria-label={t("Delete {title}", { title: tx.title })}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-[var(--text-faint)]">—</span>
                      )}
                    </td>
                  </tr>
                  {isExpanded && tx.splits.length > 0 && (
                    <tr className="bg-[var(--surface-sunken)]/70">
                      <td colSpan={7} className="px-6 py-2.5">
                        <div className="space-y-1.5 border-l-2 border-[var(--accent-border)] pl-3 text-xs">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                            {t("Split Breakdown ({count} items)", { count: tx.splits.length })}
                          </div>
                          {tx.splits.map((sp, spIdx) => (
                            <div
                              key={sp.id || spIdx}
                              className="flex items-center justify-between gap-4 py-0.5"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-medium text-[var(--text)]">
                                  {sp.category_name || t("Uncategorized")}
                                </span>
                                {sp.memo && (
                                  <span className="text-[var(--text-muted)] truncate">
                                    · {sp.memo}
                                  </span>
                                )}
                              </div>
                              <MoneyDisplay
                                amountMinor={sp.amount_minor ?? 0}
                                currency={tx.currency}
                                minorUnit={tx.minor_unit}
                                className="font-mono text-xs font-semibold shrink-0"
                              />
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                );
              })}
              {paddingBottom > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={7} style={{ height: paddingBottom, padding: 0, border: 0 }} />
                </tr>
              )}
            </>
          )}
        </tbody>
      </table>
    </DataTableContainer>
  );
};
