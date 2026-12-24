import React, { useId, useMemo } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { UI_EASE_OUT } from "@/components/ui/motion-primitives";
import { useI18n } from "@/lib/i18n/i18n-context";

export type SparklineTone = "accent" | "positive" | "negative" | "warning" | "info";

export interface KpiSparklineProps {
  values: number[];
  tone?: SparklineTone;
  height?: number;
  ariaLabel?: string;
  className?: string;
}

const TONE_COLOR: Record<SparklineTone, string> = {
  accent: "var(--accent)",
  positive: "var(--positive)",
  negative: "var(--negative)",
  warning: "var(--warning)",
  info: "var(--info)",
};

export const KpiSparkline: React.FC<KpiSparklineProps> = ({
  values,
  tone = "accent",
  height = 36,
  ariaLabel,
  className,
}) => {
  const { t } = useI18n();
  const gradId = useId().replace(/:/g, "");
  const reduced = useReducedMotion();
  const stroke = TONE_COLOR[tone];

  const { lineD, areaD, endX, endY, validCount } = useMemo(() => {
    const clean = values.filter((v) => Number.isFinite(v));
    if (clean.length === 0) {
      return { lineD: "", areaD: "", endX: 0, endY: 0, validCount: 0 };
    }

    const W = 180;
    const PAD_X = 4;
    const PAD_Y = 5;
    const plotW = W - PAD_X * 2;
    const plotH = Math.max(12, height - PAD_Y * 2);

    if (clean.length === 1) {
      const y = PAD_Y + plotH * 0.5;
      return {
        lineD: `M ${PAD_X} ${y.toFixed(1)} L ${(W - PAD_X).toFixed(1)} ${y.toFixed(1)}`,
        areaD: `M ${PAD_X} ${y.toFixed(1)} L ${(W - PAD_X).toFixed(1)} ${y.toFixed(1)} L ${(W - PAD_X).toFixed(1)} ${height} L ${PAD_X} ${height} Z`,
        endX: W - PAD_X,
        endY: y,
        validCount: 1,
      };
    }

    const min = Math.min(...clean);
    const max = Math.max(...clean);
    const span = max - min || Math.max(Math.abs(max) * 0.1, 1);

    const pts = clean.map((val, idx) => {
      const x = PAD_X + (idx / (clean.length - 1)) * plotW;
      const y = PAD_Y + plotH - ((val - min) / span) * plotH;
      return { x, y };
    });

    const line = pts
      .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
    const last = pts[pts.length - 1];
    const area = `${line} L ${last.x.toFixed(1)} ${height} L ${pts[0].x.toFixed(1)} ${height} Z`;

    return {
      lineD: line,
      areaD: area,
      endX: last.x,
      endY: last.y,
      validCount: clean.length,
    };
  }, [values, height]);

  if (validCount === 0) return null;

  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 180 ${height}`}
      preserveAspectRatio="none"
      className={cn("overflow-visible select-none", className)}
      role="img"
      aria-label={ariaLabel ?? t("Trend sparkline")}
    >
      <defs>
        <linearGradient id={`spark-${gradId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="65%" stopColor={stroke} stopOpacity="0.08" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>

      <motion.path
        d={areaD}
        fill={`url(#spark-${gradId})`}
        initial={reduced ? false : { opacity: 0 }}
        animate={reduced ? { opacity: 1 } : { opacity: [0.75, 1, 0.75] }}
        transition={
          reduced
            ? { duration: 0 }
            : { duration: 3.4, delay: 0.2, repeat: Infinity, ease: "easeInOut" }
        }
      />

      <path
        d={lineD}
        fill="none"
        stroke={stroke}
        strokeWidth="4.5"
        strokeOpacity="0.14"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />

      <motion.path
        d={lineD}
        fill="none"
        stroke={stroke}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        initial={reduced ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={reduced ? { duration: 0 } : { duration: 0.72, ease: UI_EASE_OUT }}
      />

      <motion.g
        initial={reduced ? false : { opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={reduced ? { duration: 0 } : { duration: 0.25, delay: 0.45, ease: UI_EASE_OUT }}
        style={{ transformOrigin: `${endX}px ${endY}px` }}
      >
        <motion.circle
          cx={endX}
          cy={endY}
          r={4.5}
          fill={stroke}
          fillOpacity={0.28}
          animate={
            reduced
              ? undefined
              : { r: [4.2, 8.2, 4.2], fillOpacity: [0.34, 0.04, 0.34] }
          }
          transition={
            reduced
              ? undefined
              : { duration: 2.6, repeat: Infinity, ease: "easeInOut" }
          }
        />
        <circle cx={endX} cy={endY} r="2.3" fill={stroke} stroke="var(--surface)" strokeWidth="1.25" />
      </motion.g>
    </svg>
  );
};
