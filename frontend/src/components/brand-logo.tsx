import React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  iconClassName?: string;
  textClassName?: string;
  iconOnly?: boolean;
  className?: string;
}

/** Brand mark and XakuFinance wordmark using the official rounded squircle emblem. */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  iconClassName,
  textClassName,
  iconOnly = false,
  className,
}) => (
  <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
    <img
      src="/XakuFinance.png"
      alt="XakuFinance"
      width={1024}
      height={1024}
      className={cn("w-9 h-9 object-contain shrink-0", iconClassName)}
    />
    {!iconOnly && (
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-display font-bold tracking-tight text-[var(--text)] leading-none text-[17px]",
            textClassName
          )}
        >
          Xaku<span className="text-[var(--accent-text)]">Finance</span>
        </span>
      </span>
    )}
  </span>
);
