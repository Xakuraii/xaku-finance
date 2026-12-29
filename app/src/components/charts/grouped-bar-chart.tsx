import React, { useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CurrencyDisplayMode } from "@/lib/currency-context";
import { cn } from "@/lib/utils";
import { UI_EASE_OUT } from "@/components/ui/motion-primitives";
import { formatChartValue, formatCompactAxis, useChartWidth } from "./chart-theme";
import { useI18n } from "@/lib/i18n/i18n-context";

export interface GroupedBarPeriod {
  label: string;
  income: number;
  expense: number;
  net: number;
}

export interface GroupedBarChartProps {
  data: GroupedBarPeriod[];
  currency?: string;
  currencyMode?: CurrencyDisplayMode;
  usdToKhrRate?: number;
  height?: number;
  ariaLabel?: string;
}

/**
 * Zero-baseline grouped bar chart for Income vs Expense with signed Net marker.
 * Handles negative net values accurately below the zero baseline.
 */
export const GroupedBarChart: React.FC<GroupedBarChartProps> = ({
  data,
  currency = "USD",
  currencyMode = "USD",
  usdToKhrRate = 4100,
  height = 232,
  ariaLabel,
}) => {
  const { t } = useI18n();
  const effectiveAriaLabel = ariaLabel ?? t("Income vs Expense grouped bar chart");
  const containerRef = useRef<HTMLDivElement>(null);
  const svgWidth = useChartWidth(containerRef, 680);
  const reduced = useReducedMotion();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const { minY, maxY } = useMemo(() => {
    if (data.length === 0) return { minY: 0, maxY: 100 };
    const positives = data.flatMap((d) => [Math.max(0, d.income), Math.max(0, d.expense), d.net]);
    const negatives = data.map((d) => Math.min(0, d.net));
    const maxVal = Math.max(...positives, 10);
    const minVal = Math.min(0, ...negatives);
    return {
      minY: minVal < 0 ? minVal * 1.15 : 0,
      maxY: maxVal * 1.12,
    };
  }, [data]);

  const PAD_L = 62;
  const PAD_R = 16;
  const PAD_T = 16;
  const PAD_B = 30;
  const plotW = Math.max(120, svgWidth - PAD_L - PAD_R);
  const plotH = Math.max(80, height - PAD_T - PAD_B);
  const ySpan = maxY - minY || 1;
  const toY = (v: number) => PAD_T + plotH - ((v - minY) / ySpan) * plotH;
  const zeroY = toY(0);

  const groupW = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.min(28, Math.max(8, groupW * 0.28));

  const yTicks = [0, 0.333, 0.666, 1].map((t) => ({
    y: PAD_T + plotH * t,
    val: minY + ySpan * (1 - t),
  }));

  const netLinePts = data
    .map((d, i) => {
      const cx = PAD_L + groupW * i + groupW / 2;
      const cy = toY(d.net);
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(" ");

  const active = hoveredIdx !== null ? data[hoveredIdx] : null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (data.length === 0) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setHoveredIdx((prev) => (prev === null ? 0 : Math.min(data.length - 1, prev + 1)));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setHoveredIdx((prev) => (prev === null ? data.length - 1 : Math.max(0, prev - 1)));
    } else if (e.key === "Escape") {
      setHoveredIdx(null);
    }
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="application"
      aria-label={t("{label}. Use left and right arrow keys to inspect periods.", {
        label: effectiveAriaLabel,
      })}
      onKeyDown={handleKeyDown}
      onMouseLeave={() => setHoveredIdx(null)}
      className="w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] rounded-[var(--radius-md)]"
    >
      {/* Fixed-height inspector readout strip (always visible to prevent layout shift) */}
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "mb-3 min-h-[36px] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[var(--radius-md)] border px-3 py-1.5 text-xs transition-colors",
          active
            ? "border-[var(--chart-tooltip-border)] bg-[var(--chart-tooltip-bg)] text-[var(--chart-tooltip-text)]"
            : "border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text-muted)]"
        )}
      >
        {active ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-mono font-semibold">{active.label}</span>
            <span className="text-[#34d399] font-tabular">
              {t("Income")}: {formatChartValue(active.income, currency, currencyMode, usdToKhrRate)}
            </span>
            <span className="text-[#fb7185] font-tabular">
              {t("Expense")}: {formatChartValue(active.expense, currency, currencyMode, usdToKhrRate)}
            </span>
            <span className="text-[#f0b90b] font-tabular font-semibold">
              {t("Net")}: {active.net >= 0 ? "+" : ""}
              {formatChartValue(active.net, currency, currencyMode, usdToKhrRate)}
            </span>
          </div>
        ) : (
          <>
            <span className="truncate">{t("Hover or use arrow keys to inspect a period")}</span>
            <span className="font-mono text-[11px] opacity-75 shrink-0">
              {data.length > 0 ? `${data[0].label} → ${data[data.length - 1].label}` : "—"}
            </span>
          </>
        )}
      </div>

      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${svgWidth} ${height}`}
        className="overflow-visible select-none"
        role="img"
        aria-label={effectiveAriaLabel}
      >
        {yTicks.map((tick, idx) => (
          <g key={idx}>
            <line
              x1={PAD_L}
              x2={svgWidth - PAD_R}
              y1={tick.y}
              y2={tick.y}
              stroke="var(--chart-grid)"
              strokeDasharray="3 3"
            />
            <text
              x={PAD_L - 8}
              y={tick.y + 3.5}
              textAnchor="end"
              fill="var(--chart-axis)"
              fontSize="10.5"
              fontFamily="var(--font-mono)"
            >
              {formatCompactAxis(tick.val, currency, currencyMode, usdToKhrRate)}
            </text>
          </g>
        ))}

        {/* Zero baseline */}
        <line
          x1={PAD_L}
          x2={svgWidth - PAD_R}
          y1={zeroY}
          y2={zeroY}
          stroke="var(--chart-zero-line)"
          strokeWidth="1.25"
        />

        {data.map((item, i) => {
          const center = PAD_L + groupW * i + groupW / 2;
          const incTop = toY(Math.max(0, item.income));
          const expTop = toY(Math.max(0, item.expense));
          const incH = Math.max(item.income > 0 ? 2 : 0, zeroY - incTop);
          const expH = Math.max(item.expense > 0 ? 2 : 0, zeroY - expTop);
          const isHov = hoveredIdx === i;

          return (
            <g
              key={item.label}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
            >
              <rect
                x={PAD_L + groupW * i}
                y={PAD_T}
                width={groupW}
                height={plotH}
                fill={isHov ? "var(--surface-raised)" : "transparent"}
                opacity="0.55"
                rx="4"
              />
              {incH > 0 && (
                <motion.rect
                  x={center - barW - 2}
                  y={incTop}
                  width={barW}
                  height={incH}
                  rx="3"
                  fill="var(--positive)"
                  opacity={isHov ? 1 : 0.88}
                  initial={reduced ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { duration: 0.42, delay: i * 0.035, ease: UI_EASE_OUT }
                  }
                  style={{ transformOrigin: `${center - barW / 2 - 2}px ${zeroY}px` }}
                />
              )}
              {expH > 0 && (
                <motion.rect
                  x={center + 2}
                  y={expTop}
                  width={barW}
                  height={expH}
                  rx="3"
                  fill="var(--negative)"
                  opacity={isHov ? 1 : 0.88}
                  initial={reduced ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { duration: 0.42, delay: i * 0.035 + 0.04, ease: UI_EASE_OUT }
                  }
                  style={{ transformOrigin: `${center + barW / 2 + 2}px ${zeroY}px` }}
                />
              )}
              <text
                x={center}
                y={height - 8}
                textAnchor="middle"
                fill={isHov ? "var(--text)" : "var(--chart-axis)"}
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fontWeight={isHov ? 600 : 400}
              >
                {item.label}
              </text>
            </g>
          );
        })}

        {data.length > 1 && (
          <polyline
            points={netLinePts}
            fill="none"
            stroke="var(--chart-1)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {data.map((item, i) => {
          const center = PAD_L + groupW * i + groupW / 2;
          const cy = toY(item.net);
          return (
            <circle
              key={`net-${item.label}`}
              cx={center}
              cy={cy}
              r={hoveredIdx === i ? 4.5 : 3}
              fill="var(--surface)"
              stroke="var(--chart-1)"
              strokeWidth="2"
            />
          );
        })}
      </svg>
    </div>
  );
};
