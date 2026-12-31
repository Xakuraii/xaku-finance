import React, { useState } from "react";
import { BarChart3, Table as TableIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

export interface ChartLegendItem {
  key: string;
  label: string;
  color: string;
  dashed?: boolean;
  active?: boolean;
  onToggle?: () => void;
}

export interface ChartCardProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  controls?: React.ReactNode;
  legend?: ChartLegendItem[];
  footnote?: React.ReactNode;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  tableView?: React.ReactNode;
  defaultView?: "chart" | "table";
  className?: string;
  children: React.ReactNode;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  icon,
  controls,
  legend,
  footnote,
  isLoading = false,
  error = null,
  onRetry,
  isEmpty = false,
  emptyTitle,
  emptyDescription,
  emptyAction,
  tableView,
  defaultView = "chart",
  className,
  children,
}) => {
  const { t } = useI18n();
  const [viewMode, setViewMode] = useState<"chart" | "table">(defaultView);

  return (
    <section
      className={cn(
        "rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)]",
        className
      )}
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div className="min-w-0">
          <h3 className="type-section-title flex items-center gap-2">
            {icon && (
              <span className="text-[var(--accent-text)] shrink-0" aria-hidden="true">
                {icon}
              </span>
            )}
            <span className="truncate">{title}</span>
          </h3>
          {subtitle && (
            <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {controls}
          {tableView && (
            <div
              role="group"
              aria-label={t("Visualization mode")}
              className="inline-flex items-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] p-0.5"
            >
              <button
                type="button"
                aria-label={t("View trend chart")}
                aria-pressed={viewMode === "chart"}
                onClick={() => setViewMode("chart")}
                className={cn(
                  "p-1.5 rounded-[calc(var(--radius-md)-2px)] transition-colors cursor-pointer",
                  viewMode === "chart"
                    ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-2xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                )}
              >
                <BarChart3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={t("View accessible data table")}
                aria-pressed={viewMode === "table"}
                onClick={() => setViewMode("table")}
                className={cn(
                  "p-1.5 rounded-[calc(var(--radius-md)-2px)] transition-colors cursor-pointer",
                  viewMode === "table"
                    ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-2xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                )}
              >
                <TableIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Legend */}
      {legend && legend.length > 0 && viewMode === "chart" && !isLoading && !error && !isEmpty && (
        <div className="flex flex-wrap items-center gap-2 pt-3">
          {legend.map((item) => {
            const active = item.active ?? true;
            const badge = (
              <>
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-block shrink-0",
                    item.dashed ? "w-3 h-0.5 border-t-2 border-dashed" : "w-2.5 h-2.5 rounded-[3px]"
                  )}
                  style={
                    item.dashed
                      ? { borderColor: item.color }
                      : { backgroundColor: item.color }
                  }
                />
                <span>{item.label}</span>
              </>
            );

            if (item.onToggle) {
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={item.onToggle}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    active
                      ? "border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)]"
                      : "border-transparent bg-transparent text-[var(--text-faint)] opacity-70 hover:text-[var(--text-muted)]"
                  )}
                >
                  {badge}
                </button>
              );
            }

            return (
              <span
                key={item.key}
                className="inline-flex items-center gap-1.5 px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]"
              >
                {badge}
              </span>
            );
          })}
        </div>
      )}

      {/* Body */}
      <div className="pt-4">
        {isLoading ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-52 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : isEmpty ? (
          <EmptyState
            title={emptyTitle ?? t("No data for this period")}
            description={
              emptyDescription ??
              t("Adjust the selected period or record transactions to populate this chart.")
            }
            action={emptyAction}
            dashed
          />
        ) : viewMode === "table" && tableView ? (
          tableView
        ) : (
          children
        )}
      </div>

      {/* Footnote */}
      {footnote && !isLoading && !error && (
        <div className="mt-4 pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-faint)]">
          {footnote}
        </div>
      )}
    </section>
  );
};
