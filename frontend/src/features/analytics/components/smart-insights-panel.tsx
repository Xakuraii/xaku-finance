import React from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Lightbulb, AlertTriangle, AlertCircle, Info, ArrowRight, RefreshCw } from "lucide-react";
import { fetchInsights, FinancialInsight } from "../api/analytics-api";

export const SmartInsightsPanel: React.FC = () => {
  const navigate = useNavigate();
  const {
    data: insights = [],
    isLoading,
    refetch,
    isFetching,
  } = useQuery<FinancialInsight[]>({
    queryKey: ["analytics", "insights"],
    queryFn: fetchInsights,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-main flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-gold" />
            Offline Financial Insights
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Deterministic, privacy-preserving analysis computed 100% locally from your SQLCipher ledger.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-xs font-medium text-main cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-gold ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse"
            />
          ))}
        </div>
      ) : insights.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-xs text-muted">
          Your ledger looks healthy and balanced—no spending spikes, overdue items, or missing FX rates detected.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {insights.map((item) => {
            const isCrit = item.severity === "critical";
            const isWarn = item.severity === "warning";
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  isCrit
                    ? "border-[var(--negative-border)] bg-[var(--negative-bg)]"
                    : isWarn
                    ? "border-[var(--warning-border)] bg-[var(--warning-bg)]"
                    : "border-[var(--border)] bg-[var(--surface)]"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-sm text-main">
                      {isCrit ? (
                        <AlertCircle className="w-4 h-4 text-[var(--negative)] shrink-0" />
                      ) : isWarn ? (
                        <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0" />
                      ) : (
                        <Info className="w-4 h-4 text-gold shrink-0" />
                      )}
                      <span>{item.title}</span>
                    </div>
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[var(--surface-raised)] border border-[var(--border)] text-main shrink-0">
                      {item.metric_value}
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">{item.summary}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]/60 text-[11px]">
                  <span className="uppercase tracking-wider text-faint font-semibold">
                    {item.category} • {item.metric_label}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(`/app${item.action_route}`)}
                    className="inline-flex items-center gap-1 font-semibold text-gold hover:underline cursor-pointer"
                  >
                    Inspect
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
