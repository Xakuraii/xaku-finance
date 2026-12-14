import React from "react";
import { cn } from "@/lib/utils";

export const FilterBar: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div
    className={cn(
      "grid gap-3 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]",
      className
    )}
    {...props}
  >
    {children}
  </div>
);

export interface DataTableContainerProps {
  ariaLabel: string;
  children: React.ReactNode;
  maxHeightClass?: string;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  className?: string;
}

export const DataTableContainer: React.FC<DataTableContainerProps> = ({
  ariaLabel,
  children,
  maxHeightClass,
  scrollRef,
  className,
}) => (
  <div
    className={cn(
      "rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-[var(--shadow-sm)]",
      className
    )}
  >
    <div
      ref={scrollRef}
      tabIndex={0}
      role="region"
      aria-label={ariaLabel}
      className={cn("overflow-auto focus-visible:outline-2 focus-visible:outline-[var(--focus)]", maxHeightClass)}
    >
      {children}
    </div>
  </div>
);
