import React, { useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CurrencyDisplayMode } from "@/lib/currency-context";
import { cn } from "@/lib/utils";
import { UI_EASE_OUT } from "@/components/ui/motion-primitives";
import { formatChartValue, formatCompactAxis, useChartWidth } from "./chart-theme";
import { useI18n } from "@/lib/i18n/i18n-context";

export interface WaterfallStep {
  key: string;
  label: string;
  value: number;
  kind: "start" | "delta" | "total";
  color?: string;
}

export interface WaterfallChartProps {
  steps: WaterfallStep[];
  currency?: string;
  currencyMode?: CurrencyDisplayMode;
  usdToKhrRate?: number;
  height?: number;
  ariaLabel?: string;
}

/**
 * Waterfall visualization for Safe-to-Spend composition:
 * Spendable Balance -> - Pending Outflows -> - Reserved Bills -> - Planned Savings = Safe-to-Spend.
 */
export const WaterfallChart: React.FC<WaterfallChartProps> = ({
  steps,
  currency = "USD",
  currencyMode = "USD",
  usdToKhrRate = 4100,
  height = 220,
  ariaLabel,
}) => {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const svgWidth = useChartWidth(containerRef, 620);
  const reduced = useReducedMotion();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const computed = useMemo(() => {
    let running = 0;
    const bars = steps.map((step) => {
      if (step.kind === "start") {
        running = step.value;
        return { ...step, from: 0, to: step.value };
      }
      if (step.kind === "total") {
        return { ...step, from: 0, to: step.value };
      }
      const prev = running;
      const next = prev + step.value;
      running = next;
      return { ...step, from: prev, to: next };
    });

    const values = bars.flatMap((b) => [0, b.from, b.to]);
    const minVal = Math.min(0, ...values);
    const maxVal = Math.max(10, ...values);
    const pad = (maxVal - minVal) * 0.12;
    return {
      bars,
      minY: minVal < 0 ? minVal - pad : 0,
      maxY: maxVal + pad,
    };
  }, [steps]);

  const PAD_L = currencyMode === "KHR" || currency === "KHR" ? 76 : 58;
  const PAD_R = 16;
  const PAD_T = 18;
  const PAD_B = 34;
  const plotW = Math.max(120, svgWidth - PAD_L - PAD_R);
  const plotH = Math.max(80, height - PAD_T - PAD_B);
  const ySpan = computed.maxY - computed.minY || 1;
  const toY = (v: number) => PAD_T + plotH - ((v - computed.minY) / ySpan) * plotH;
  const zeroY = toY(0);

  const colW = computed.bars.length > 0 ? plotW / computed.bars.length : plotW;
  const barW = Math.min(48, Math.max(18, colW * 0.48));

  const yTicks = [0, 0.5, 1].map((t) => ({
    y: PAD_T + plotH * t,
    val: computed.minY + ySpan * (1 - t),
  }));

  const active = hoveredIdx !== null ? computed.bars[hoveredIdx] : null;

  return (
    <div
      ref={containerRef}
      onMouseLeave={() => setHoveredIdx(null)}
      className="w-full"
    >
      {/* Fixed-height inspector readout strip (always visible to prevent layout shift) */}
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "mb-2.5 min-h-[34px] flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border px-3 py-1.5 text-xs transition-colors",
          active
            ? "border-[var(--accent-border)] bg-[var(--surface-raised)] text-[var(--text)]"
            : "border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text-muted)]"
        )}
      >
        {active ? (
          <>
            <span className="font-medium">{active.label}</span>
            <span className="font-tabular font-semibold">
              {active.kind === "delta" && active.value > 0 ? "+" : ""}
              {formatChartValue(active.value, currency, currencyMode, usdToKhrRate)}
              {active.kind === "delta" && (
                <span className="ml-2 opacity-75 text-[11px]">
                  ({t("Running: {value}", {
                    value: formatChartValue(active.to, currency, currencyMode, usdToKhrRate),
                  })})
                </span>
              )}
            </span>
          </>
        ) : (
          <span className="truncate">{t("Hover a step to inspect its exact amount")}</span>
        )}
      </div>

      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${svgWidth} ${height}`}
        className="overflow-visible select-none"
        role="img"
        aria-label={ariaLabel ?? t("Waterfall calculation chart")}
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

        {/* Zero line */}
        <line
          x1={PAD_L}
          x2={svgWidth - PAD_R}
          y1={zeroY}
          y2={zeroY}
          stroke="var(--chart-zero-line)"
          strokeWidth="1.25"
        />

        {computed.bars.map((bar, i) => {
          const cx = PAD_L + colW * i + colW / 2;
          const x = cx - barW / 2;
          const y1 = toY(bar.from);
          const y2 = toY(bar.to);
          const rectY = Math.min(y1, y2);
          const rectH = Math.max(2, Math.abs(y2 - y1));
          const isHov = hoveredIdx === i;

          const fill =
            bar.color ||
            (bar.kind === "start"
              ? "var(--positive)"
              : bar.kind === "total"
              ? bar.value < 0
                ? "var(--negative)"
                : "var(--accent)"
              : bar.value < 0
              ? "var(--negative)"
              : "var(--positive)");

          const nextBar = computed.bars[i + 1];
          const nextCx = PAD_L + colW * (i + 1) + colW / 2;

          return (
            <g
              key={bar.key}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
            >
              {/* Connector line to next bar */}
              {nextBar && (
                <line
                  x1={x + barW}
                  x2={nextCx - barW / 2}
                  y1={y2}
                  y2={y2}
                  stroke="var(--border-strong)"
                  strokeDasharray="2 2"
                  strokeWidth="1"
                />
              )}

              <motion.rect
                x={x}
                y={rectY}
                width={barW}
                height={rectH}
                rx="4"
                fill={fill}
                opacity={isHov ? 1 : 0.88}
                initial={reduced ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { duration: 0.4, delay: i * 0.05, ease: UI_EASE_OUT }
                }
                style={{ transformOrigin: `${cx}px ${rectY + rectH}px` }}
              />

              {/* Value label above/below bar */}
              <text
                x={cx}
                y={Math.max(11, rectY - 5)}
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="10"
                fontFamily="var(--font-mono)"
              >
                {formatCompactAxis(bar.value, currency, currencyMode, usdToKhrRate)}
              </text>

              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                fill={isHov ? "var(--text)" : "var(--chart-axis)"}
                fontSize="10"
                fontFamily="var(--font-sans)"
                fontWeight={isHov ? 600 : 500}
              >
                {bar.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
