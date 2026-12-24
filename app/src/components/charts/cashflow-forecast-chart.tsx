import React, { useId, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CurrencyDisplayMode } from "@/lib/currency-context";
import { cn } from "@/lib/utils";
import { UI_EASE_OUT } from "@/components/ui/motion-primitives";
import { formatChartValue, formatCompactAxis, useChartWidth } from "./chart-theme";
import { useI18n } from "@/lib/i18n/i18n-context";

export type CashFlowMetricKey = "income" | "expense" | "net";

export interface CashFlowForecastPeriod {
  label: string;
  income: number;
  expense: number;
  net: number;
}

export interface CashFlowForecastChartProps {
  data: CashFlowForecastPeriod[];
  totalIncome: number;
  totalExpense: number;
  netCashFlow: number;
  currency?: string;
  currencyMode?: CurrencyDisplayMode;
  usdToKhrRate?: number;
  height?: number;
  defaultMetric?: CashFlowMetricKey;
  ariaLabel?: string;
  className?: string;
}

const METRIC_META: Record<
  CashFlowMetricKey,
  { label: string; color: string; pillBg: string; border: string; text: string }
> = {
  income: {
    label: "Total income",
    color: "var(--positive)",
    pillBg: "var(--positive-bg)",
    border: "var(--positive-border)",
    text: "var(--positive)",
  },
  expense: {
    label: "Total expenses",
    color: "var(--negative)",
    pillBg: "var(--negative-bg)",
    border: "var(--negative-border)",
    text: "var(--negative)",
  },
  net: {
    label: "Net cash flow",
    color: "var(--accent)",
    pillBg: "var(--accent-subtle)",
    border: "var(--accent-border)",
    text: "var(--accent-text)",
  },
};

export const CashFlowForecastChart: React.FC<CashFlowForecastChartProps> = ({
  data,
  totalIncome,
  totalExpense,
  netCashFlow,
  currency = "USD",
  currencyMode = "USD",
  usdToKhrRate = 4100,
  height = 240,
  defaultMetric = "income",
  ariaLabel,
  className,
}) => {
  const { t } = useI18n();
  const effectiveAriaLabel = ariaLabel ?? t("Cash flow forecast column chart");
  const containerRef = useRef<HTMLDivElement>(null);
  const svgWidth = useChartWidth(containerRef, 640);
  const gradId = useId().replace(/:/g, "");
  const tabId = useId();
  const reduced = useReducedMotion();
  const [metric, setMetric] = useState<CashFlowMetricKey>(defaultMetric);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const meta = METRIC_META[metric];

  const metricTabs: Array<{ key: CashFlowMetricKey; label: string; amount: number }> = [
    { key: "income", label: "Total income", amount: totalIncome },
    { key: "expense", label: "Total expenses", amount: totalExpense },
    { key: "net", label: "Net cash flow", amount: netCashFlow },
  ];

  const seriesValues = useMemo(
    () =>
      data.map((d) => ({
        label: d.label,
        value: metric === "income" ? d.income : metric === "expense" ? d.expense : d.net,
      })),
    [data, metric]
  );

  const { minY, maxY, maxAbs } = useMemo(() => {
    if (seriesValues.length === 0) return { minY: 0, maxY: 100, maxAbs: 100 };
    const vals = seriesValues.map((v) => v.value);
    const maxVal = Math.max(10, ...vals);
    const minVal = Math.min(0, ...vals);
    const abs = Math.max(1, ...vals.map((v) => Math.abs(v)));
    return {
      minY: minVal < 0 ? minVal * 1.18 : 0,
      maxY: maxVal * 1.24,
      maxAbs: abs,
    };
  }, [seriesValues]);

  const PAD_L = 58;
  const PAD_R = 16;
  const PAD_T = 36;
  const PAD_B = 28;
  const plotW = Math.max(120, svgWidth - PAD_L - PAD_R);
  const plotH = Math.max(80, height - PAD_T - PAD_B);
  const ySpan = maxY - minY || 1;
  const toY = (v: number) => PAD_T + plotH - ((v - minY) / ySpan) * plotH;
  const zeroY = toY(0);

  const colW = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.min(48, Math.max(14, colW * 0.56));
  const showCapBadges = data.length <= 10 && colW >= 44;

  const yTicks = [0, 0.333, 0.666, 1].map((t) => ({
    y: PAD_T + plotH * t,
    val: minY + ySpan * (1 - t),
  }));

  const activeItem = hoveredIdx !== null ? seriesValues[hoveredIdx] : null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (seriesValues.length === 0) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setHoveredIdx((prev) => (prev === null ? 0 : Math.min(seriesValues.length - 1, prev + 1)));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setHoveredIdx((prev) =>
        prev === null ? seriesValues.length - 1 : Math.max(0, prev - 1)
      );
    } else if (e.key === "Escape") {
      setHoveredIdx(null);
    }
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="application"
      aria-label={t("{label}. Switch metric tabs or use arrow keys to inspect bars.", {
        label: effectiveAriaLabel,
      })}
      onKeyDown={handleKeyDown}
      onMouseLeave={() => setHoveredIdx(null)}
      className={cn(
        "space-y-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] rounded-[var(--radius-md)]",
        className
      )}
    >
      {/* Interactive Top Metric Selector Strip (Ref 2 Quantro pattern) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {metricTabs.map((tab) => {
          const isSelected = tab.key === metric;
          const tabMeta = METRIC_META[tab.key];
          return (
            <button
              key={tab.key}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setMetric(tab.key)}
              className={cn(
                "relative overflow-hidden rounded-[var(--radius-md)] border px-3.5 py-2.5 text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]",
                isSelected
                  ? "border-[var(--accent-border)] bg-[var(--surface-raised)] shadow-[var(--shadow-sm)]"
                  : "border-[var(--border)] bg-[var(--surface-sunken)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-raised)]/60"
              )}
            >
              {isSelected && (
                <motion.span
                  layoutId={`cashflow-metric-${tabId}`}
                  aria-hidden="true"
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 460, damping: 34 }
                  }
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px]"
                  style={{ backgroundColor: tabMeta.color }}
                />
              )}
              <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                {t(tab.label)}
              </span>
              <span
                className={cn(
                  "mt-0.5 block font-tabular text-sm sm:text-base font-bold tracking-tight",
                  isSelected ? tabMeta.text : "text-[var(--text)]"
                )}
              >
                {tab.key === "net" && tab.amount > 0 ? "+" : ""}
                {formatChartValue(tab.amount, currency, currencyMode, usdToKhrRate)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Hover status pill */}
      {activeItem && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--chart-tooltip-border)] bg-[var(--chart-tooltip-bg)] px-3 py-1.5 text-xs text-[var(--chart-tooltip-text)] shadow-[var(--shadow-sm)]"
        >
          <span className="font-mono font-semibold">{activeItem.label}</span>
          <span className="font-tabular font-semibold">
            {t(meta.label)}:{" "}
            {activeItem.value > 0 && metric === "net" ? "+" : ""}
            {formatChartValue(activeItem.value, currency, currencyMode, usdToKhrRate)}
          </span>
        </div>
      )}

      {/* Animated Column SVG */}
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${svgWidth} ${height}`}
        className="overflow-visible select-none"
        role="img"
        aria-label={t("{label} ({metric})", {
          label: effectiveAriaLabel,
          metric: t(meta.label),
        })}
      >
        <defs>
          <linearGradient id={`cf-pos-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={meta.color} stopOpacity="0.92" />
            <stop offset="100%" stopColor={meta.color} stopOpacity="0.22" />
          </linearGradient>
          <linearGradient id={`cf-neg-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--negative)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--negative)" stopOpacity="0.9" />
          </linearGradient>
        </defs>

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
              {formatCompactAxis(tick.val, currency)}
            </text>
          </g>
        ))}

        <line
          x1={PAD_L}
          x2={svgWidth - PAD_R}
          y1={zeroY}
          y2={zeroY}
          stroke="var(--chart-zero-line)"
          strokeWidth="1.25"
        />

        {seriesValues.map((item, i) => {
          const cx = PAD_L + colW * i + colW / 2;
          const x = cx - barW / 2;
          const isNeg = item.value < 0;
          const barTop = isNeg ? zeroY : toY(item.value);
          const barBottom = isNeg ? toY(item.value) : zeroY;
          const barH = Math.max(Math.abs(item.value) > 0 ? 3 : 0, Math.abs(barBottom - barTop));
          const isHov = hoveredIdx === i;
          const sharePct = Math.round((Math.abs(item.value) / maxAbs) * 100);
          const pillW = Math.min(colW - 6, 52);
          const pillY = Math.max(2, (isNeg ? barBottom : barTop) - 29);

          return (
            <g
              key={`${metric}-${item.label}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
            >
              <rect
                x={PAD_L + colW * i + 2}
                y={PAD_T - 10}
                width={Math.max(4, colW - 4)}
                height={plotH + 14}
                rx="6"
                fill={isHov ? "var(--surface-raised)" : "transparent"}
                opacity="0.55"
              />

              {barH > 0 && (
                <motion.rect
                  x={x}
                  y={barTop}
                  width={barW}
                  height={barH}
                  rx="6"
                  fill={isNeg ? `url(#cf-neg-${gradId})` : `url(#cf-pos-${gradId})`}
                  initial={reduced ? false : { scaleY: 0, opacity: 0.9 }}
                  animate={
                    isHov
                      ? { scaleY: 1, opacity: 1 }
                      : reduced
                      ? { scaleY: 1, opacity: 0.9 }
                      : { scaleY: 1, opacity: [0.82, 0.98, 0.82] }
                  }
                  transition={
                    reduced
                      ? { duration: 0 }
                      : {
                          scaleY: { duration: 0.42, delay: i * 0.04, ease: UI_EASE_OUT },
                          opacity: isHov
                            ? { duration: 0.15 }
                            : {
                                duration: 2.8,
                                delay: 0.45 + i * 0.18,
                                repeat: Infinity,
                                ease: "easeInOut",
                              },
                        }
                  }
                  style={{ transformOrigin: `${cx}px ${zeroY}px` }}
                />
              )}

              {(showCapBadges || isHov) && item.value !== 0 && !isNeg && (
                <motion.g
                  initial={reduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { duration: 0.28, delay: 0.14 + i * 0.04, ease: UI_EASE_OUT }
                  }
                >
                  <rect
                    x={cx - pillW / 2}
                    y={pillY}
                    width={pillW}
                    height="24"
                    rx="5"
                    fill="var(--surface)"
                    stroke={isHov ? meta.color : "var(--border)"}
                    strokeWidth="1"
                  />
                  <text
                    x={cx}
                    y={pillY + 10.5}
                    textAnchor="middle"
                    fill="var(--text)"
                    fontSize="9"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {sharePct}%
                  </text>
                  <text
                    x={cx}
                    y={pillY + 20}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize="8.5"
                    fontFamily="var(--font-mono)"
                  >
                    {formatCompactAxis(item.value, currency)}
                  </text>
                </motion.g>
              )}

              <text
                x={cx}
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
      </svg>
    </div>
  );
};
