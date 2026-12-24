import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { getEmergencyFundStatus } from "../api/emergency-fund-api";
import { getAccounts } from "@/features/accounts/api";
import { fetchSavingsGoals } from "@/features/savings/api/savings-api";
import { EmergencyFundCard } from "../components/emergency-fund-card";
import { EmergencyProjectionCard } from "../components/emergency-projection-card";
import { EmergencyConfigDialog } from "../components/emergency-config-dialog";
import { Button, ErrorState, PageHeader, Skeleton } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

export const EmergencyFundPage: React.FC = () => {
  const { t } = useI18n();
  const [configOpen, setConfigOpen] = useState(false);

  const {
    data: status,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["emergency-fund-status"],
    queryFn: getEmergencyFundStatus,
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => getAccounts(false),
  });

  const { data: goals = [] } = useQuery({
    queryKey: ["savings-goals"],
    queryFn: () => fetchSavingsGoals(false),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Emergency Fund")}
        subtitle={t(
          "Measure runway coverage in months against your designated cash reserve and essential living expenses."
        )}
        actions={
          status ? (
            <Button
              variant="secondary"
              size="md"
              onClick={() => setConfigOpen(true)}
              leftIcon={<SlidersHorizontal className="w-4 h-4" />}
            >
              {t("Configure Target")}
            </Button>
          ) : undefined
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7">
            <Skeleton className="h-80" />
          </div>
          <div className="lg:col-span-5">
            <Skeleton className="h-80" />
          </div>
        </div>
      ) : error || !status ? (
        <ErrorState
          title={t("Unable to load emergency fund")}
          message={
            error instanceof Error ? error.message : t("Failed to load emergency fund status.")
          }
          onRetry={() => refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">
            <EmergencyFundCard status={status} onConfigure={() => setConfigOpen(true)} />
          </div>
          <div className="lg:col-span-5">
            <EmergencyProjectionCard status={status} />
          </div>
        </div>
      )}

      {status && (
        <EmergencyConfigDialog
          open={configOpen}
          onOpenChange={setConfigOpen}
          status={status}
          accounts={accounts}
          goals={goals}
        />
      )}
    </div>
  );
};
