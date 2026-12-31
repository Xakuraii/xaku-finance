import { useEffect, useState } from "react";
import { CurrencyDisplayMode, formatKhr, formatUsd } from "@/lib/currency-context";

export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
] as const;

export function getCategoryColor(keyOrIndex: string | number): string {
  if (typeof keyOrIndex === "number") {
    const idx = Math.abs(keyOrIndex) % CHART_COLORS.length;
    return CHART_COLORS[idx];
  }
  let hash = 0;
  for (let i = 0; i < keyOrIndex.length; i++) {
    hash = (hash * 31 + keyOrIndex.charCodeAt(i)) | 0;
  }
  return CHART_COLORS[Math.abs(hash) % CHART_COLORS.length];
}

/**
 * Parse a numeric financial string strictly: missing/null/empty returns null
 * rather than silently turning missing points into zero.
 */
export function parseNullableNumber(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/,/g, "");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatCompactAxis(
  val: number,
  currency: string = "USD",
  mode?: CurrencyDisplayMode,
  usdToKhrRate: number = 4100
): string {
  if (!Number.isFinite(val)) return "0";
  const safeRate = usdToKhrRate > 0 ? usdToKhrRate : 4100;
  let effectiveCurrency = currency.toUpperCase();
  let scaled = val;
  if (mode === "KHR" && effectiveCurrency === "USD") {
    effectiveCurrency = "KHR";
    scaled = val * safeRate;
  } else if (mode === "USD" && effectiveCurrency === "KHR") {
    effectiveCurrency = "USD";
    scaled = val / safeRate;
  }

  const sign = scaled < 0 ? "-" : "";
  const abs = Math.abs(scaled);
  const sym = effectiveCurrency === "KHR" ? "៛" : effectiveCurrency === "USD" ? "$" : "";

  if (abs >= 1_000_000_000) return `${sign}${sym}${(abs / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${sym}${(abs / 1_000).toFixed(1)}k`;
  if (abs >= 100 || effectiveCurrency === "KHR") return `${sign}${sym}${Math.round(abs)}`;
  if (abs === 0) return `${sym}0`;
  return `${sign}${sym}${abs.toFixed(0)}`;
}

export function formatChartValue(
  val: number,
  currency: string = "USD",
  mode: CurrencyDisplayMode = "USD",
  usdToKhrRate: number = 4100
): string {
  const code = currency.toUpperCase();
  if (code === "KHR") {
    if (mode === "USD") return formatUsd(val / (usdToKhrRate > 0 ? usdToKhrRate : 4100));
    return formatKhr(val);
  }
  if (code === "USD") {
    if (mode === "KHR") return formatKhr(val * (usdToKhrRate > 0 ? usdToKhrRate : 4100));
    return formatUsd(val);
  }
  return `${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val)} ${code}`;
}

export function useChartWidth(
  ref: React.RefObject<HTMLDivElement | null>,
  fallbackWidth = 680
): number {
  const [width, setWidth] = useState<number>(fallbackWidth);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 120) {
        setWidth(Math.round(rect.width));
      }
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return width;
}
