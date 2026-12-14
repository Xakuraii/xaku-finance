import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { UI_EASE_OUT } from "@/components/ui/motion-primitives";

export interface StackedSegment {
  key: string;
  label: string;
  value: number;
  displayValue: string;
  color: string;
}

export interface StackedComparisonBarProps {
  segments: StackedSegment[];
  ariaLabel: string;
  height?: "sm" | "md";
  showLegend?: boolean;
  className?: string;
}

export const StackedComparisonBar: React.FC<StackedComparisonBarProps> = ({
  segments,
  ariaLabel,
  height = "md",
  showLegend = true,
  className,
}) => {
  const reduced = useReducedMotion();
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);

  return (
    <div className={cn("space-y-2", className)}>
      <div
        role="img"
        aria-label={ariaLabel}
        className={cn(
          "flex w-full overflow-hidden rounded-full bg-[var(--surface-inset)] border border-[var(--border-subtle)]",
          height === "sm" ? "h-2" : "h-3"
        )}
      >
        {total > 0 &&
          segments.map((seg) => {
            const pct = (Math.max(0, seg.value) / total) * 100;
            if (pct <= 0) return null;
            return (
              <motion.div
                key={seg.key}
                title={`${seg.label}: ${seg.displayValue} (${pct.toFixed(1)}%)`}
                className="h-full"
                style={{ backgroundColor: seg.color }}
                initial={reduced ? false : { width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={reduced ? { duration: 0 } : { duration: 0.45, ease: UI_EASE_OUT }}
              />
            );
          })}
      </div>

      {showLegend && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px]">
          {segments.map((seg) => {
            const pct = total > 0 ? (Math.max(0, seg.value) / total) * 100 : 0;
            return (
              <span key={seg.key} className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span>{seg.label}:</span>
                <span className="font-tabular font-semibold text-[var(--text)]">
                  {seg.displayValue}
                </span>
                <span className="text-[var(--text-faint)]">({pct.toFixed(0)}%)</span>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};
