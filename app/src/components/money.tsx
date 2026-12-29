import React from "react";
import { formatAmountOnly } from "@/lib/money";
import {
  convertMajorToUsdAndKhr,
  formatKhr,
  formatUsd,
  useCurrency,
} from "@/lib/currency-context";

export interface MoneyProps {
  amountMinor: number;
  currency?: string;
  minorUnit?: number;
  showSign?: boolean;
  className?: string;
  colored?: boolean;
}

export const MoneyDisplay: React.FC<MoneyProps> = ({
  amountMinor,
  currency = "USD",
  minorUnit = 2,
  showSign = false,
  className = "",
  colored = false,
}) => {
  const { mode, dualPrimary, usdToKhrRate, isProviderMounted } = useCurrency();
  const isPositive = amountMinor > 0;
  const isNegative = amountMinor < 0;

  const signStr = isNegative ? "-" : showSign && isPositive ? "+" : "";

  const absAmount = Math.abs(amountMinor);
  const formatted = formatAmountOnly(absAmount, "en-US", minorUnit);

  let colorClass = "text-main";
  if (colored) {
    if (isPositive) colorClass = "text-positive";
    else if (isNegative) colorClass = "text-negative";
  }

  const code = currency.toUpperCase();
  const supportsConversion = isProviderMounted && (code === "USD" || code === "KHR");
  const { usd, khr } = supportsConversion
    ? convertMajorToUsdAndKhr(absAmount / 10 ** minorUnit, code, usdToKhrRate)
    : { usd: 0, khr: 0 };
  const usdStr = `${signStr}${formatUsd(usd)}`;
  const khrStr = `${signStr}${formatKhr(khr)}`;

  if (supportsConversion) {
    if (mode === "KHR" || (mode === "BOTH" && dualPrimary === "KHR")) {
      return (
        <span className={`font-tabular inline-flex flex-wrap items-center justify-end gap-1.5 ${colorClass} ${className}`}>
          <span>{khrStr}</span>
          <span className="text-[11px] font-mono font-normal px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-muted)]">
            {usdStr}
          </span>
        </span>
      );
    }

    if (mode === "BOTH") {
      return (
        <span className={`font-tabular inline-flex flex-wrap items-center justify-end gap-1.5 ${colorClass} ${className}`}>
          <span>{usdStr}</span>
          <span className="text-[11px] font-mono font-normal px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-muted)]">
            {khrStr}
          </span>
        </span>
      );
    }
  }

  return (
    <span className={`font-tabular inline-flex flex-wrap items-center justify-end gap-1.5 ${colorClass} ${className}`}>
      <span className="inline-flex items-baseline gap-1">
        <span>
          {signStr}
          {formatted}
        </span>
        <span className="text-[var(--text-muted)] text-[11px] font-mono font-normal">
          {currency}
        </span>
      </span>
      {supportsConversion && mode === "USD" && code === "KHR" && (
        <span className="text-[11px] font-mono font-normal px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-muted)]">
          ≈ {usdStr}
        </span>
      )}
    </span>
  );
};
