import React from "react";
import { cn } from "@/lib/utils";

export type StatusTone = "positive" | "negative" | "warning" | "info" | "accent" | "neutral";

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: StatusTone;
  icon?: React.ReactNode;
  dot?: boolean;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  positive: "bg-[var(--positive-bg)] border-[var(--positive-border)] text-[var(--positive)]",
  negative: "bg-[var(--negative-bg)] border-[var(--negative-border)] text-[var(--negative)]",
  warning: "bg-[var(--warning-bg)] border-[var(--warning-border)] text-[var(--warning)]",
  info: "bg-[var(--info-bg)] border-[var(--info-border)] text-[var(--info)]",
  accent: "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-text)]",
  neutral: "bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-muted)]",
};

const DOT_CLASSES: Record<StatusTone, string> = {
  positive: "bg-[var(--positive)]",
  negative: "bg-[var(--negative)]",
  warning: "bg-[var(--warning)]",
  info: "bg-[var(--info)]",
  accent: "bg-[var(--accent)]",
  neutral: "bg-[var(--text-faint)]",
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone = "neutral",
  icon,
  dot = false,
  className,
  children,
  ...props
}) => (
  <span
    className={cn(
      "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap",
      TONE_CLASSES[tone],
      className
    )}
    {...props}
  >
    {dot && <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", DOT_CLASSES[tone])} aria-hidden="true" />}
    {icon && (
      <span className="shrink-0 inline-flex items-center" aria-hidden="true">
        {icon}
      </span>
    )}
    <span>{children}</span>
  </span>
);
