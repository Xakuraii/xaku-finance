import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Shield } from "lucide-react";
import { getAccounts } from "@/features/accounts/api";
import { fetchSavingsGoals } from "@/features/savings/api/savings-api";
import { getEmergencyFundStatus } from "../api/emergency-fund-api";
import { EmergencyFundCard } from "../components/emergency-fund-card";
import { EmergencyConfigDialog } from "../components/emergency-config-dialog";
import { EmergencyProjectionCard } from "../components/emergency-projection-card";

export const EmergencyFundPage: React.FC = () => {
  const [configOpen, setConfigOpen] = useState(false);

  const {
    data: status,
    isLoading: isStatusLoading,
    error: statusError,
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

  if (isStatusLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--accent)]" />
      </div>
    );
  }

  if (!status) {
    return (
      <div role="alert" className="rounded-xl border border-subtle bg-surface p-8 text-center space-y-3">
        <Shield className="w-10 h-10 text-[var(--negative)] mx-auto" />
        <h2 className="text-lg font-bold text-main">
          Unable to Load Emergency Fund
        </h2>
        <p className="text-sm text-[var(--text-muted)]">
          {statusError?.message || "Could not load your emergency fund."}
        </p>
        <button type="button" onClick={() => void refetch()} className="cursor-pointer font-semibold text-gold">Try again</button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner & Header */}
      <div className="workspace-page-header">
        <div>
          <h1 className="workspace-page-title">
            <Shield className="w-6 h-6 text-gold" />
            Emergency Fund Planner
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Set a savings target based on your essential expenses.
          </p>
        </div>
      </div>

      {/* Main Status Card */}
      <EmergencyFundCard
        status={status}
        onConfigure={() => setConfigOpen(true)}
      />

      {/* Projection & Calculator Card */}
      <EmergencyProjectionCard status={status} />

      {/* Configuration Dialog */}
      <EmergencyConfigDialog
        open={configOpen}
        onOpenChange={setConfigOpen}
        status={status}
        accounts={accounts}
        goals={goals}
      />
    </div>
  );
};
