import React, { useId, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CurrencyDisplayMode } from "@/lib/currency-context";
import { UI_EASE_OUT } from "@/components/ui/motion-primitives";
import { formatChartValue, formatCompactAxis, useChartWidth } from "./chart-theme";
import { useI18n } from "@/lib/i18n/i18n-context";

export interface LineSeriesConfig {
  key: string;
  label: string;
  color: string;
  dashed?: boolean;
  areaFill?: boolean;
  values: Array<number | null>;
}

export interface FinancialLineAreaChartProps {
  labels: string[];
  series: LineSeriesConfig[];
  currency?: string;
  currencyMode?: CurrencyDisplayMode;
  usdToKhrRate?: number;
  height?: number;
  ariaLabel: string;
  showBackdropBars?: boolean;
  onPointInspect?: (index: number | null) => void;
  formatLabel?: (raw: string) => string;
}

/**
 * Exact linear-segment multi-series line/area chart:
 * - Never interpolates across null gaps (splits paths into contiguous segments).
 * - Never smooths curves artificially so no intermediate values are implied.
 * - Draws an explicit zero reference line when range crosses zero.
 * - Supports hover crosshair + Left/Right arrow keyboard navigation.
 */
export const FinancialLineAreaChart: React.FC<FinancialLineAreaChartProps> = ({
  labels,
  series,
  currency = "USD",
  currencyMode = "USD",
  usdToKhrRate = 4100,
  height = 248,
  ariaLabel,
  showBackdropBars = false,
  onPointInspect,
  formatLabel = (raw) => (raw.length >= 10 ? raw.slice(5) : raw),
}) => {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const svgWidth = useChartWidth(containerRef, 680);
  const gradId = useId().replace(/:/g, "");
  const reduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const setInspect = (idx: number | null) => {
    setActiveIndex(idx);
    onPointInspect?.(idx);
  };

  const bounds = useMemo(() => {
    const allNums: number[] = [];
    for (const s of series) {
      for (const v of s.values) {
        if (v !== null && Number.isFinite(v)) allNums.push(v);
      }
    }
    if (allNums.length === 0) {
      return { minY: 0, maxY: 100 };
    }
    const rawMin = Math.min(...allNums);
    const rawMax = Math.max(...allNums);
    const span = rawMax - rawMin || Math.max(Math.abs(rawMax) * 0.2, 10);
    const pad = span * 0.12;
    return {
      minY: rawMin === 0 ? 0 : rawMin - pad,
      maxY: rawMax === 0 && rawMin === 0 ? 10 : rawMax + pad,
    };
  }, [series]);

  const PAD_L = currencyMode === "KHR" || currency === "KHR" ? 78 : 62;
  const PAD_R = 18;
  const PAD_T = 16;
  const PAD_B = 30;
  const plotW = Math.max(120, svgWidth - PAD_L - PAD_R);
  const plotH = Math.max(80, height - PAD_T - PAD_B);
  const ySpan = bounds.maxY - bounds.minY || 1;
  const baselineY = PAD_T + plotH;

  const toY = (v: number) => PAD_T + plotH - ((v - bounds.minY) / ySpan) * plotH;
  const toX = (i: number) =>
    labels.length <= 1 ? PAD_L + plotW / 2 : PAD_L + (i / (labels.length - 1)) * plotW;

  const yTicks = [0, 0.333, 0.666, 1].map((t) => ({
    y: PAD_T + plotH * t,
    value: bounds.minY + ySpan * (1 - t),
  }));

  const showZeroLine = bounds.minY < 0 && bounds.maxY > 0;
  const zeroY = toY(0);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (labels.length === 0) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = activeIndex === null ? 0 : Math.min(labels.length - 1, activeIndex + 1);
      setInspect(next);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = activeIndex === null ? labels.length - 1 : Math.max(0, activeIndex - 1);
      setInspect(prev);
    } else if (e.key === "Escape") {
      setInspect(null);
    }
  };

  const inspectedLabel = activeIndex !== null ? labels[activeIndex] : null;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="application"
      aria-label={t("{label}. Use left and right arrow keys to inspect data points.", {
        label: ariaLabel,
      })}
      onKeyDown={handleKeyDown}
      onMouseLeave={() => setInspect(null)}
      className="relative w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] rounded-[var(--radius-md)]"
    >
      {/* Fixed-height inspector readout strip (always visible to prevent layout shift) */}
      <div
        role="status"
        aria-live="polite"
        className={`mb-3 min-h-[36px] flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-[var(--radius-md)] border px-3 py-1.5 text-xs transition-colors ${
          activeIndex !== null && inspectedLabel !== undefined
            ? "border-[var(--accent-border)] bg-[var(--surface-raised)] text-[var(--text)] shadow-[var(--shadow-sm)]"
            : "border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text-muted)]"
        }`}
      >
        {activeIndex !== null && inspectedLabel !== undefined ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-mono font-semibold">{inspectedLabel}</span>
            {series.map((s) => {
              const val = s.values[activeIndex];
              const prevVal = activeIndex > 0 ? s.values[activeIndex - 1] : null;
              const deltaPct =
                val !== null &&
                val !== undefined &&
                prevVal !== null &&
                prevVal !== undefined &&
                prevVal !== 0
                  ? ((val - prevVal) / Math.abs(prevVal)) * 100
                  : null;
              return (
                <span key={s.key} className="inline-flex items-center gap-1.5 font-tabular">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="opacity-80">{s.label}:</span>
                  <span className="font-semibold">
                    {val === null || val === undefined
                      ? t("No data")
                      : formatChartValue(val, currency, currencyMode, usdToKhrRate)}
                  </span>
                  {deltaPct !== null && Number.isFinite(deltaPct) && (
                    <span
                      className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                        deltaPct >= 0
                          ? "bg-[var(--positive-bg)] text-[var(--positive)]"
                          : "bg-[var(--negative-bg)] text-[var(--negative)]"
                      }`}
                    >
                      {deltaPct >= 0 ? "+" : ""}
                      {deltaPct.toFixed(1)}%
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        ) : (
          <>
            <span className="truncate">{t("Hover or use arrow keys to inspect a period")}</span>
            <span className="font-mono text-[11px] opacity-75 shrink-0">
              {labels.length > 0 ? `${labels[0]} → ${labels[labels.length - 1]}` : "—"}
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
        aria-label={ariaLabel}
      >
        <defs>
          {series.map((s) =>
            s.areaFill ? (
              <linearGradient key={s.key} id={`${gradId}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
                <stop offset="55%" stopColor={s.color} stopOpacity="0.09" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
              </linearGradient>
            ) : null
          )}
        </defs>

        {/* Grid lines & Y-axis ticks */}
        {yTicks.map((tick, idx) => (
          <g key={idx}>
            <line
              x1={PAD_L}
              x2={svgWidth - PAD_R}
              y1={tick.y}
              y2={tick.y}
              stroke="var(--chart-grid)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <text
              x={PAD_L - 8}
              y={tick.y + 3.5}
              textAnchor="end"
              fill="var(--chart-axis)"
              fontSize="10.5"
              fontFamily="var(--font-mono)"
            >
              {formatCompactAxis(tick.value, currency, currencyMode, usdToKhrRate)}
            </text>
          </g>
        ))}

        {/* Explicit zero reference line */}
        {showZeroLine && (
          <line
            x1={PAD_L}
            x2={svgWidth - PAD_R}
            y1={zeroY}
            y2={zeroY}
            stroke="var(--chart-zero-line)"
            strokeWidth="1.25"
          />
        )}

        {/* Optional subtle backdrop column bars behind primary trend (Ref 1 BudgetPlanner style) */}
        {showBackdropBars &&
          series[0] &&
          series[0].values.map((v, idx) => {
            if (v === null || !Number.isFinite(v)) return null;
            const xCenter = toX(idx);
            const barWidth = Math.min(20, Math.max(5, (plotW / Math.max(labels.length, 1)) * 0.45));
            const topY = Math.min(toY(v), baselineY);
            const barHeight = Math.max(2, baselineY - topY);
            const isActive = activeIndex === idx;
            return (
              <motion.rect
                key={`bgbar-${idx}`}
                x={xCenter - barWidth / 2}
                y={topY}
                width={barWidth}
                height={barHeight}
                rx="3"
                fill={series[0].color}
                fillOpacity={isActive ? 0.2 : 0.08}
                initial={reduced ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { duration: 0.45, delay: Math.min(0.4, idx * 0.025), ease: UI_EASE_OUT }
                }
                style={{ transformOrigin: `${xCenter}px ${baselineY}px` }}
              />
            );
          })}

        {/* Contiguous line & area segments (preserving null gaps) */}
        {series.map((s) => {
          const segments: Array<Array<{ x: number; y: number; idx: number }>> = [];
          let current: Array<{ x: number; y: number; idx: number }> = [];

          s.values.forEach((v, idx) => {
            if (v !== null && Number.isFinite(v)) {
              current.push({ x: toX(idx), y: toY(v), idx });
            } else if (current.length > 0) {
              segments.push(current);
              current = [];
            }
          });
          if (current.length > 0) segments.push(current);

          const areaBottomY = showZeroLine ? zeroY : baselineY;

          return (
            <g key={s.key}>
              {segments.map((seg, segIdx) => {
                if (seg.length === 1) return null;
                const lineD = seg
                  .map((p, k) => `${k === 0 ? "M" : "L"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
                  .join(" ");
                const areaD = `${lineD} L ${seg[seg.length - 1].x.toFixed(2)} ${areaBottomY.toFixed(2)} L ${seg[0].x.toFixed(2)} ${areaBottomY.toFixed(2)} Z`;

                return (
                  <g key={segIdx}>
                    {s.areaFill && (
                      <motion.path
                        d={areaD}
                        fill={`url(#${gradId}-${s.key})`}
                        initial={reduced ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={reduced ? { duration: 0 } : { duration: 0.55, delay: 0.1 }}
                      />
                    )}
                    {!s.dashed && (
                      <motion.path
                        d={lineD}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={5.5}
                        strokeOpacity={0.14}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        animate={reduced ? undefined : { strokeOpacity: [0.08, 0.22, 0.08] }}
                        transition={
                          reduced
                            ? undefined
                            : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }
                        }
                      />
                    )}
                    <motion.path
                      d={lineD}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={s.dashed ? 1.75 : 2.35}
                      strokeDasharray={s.dashed ? "5 4" : undefined}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={reduced || s.dashed ? false : { pathLength: 0 }}
                      animate={s.dashed ? undefined : { pathLength: 1 }}
                      transition={
                        reduced ? { duration: 0 } : { duration: 0.78, ease: UI_EASE_OUT }
                      }
                    />
                  </g>
                );
              })}

              {/* Point markers */}
              {(() => {
                let lastValidIdx = -1;
                for (let k = s.values.length - 1; k >= 0; k--) {
                  if (s.values[k] !== null && Number.isFinite(s.values[k])) {
                    lastValidIdx = k;
                    break;
                  }
                }
                return s.values.map((v, idx) => {
                  if (v === null || !Number.isFinite(v)) return null;
                  const x = toX(idx);
                  const y = toY(v);
                  const isActive = activeIndex === idx;
                  const isTerminalLive = !s.dashed && idx === lastValidIdx;
                  const showMarker = isActive || isTerminalLive || labels.length <= 18;
                  if (!showMarker) return null;
                  return (
                    <g key={idx}>
                      {isTerminalLive && !reduced && (
                        <motion.circle
                          cx={x}
                          cy={y}
                          r={6}
                          fill={s.color}
                          fillOpacity={0.28}
                          animate={{ r: [5, 11, 5], fillOpacity: [0.32, 0.03, 0.32] }}
                          transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
                        />
                      )}
                      {isActive && (
                        <circle
                          cx={x}
                          cy={y}
                          r={8}
                          fill={s.color}
                          fillOpacity={0.22}
                        />
                      )}
                      <circle
                        cx={x}
                        cy={y}
                        r={isActive ? 4.5 : s.dashed ? 2.5 : 3}
                        fill={isActive ? s.color : "var(--surface)"}
                        stroke={s.color}
                        strokeWidth={isActive ? 2 : 1.75}
                      />
                    </g>
                  );
                });
              })()}
            </g>
          );
        })}

        {/* Active Crosshair */}
        {activeIndex !== null && labels[activeIndex] !== undefined && (
          <line
            x1={toX(activeIndex)}
            x2={toX(activeIndex)}
            y1={PAD_T}
            y2={baselineY}
            stroke="var(--chart-crosshair)"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
        )}

        {/* X Axis labels & hover hit targets */}
        {labels.map((label, idx) => {
          const x = toX(idx);
          const colW = labels.length <= 1 ? plotW : plotW / labels.length;
          const maxLabels = Math.max(2, Math.floor(plotW / 72));
          const step = Math.max(1, Math.ceil(labels.length / maxLabels));
          const showLabel =
            labels.length <= maxLabels || idx === 0 || idx === labels.length - 1 || idx % step === 0;
          const isActive = activeIndex === idx;

          return (
            <g key={`${label}-${idx}`}>
              {showLabel && (
                <text
                  x={x}
                  y={height - 8}
                  textAnchor="middle"
                  fill={isActive ? "var(--text)" : "var(--chart-axis)"}
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                  fontWeight={isActive ? 600 : 400}
                >
                  {formatLabel(label)}
                </text>
              )}
              <rect
                x={Math.max(PAD_L, x - colW / 2)}
                y={PAD_T}
                width={colW}
                height={plotH + 12}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setInspect(idx)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
