import React from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Lightbulb, AlertTriangle, AlertCircle, Info, ArrowRight, RefreshCw } from "lucide-react";
import { fetchInsights, FinancialInsight } from "../api/analytics-api";
import { useI18n } from "@/lib/i18n/i18n-context";
import { Button, Card, EmptyState, SectionHeader, Skeleton, StatusBadge } from "@/components/ui";
import { cn } from "@/lib/utils";

export const SmartInsightsPanel: React.FC = () => {
  const { t } = useI18n();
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
      <SectionHeader
        title={t("Offline Financial Insights")}
        description={t("Deterministic, privacy-preserving analysis computed 100% locally from your SQLCipher ledger.")}
        icon={<Lightbulb className="w-4 h-4" />}
        actions={
          <Button
            variant="secondary"
            size="sm"
            leftIcon={
              <RefreshCw
                className={cn(
                  "w-3.5 h-3.5 text-[var(--accent-text)]",
                  isFetching && "animate-spin"
                )}
              />
            }
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {t("Refresh")}
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : insights.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="w-5 h-5" />}
          title={t("Ledger balanced with no alerts")}
          description={t("No spending spikes, overdue items, or missing exchange rates detected.")}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {insights.map((item) => {
            const isCrit = item.severity === "critical";
            const isWarn = item.severity === "warning";
            return (
              <Card
                key={item.id}
                padding="sm"
                className={cn(
                  "flex flex-col justify-between gap-3",
                  isCrit
                    ? "border-[var(--negative-border)] bg-[var(--negative-bg)]"
                    : isWarn
                    ? "border-[var(--warning-border)] bg-[var(--warning-bg)]"
                    : ""
                )}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-sm text-[var(--text)]">
                      {isCrit ? (
                        <AlertCircle className="w-4 h-4 text-[var(--negative)] shrink-0" />
                      ) : isWarn ? (
                        <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0" />
                      ) : (
                        <Info className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
                      )}
                      <span>{item.title}</span>
                    </div>
                    <StatusBadge tone="neutral" className="font-mono font-semibold shrink-0">
                      {item.metric_value}
                    </StatusBadge>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">{item.summary}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]/60 text-[11px]">
                  <span className="uppercase tracking-wider text-[var(--text-faint)] font-semibold">
                    {item.category} · {item.metric_label}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(`/app${item.action_route}`)}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    {t("Inspect")}
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
