import React from "react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/i18n-context";

export type ProgressTone = "accent" | "positive" | "warning" | "negative" | "info";

export interface ProgressIndicatorProps {
  value: number;
  max?: number;
  tone?: ProgressTone;
  label?: string;
  showThresholdTicks?: boolean;
  height?: "sm" | "md" | "lg";
  className?: string;
  barTestId?: string;
}

const BAR_TONE: Record<ProgressTone, string> = {
  accent: "bg-[var(--accent)]",
  positive: "bg-[var(--positive)]",
  warning: "bg-[var(--warning)]",
  negative: "bg-[var(--negative)]",
  info: "bg-[var(--info)]",
};

const HEIGHT_MAP = {
  sm: "h-1.5",
  md: "h-2",
  lg: "h-2.5",
};

export const ProgressIndicator: React.FC<ProgressIndicatorProps> = ({
  value,
  max = 100,
  tone = "accent",
  label,
  showThresholdTicks = false,
  height = "md",
  className,
  barTestId,
}) => {
  const { t } = useI18n();
  const safeMax = max > 0 ? max : 100;
  const pct = Number.isFinite(value) ? (value / safeMax) * 100 : 0;
  const clamped = Math.max(0, Math.min(100, pct));
  const isOverflow = pct > 100;

  return (
    <div className={cn("relative w-full", className)}>
      <div
        role="progressbar"
        aria-label={label || t("Progress")}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={Math.round(Math.max(0, value) * 10) / 10}
        className={cn(
          "relative w-full overflow-hidden rounded-full bg-[var(--surface-inset)] border border-[var(--border-subtle)]",
          HEIGHT_MAP[height]
        )}
      >
        <div
          data-testid={barTestId}
          className={cn(
            "h-full rounded-full transition-[width] duration-300 ease-out",
            isOverflow ? "bg-[var(--negative)]" : BAR_TONE[tone]
          )}
          style={{ width: `${clamped}%` }}
        />
        {showThresholdTicks && (
          <span
            aria-hidden="true"
            title={t("80% warning threshold")}
            className="absolute inset-y-0 left-[80%] w-px bg-[var(--border-strong)] opacity-75"
          />
        )}
      </div>
    </div>
  );
};
