import React, { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Transaction } from "../types";
import { MoneyDisplay } from "@/components/money";
import { formatDate } from "@/lib/format";
import { History, Split } from "lucide-react";

interface TransactionsTableProps {
  transactions: Transaction[];
  isLoading: boolean;
  hasFilters?: boolean;
  onSelectTransaction: (tx: Transaction) => void;
}

const ROW_HEIGHT_PX = 56;

export const TransactionsTable: React.FC<TransactionsTableProps> = ({
  transactions,
  isLoading,
  hasFilters = false,
  onSelectTransaction,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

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
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-xs">
      <div ref={scrollContainerRef} className="overflow-auto max-h-[620px]" tabIndex={0} role="region" aria-label="Transaction table">
        <table className="w-full text-left text-sm min-w-[650px]">
          <thead className="sticky top-0 z-10 border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs font-medium text-[var(--text-muted)]">
            <tr>
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4">Title / Merchant</th>
              <th className="py-3 px-4">Account</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Amount</th>
              <th className="py-3 px-4 text-right">Audit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)] font-normal">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-xs text-muted">
                  Loading transactions...
                </td>
              </tr>
            ) : transactions.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-muted">
                  <p className="text-sm font-medium text-main">{hasFilters ? "No matching transactions" : "No transactions recorded yet"}</p>
                  <p className="text-xs text-faint mt-1">
                    {hasFilters ? "Try changing or clearing your filters." : "Add income or expenses to begin tracking your cash flow."}
                  </p>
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

                  return (
                    <tr
                      key={tx.id}
                      data-index={virtualRow.index}
                      onClick={() => onSelectTransaction(tx)}
                      className={`hover:bg-[var(--surface-raised)] transition-colors cursor-pointer ${
                        isPending ? "border-dashed" : ""
                      } ${tx.is_archived ? "opacity-50" : ""}`}
                    >
                      <td className="py-3 px-4 text-xs font-tabular text-muted whitespace-nowrap">
                        {formatDate(tx.occurred_on)}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-main flex items-center gap-1.5">
                          {tx.title}
                          {tx.is_split && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[10px] rounded bg-gold/10 text-gold border border-gold/30 px-1 py-0.2"
                              title="Split transaction"
                            >
                              <Split className="w-2.5 h-2.5" />
                              Split
                            </span>
                          )}
                        </div>
                        {tx.merchant && (
                          <div className="text-[11px] text-faint">{tx.merchant}</div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-xs text-muted whitespace-nowrap">
                        {tx.account_name}
                      </td>

                      <td className="py-3 px-4 text-xs text-muted">
                        {tx.is_split
                          ? `${tx.splits.length} splits`
                          : tx.category_name || "Uncategorized"}
                      </td>

                      <td className="py-3 px-4">
                        {tx.status === "pending" ? (
                          <span className="inline-flex text-[10px] rounded bg-[var(--warning-bg)] border border-[var(--warning-border)] px-2 py-0.5 text-[var(--warning)] font-medium">
                            Pending
                          </span>
                        ) : tx.status === "cancelled" ? (
                          <span className="inline-flex text-[10px] rounded bg-[var(--surface-raised)] border border-[var(--border)] px-2 py-0.5 text-faint">
                            Cancelled
                          </span>
                        ) : (
                          <span className="inline-flex text-[10px] rounded bg-[var(--positive-bg)] border border-[var(--positive-border)] px-2 py-0.5 text-[var(--positive)] font-medium">
                            Completed
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <MoneyDisplay
                          amountMinor={tx.amount_minor}
                          currency={tx.currency}
                          minorUnit={tx.minor_unit}
                          showSign={isIncome || isExpense}
                          colored
                          className="font-medium text-sm"
                        />
                      </td>

                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectTransaction(tx);
                          }}
                          className="inline-flex items-center gap-1 text-xs text-muted hover:text-gold cursor-pointer"
                          title="View audit revision history"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span className="text-[11px]">v{tx.version}</span>
                        </button>
                      </td>
                    </tr>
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
      </div>
    </div>
  );
};
