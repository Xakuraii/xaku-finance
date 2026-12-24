import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { CurrencyDisplayMode } from "@/lib/currency-context";
import { cn } from "@/lib/utils";
import { UI_EASE_OUT } from "@/components/ui/motion-primitives";
import { formatChartValue } from "./chart-theme";
import { useI18n } from "@/lib/i18n/i18n-context";

export interface DivergingBarItem {
  key: string;
  label: string;
  value: number;
  tone?: "positive" | "negative" | "accent" | "neutral";
  formatted?: string;
}

export interface DivergingBarChartProps {
  items: DivergingBarItem[];
  currency?: string;
  currencyMode?: CurrencyDisplayMode;
  usdToKhrRate?: number;
  ariaLabel?: string;
  className?: string;
}

/**
 * Diverging horizontal bar comparison anchored at a shared zero centerline
 * for inflows vs outflows and positive/negative net cash flow.
 */
export const DivergingBarChart: React.FC<DivergingBarChartProps> = ({
  items,
  currency = "USD",
  currencyMode = "USD",
  usdToKhrRate = 4100,
  ariaLabel,
  className,
}) => {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const maxAbs = Math.max(...items.map((item) => Math.abs(item.value)), 1);

  return (
    <div role="region" aria-label={ariaLabel ?? t("Cash flow comparison")} className={cn("space-y-3", className)}>
      {items.map((item) => {
        const isNeg = item.value < 0;
        const pct = Math.min(100, (Math.abs(item.value) / maxAbs) * 100);
        const barColor =
          item.tone === "positive"
            ? "bg-[var(--positive)]"
            : item.tone === "negative"
            ? "bg-[var(--negative)]"
            : item.tone === "accent"
            ? "bg-[var(--accent)]"
            : isNeg
            ? "bg-[var(--negative)]"
            : "bg-[var(--positive)]";

        const textColor =
          item.tone === "positive"
            ? "text-[var(--positive)]"
            : item.tone === "negative"
            ? "text-[var(--negative)]"
            : item.tone === "accent"
            ? "text-[var(--accent-text)]"
            : isNeg
            ? "text-[var(--negative)]"
            : "text-[var(--text)]";

        const displayVal =
          item.formatted ||
          `${item.value > 0 ? "+" : ""}${formatChartValue(
            item.value,
            currency,
            currencyMode,
            usdToKhrRate
          )}`;

        return (
          <div key={item.key} className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-[var(--text)] truncate">{item.label}</span>
              <span className={cn("font-tabular font-semibold shrink-0", textColor)}>
                {displayVal}
              </span>
            </div>

            <div className="relative grid grid-cols-2 items-center h-3 rounded-[var(--radius-sm)] bg-[var(--surface-inset)] border border-[var(--border-subtle)] overflow-hidden">
              {/* Negative half (right-aligned toward center axis) */}
              <div className="h-full flex justify-end border-r border-[var(--chart-zero-line)]">
                {isNeg && (
                  <motion.div
                    className={cn("h-full", barColor)}
                    initial={reduced ? false : { width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={reduced ? { duration: 0 } : { duration: 0.45, ease: UI_EASE_OUT }}
                  />
                )}
              </div>
              {/* Positive half (left-aligned from center axis) */}
              <div className="h-full flex justify-start">
                {!isNeg && item.value !== 0 && (
                  <motion.div
                    className={cn("h-full", barColor)}
                    initial={reduced ? false : { width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={reduced ? { duration: 0 } : { duration: 0.45, ease: UI_EASE_OUT }}
                  />
                )}
              </div>
            </div>
          </div>
        );
      })}
      <div className="flex justify-between text-[10px] font-mono text-[var(--text-faint)] pt-0.5">
        <span>{t("Outflows / Deficit")}</span>
        <span>{t("0 baseline")}</span>
        <span>{t("Inflows / Surplus")}</span>
      </div>
    </div>
  );
};
