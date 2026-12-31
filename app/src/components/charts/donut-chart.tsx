import React, { useId, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { UI_EASE_OUT } from "@/components/ui/motion-primitives";
import { getCategoryColor } from "./chart-theme";
import { useI18n } from "@/lib/i18n/i18n-context";

export interface DonutSliceInput {
  key: string;
  label: string;
  value: number;
  percentage: number;
  displayValue: string;
  color?: string;
}

export interface FinancialDonutChartProps {
  items: DonutSliceInput[];
  centerTitle?: string;
  centerValue: string;
  centerSubtext?: string;
  maxSlices?: number;
  highlightedKey?: string | null;
  onHighlightKey?: (key: string | null) => void;
  ariaLabel?: string;
  size?: number;
  className?: string;
}

/**
 * Donut visualization that collapses items beyond maxSlices (default 6)
 * into an "Other" slice so compositions remain legible and accessible.
 */
export const FinancialDonutChart: React.FC<FinancialDonutChartProps> = ({
  items,
  centerTitle,
  centerValue,
  centerSubtext,
  maxSlices = 6,
  highlightedKey,
  onHighlightKey,
  ariaLabel,
  size = 168,
  className,
}) => {
  const { t } = useI18n();
  const [internalHover, setInternalHover] = useState<string | null>(null);
  const filterId = useId().replace(/:/g, "");
  const reduced = useReducedMotion();
  const activeKey = highlightedKey !== undefined ? highlightedKey : internalHover;

  const setActive = (key: string | null) => {
    setInternalHover(key);
    onHighlightKey?.(key);
  };

  const slices = useMemo(() => {
    const positive = items.filter((i) => i.percentage > 0);
    const head = positive.slice(0, maxSlices);
    const tail = positive.slice(maxSlices);

    const normalized = [...head];
    if (tail.length > 0) {
      const otherPct = tail.reduce((acc, s) => acc + s.percentage, 0);
      const otherVal = tail.reduce((acc, s) => acc + s.value, 0);
      normalized.push({
        key: "__other__",
        label: t("Other ({count})", { count: tail.length }),
        value: otherVal,
        percentage: otherPct,
        displayValue: `${otherPct.toFixed(1)}%`,
        color: "var(--chart-8)",
      });
    }

    const R = 64;
    const C = 2 * Math.PI * R;
    let cumulative = 0;

    return normalized.map((item, idx) => {
      const safePct = Number.isFinite(item.percentage) ? item.percentage : 0;
      const pct = Math.max(0, Math.min(100, safePct));
      const dashLen = (pct / 100) * C;
      const offset = -((cumulative / 100) * C);
      cumulative += pct;
      return {
        ...item,
        percentage: safePct,
        color: item.color || getCategoryColor(idx),
        dashArray: `${dashLen} ${Math.max(0, C - dashLen)}`,
        dashOffset: offset,
      };
    });
  }, [items, maxSlices, t]);

  const activeSlice = slices.find((s) => s.key === activeKey);

  return (
    <div className={cn("relative inline-flex items-center justify-center shrink-0", className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 180 180"
        className="-rotate-90 select-none"
        role="img"
        aria-label={ariaLabel ?? t("Composition donut chart")}
      >
        <defs>
          <filter id={`donut-glow-${filterId}`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>
        <circle
          cx="90"
          cy="90"
          r="64"
          fill="none"
          stroke="var(--surface-inset)"
          strokeWidth="22"
        />
        {slices.map((slice, idx) => {
          const isActive = activeKey === slice.key;
          const isDimmed = activeKey !== null && !isActive;
          return (
            <motion.circle
              key={slice.key}
              cx="90"
              cy="90"
              r="64"
              fill="none"
              stroke={slice.color}
              strokeWidth={isActive ? 26 : 22}
              strokeDasharray={slice.dashArray}
              filter={isActive ? `url(#donut-glow-${filterId})` : undefined}
              tabIndex={0}
              aria-label={`${slice.label}: ${slice.percentage.toFixed(1)}% (${slice.displayValue})`}
              className="transition-[stroke-width,opacity] duration-150 cursor-pointer focus:outline-none"
              initial={reduced ? false : { opacity: 0, strokeDashoffset: slice.dashOffset + 48 }}
              animate={{
                opacity: isDimmed ? 0.35 : 1,
                strokeDashoffset: slice.dashOffset,
              }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { duration: 0.6, delay: idx * 0.045, ease: UI_EASE_OUT }
              }
              onMouseEnter={() => setActive(slice.key)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(slice.key)}
              onBlur={() => setActive(null)}
            />
          );
        })}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
        <span className="text-[10px] font-medium text-[var(--text-faint)] truncate max-w-full">
          {activeSlice ? activeSlice.label : (centerTitle ?? t("Total"))}
        </span>
        <span className="font-tabular text-sm sm:text-base font-bold text-[var(--text)] mt-0.5 truncate max-w-full">
          {activeSlice ? `${activeSlice.percentage.toFixed(1)}%` : centerValue}
        </span>
        {(activeSlice?.displayValue || centerSubtext) && (
          <span className="text-[10px] font-mono text-[var(--text-muted)] truncate max-w-full">
            {activeSlice ? activeSlice.displayValue : centerSubtext}
          </span>
        )}
      </div>
    </div>
  );
};
