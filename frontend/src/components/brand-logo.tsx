import React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  iconClassName?: string;
  textClassName?: string;
  iconOnly?: boolean;
  className?: string;
}

/** Brand mark and XakuFinance wordmark using the 1024x1024 rounded squircle emblem. */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  iconClassName,
  textClassName,
  iconOnly = false,
  className,
}) => (
  <span className={cn("inline-flex items-center gap-3 select-none", className)}>
    <img
      src="/XakuFinance.svg"
      alt="XakuFinance"
      width={1024}
      height={1024}
      className={cn(
        "w-10 h-10 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(240,185,11,0.22)]",
        iconClassName
      )}
    />
    {!iconOnly && (
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-display font-bold tracking-tight text-[var(--text)] leading-none text-lg",
            textClassName
          )}
        >
          Xaku<span className="text-[var(--accent-text)]">Finance</span>
        </span>
      </span>
    )}
  </span>
);
