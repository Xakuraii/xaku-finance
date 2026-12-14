import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { UI_EASE_OUT } from "@/components/ui/motion-primitives";
import { getCategoryColor } from "./chart-theme";

export interface RankedBarItem {
  key: string;
  label: string;
  value: number;
  displayValue: string;
  percentage?: number;
  subtitle?: string;
  color?: string;
}

export interface RankedHorizontalBarChartProps {
  items: RankedBarItem[];
  onSelectItem?: (item: RankedBarItem) => void;
  highlightedKey?: string | null;
  onHoverItem?: (key: string | null) => void;
  maxItems?: number;
  className?: string;
}

export const RankedHorizontalBarChart: React.FC<RankedHorizontalBarChartProps> = ({
  items,
  onSelectItem,
  highlightedKey,
  onHoverItem,
  maxItems = 8,
  className,
}) => {
  const reduced = useReducedMotion();
  const visible = items.slice(0, maxItems);
  const maxVal = Math.max(...visible.map((i) => Math.abs(i.value)), 1);

  return (
    <div className={cn("space-y-3", className)}>
      {visible.map((item, idx) => {
        const color = item.color || getCategoryColor(idx);
        const pctWidth =
          item.percentage !== undefined
            ? Math.min(100, Math.max(0, item.percentage))
            : Math.min(100, (Math.abs(item.value) / maxVal) * 100);
        const isHighlighted = highlightedKey === item.key;

        const content = (
          <div className="space-y-1.5 w-full text-left">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span
                  title={item.label}
                  className="font-medium text-[var(--text)] truncate"
                >
                  {item.label}
                </span>
                {item.subtitle && (
                  <span className="text-[11px] text-[var(--text-faint)] shrink-0">
                    {item.subtitle}
                  </span>
                )}
              </span>

              <span className="font-tabular font-semibold text-[var(--text)] shrink-0">
                {item.displayValue}
                {typeof item.percentage === "number" && Number.isFinite(item.percentage) && (
                  <span className="ml-1.5 font-normal text-[11px] text-[var(--text-muted)]">
                    ({item.percentage.toFixed(1)}%)
                  </span>
                )}
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-[var(--surface-inset)] border border-[var(--border-subtle)] overflow-hidden">
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundColor: color }}
                initial={reduced ? false : { width: 0 }}
                animate={{ width: `${pctWidth}%` }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { duration: 0.48, delay: idx * 0.035, ease: UI_EASE_OUT }
                }
              />
            </div>
          </div>
        );

        if (onSelectItem) {
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectItem(item)}
              onMouseEnter={() => onHoverItem?.(item.key)}
              onMouseLeave={() => onHoverItem?.(null)}
              className={cn(
                "w-full rounded-[var(--radius-md)] p-1.5 -m-1.5 transition-colors cursor-pointer",
                isHighlighted ? "bg-[var(--surface-raised)]" : "hover:bg-[var(--surface-raised)]/70"
              )}
            >
              {content}
            </button>
          );
        }

        return (
          <div
            key={item.key}
            onMouseEnter={() => onHoverItem?.(item.key)}
            onMouseLeave={() => onHoverItem?.(null)}
            className={cn(
              "rounded-[var(--radius-md)] p-1.5 -m-1.5 transition-colors",
              isHighlighted && "bg-[var(--surface-raised)]"
            )}
          >
            {content}
          </div>
        );
      })}
    </div>
  );
};
