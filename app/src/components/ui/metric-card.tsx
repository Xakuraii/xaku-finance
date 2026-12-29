import React from "react";
import { cn } from "@/lib/utils";

export type MetricTone = "default" | "accent" | "positive" | "negative" | "warning" | "info";

export interface MetricCardProps {
  label: string;
  value: React.ReactNode;
  secondaryValue?: React.ReactNode;
  icon?: React.ReactNode;
  delta?: React.ReactNode;
  hint?: React.ReactNode;
  footer?: React.ReactNode;
  sparkline?: React.ReactNode;
  tone?: MetricTone;
  accentBar?: boolean;
  className?: string;
}

const VALUE_TONE_CLASS: Record<MetricTone, string> = {
  default: "text-[var(--text)]",
  accent: "text-[var(--accent-text)]",
  positive: "text-[var(--positive)]",
  negative: "text-[var(--negative)]",
  warning: "text-[var(--warning)]",
  info: "text-[var(--info)]",
};

const ICON_TONE_CLASS: Record<MetricTone, string> = {
  default: "bg-[var(--surface-raised)] text-[var(--text-muted)] border-[var(--border)]",
  accent: "bg-[var(--accent-subtle)] text-[var(--accent-text)] border-[var(--accent-border)]",
  positive: "bg-[var(--positive-bg)] text-[var(--positive)] border-[var(--positive-border)]",
  negative: "bg-[var(--negative-bg)] text-[var(--negative)] border-[var(--negative-border)]",
  warning: "bg-[var(--warning-bg)] text-[var(--warning)] border-[var(--warning-border)]",
  info: "bg-[var(--info-bg)] text-[var(--info)] border-[var(--info-border)]",
};

const ACCENT_BAR_COLOR: Record<MetricTone, string> = {
  default: "var(--border-strong)",
  accent: "var(--accent)",
  positive: "var(--positive)",
  negative: "var(--negative)",
  warning: "var(--warning)",
  info: "var(--info)",
};

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  secondaryValue,
  icon,
  delta,
  hint,
  footer,
  sparkline,
  tone = "default",
  accentBar = false,
  className,
}) => (
  <div
    className={cn(
      "relative overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] transition-[border-color,box-shadow,transform] duration-200 hover:border-[var(--border-strong)] flex flex-col justify-start gap-2.5 h-full",
      className
    )}
  >
    {accentBar && (
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ backgroundColor: ACCENT_BAR_COLOR[tone] }}
      />
    )}

    <div className="flex items-center justify-between gap-2 min-h-[28px]">
      <p className="type-label truncate">{label}</p>
      {icon && (
        <span
          className={cn(
            "inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-md)] border shrink-0",
            ICON_TONE_CLASS[tone]
          )}
          aria-hidden="true"
        >
          {icon}
        </span>
      )}
    </div>

    <div className="min-w-0">
      <div className={cn("type-kpi break-words leading-tight", VALUE_TONE_CLASS[tone])}>
        {value}
      </div>
      {secondaryValue !== undefined && (
        <div className="mt-1 min-h-[16px] text-xs font-mono text-[var(--text-muted)] tabular-nums truncate">
          {secondaryValue}
        </div>
      )}
    </div>

    {sparkline && <div className="pt-0.5">{sparkline}</div>}

    {(delta || hint || footer) && (
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-faint)]">
        <div className="min-w-0 flex items-center gap-2">
          {delta}
          {hint && <span className="truncate">{hint}</span>}
        </div>
        {footer}
      </div>
    )}
  </div>
);
