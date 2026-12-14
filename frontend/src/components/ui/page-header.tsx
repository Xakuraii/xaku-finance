import React from "react";
import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  icon,
  actions,
  meta,
  className,
}) => (
  <header className={cn("workspace-page-header", className)}>
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="workspace-page-title">
          {icon && (
            <span className="text-[var(--accent-text)] shrink-0" aria-hidden="true">
              {icon}
            </span>
          )}
          <span>{title}</span>
        </h1>
        {meta}
      </div>
      {subtitle && (
        <p className="text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed">
          {subtitle}
        </p>
      )}
    </div>

    {actions && (
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">{actions}</div>
    )}
  </header>
);
