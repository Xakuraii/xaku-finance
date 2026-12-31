import React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Check,
  Ban,
} from "lucide-react";
import { ImportJob, ImportRecord } from "../types";
import { commitJob, resolveCandidate } from "../api/imports-api";
import { Button, StatusBadge } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface DuplicateReviewStepProps {
  job: ImportJob;
  records: ImportRecord[];
  onSuccess: (completedJob: ImportJob) => void;
  onBack: () => void;
}

export const DuplicateReviewStep: React.FC<DuplicateReviewStepProps> = ({
  job,
  records,
  onSuccess,
  onBack,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const resolveMutation = useMutation({
    mutationFn: ({
      candidateId,
      decision,
    }: {
      candidateId: string;
      decision: "import" | "skip";
    }) => resolveCandidate(job.id, candidateId, decision),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["import-records", job.id] });
      queryClient.invalidateQueries({ queryKey: ["import-job", job.id] });
    },
  });

  const commitMutation = useMutation({
    mutationFn: () => commitJob(job.id),
    onSuccess: (completedJob) => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      onSuccess(completedJob);
    },
  });

  const allCandidates = records.flatMap((r) => r.duplicate_candidates || []);
  const pendingCount = allCandidates.filter((c) => c.decision === "pending").length;
  const duplicateRecords = records.filter(
    (r) => r.duplicate_candidates && r.duplicate_candidates.length > 0
  );
  const cleanRecords = records.filter(
    (r) => !r.duplicate_candidates || r.duplicate_candidates.length === 0
  );

  const canCommit = pendingCount === 0 && !commitMutation.isPending;

  return (
    <div data-testid="duplicate-review-step" className="space-y-5">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <div>
          <h4 className="font-semibold text-sm text-[var(--text)] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--accent-text)]" />
            {t("Duplicate Review & Verification")}
          </h4>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {pendingCount > 0 ? (
              <span className="text-[var(--warning)] font-medium">
                {t("{count} suspected duplicate(s) require your review before committing.", {
                  count: pendingCount,
                })}
              </span>
            ) : (
              <span className="text-[var(--positive)] font-medium inline-flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t("All duplicate candidates resolved. Ready to commit into ledger.")}
              </span>
            )}
          </p>
        </div>

        <div className="text-xs text-[var(--text-muted)] font-tabular">
          {t("Total rows:")}{" "}
          <span className="font-semibold text-[var(--text)]">{records.length}</span>{" "}
          {t("({clean} clean, {flagged} flagged)", {
            clean: cleanRecords.length,
            flagged: duplicateRecords.length,
          })}
        </div>
      </div>

      {duplicateRecords.length > 0 && (
        <div className="space-y-2.5">
          <h5 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("Flagged Duplicates")}
          </h5>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {duplicateRecords.map((rec) => {
              const cand = rec.duplicate_candidates[0];
              const scorePct = cand ? Math.round(parseFloat(cand.score) * 100) : 0;
              return (
                <div
                  key={rec.id}
                  data-testid={`duplicate-row-${rec.row_number}`}
                  className="rounded-[var(--radius-md)] border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[var(--text)]">
                        {t("Row #{row}:", { row: rec.row_number })} {rec.normalized?.title}
                      </span>
                      <StatusBadge tone="warning" className="font-tabular">
                        {t("{score}% match", { score: scorePct })}
                      </StatusBadge>
                      {cand?.decision !== "pending" && (
                        <StatusBadge
                          tone={cand?.decision === "skip" ? "neutral" : "positive"}
                          className="capitalize"
                        >
                          {cand?.decision ? t(cand.decision) : ""}
                        </StatusBadge>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] font-mono font-tabular">
                      {rec.normalized?.date} • {rec.normalized?.amount} {rec.normalized?.currency}
                    </div>
                  </div>

                  {cand && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        data-testid={`skip-btn-${rec.row_number}`}
                        size="sm"
                        variant={cand.decision === "skip" ? "primary" : "secondary"}
                        onClick={() =>
                          resolveMutation.mutate({
                            candidateId: cand.id,
                            decision: "skip",
                          })
                        }
                        leftIcon={<Ban className="w-3.5 h-3.5" />}
                      >
                        {t("Skip")}
                      </Button>

                      <Button
                        type="button"
                        data-testid={`import-btn-${rec.row_number}`}
                        size="sm"
                        variant={cand.decision === "import" ? "primary" : "secondary"}
                        onClick={() =>
                          resolveMutation.mutate({
                            candidateId: cand.id,
                            decision: "import",
                          })
                        }
                        leftIcon={<Check className="w-3.5 h-3.5" />}
                      >
                        {t("Import Anyway")}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {cleanRecords.length > 0 && (
        <div className="space-y-2">
          <h5 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("Clean Transactions ({count})", { count: cleanRecords.length })}
          </h5>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {cleanRecords.slice(0, 5).map((rec) => (
              <div
                key={rec.id}
                className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2 text-xs flex items-center justify-between text-[var(--text)]"
              >
                <span className="truncate">
                  {t("Row #{row}:", { row: rec.row_number })} {rec.normalized?.title}
                </span>
                <span className="font-mono font-tabular text-[var(--text-secondary)] shrink-0 ml-2">
                  {rec.normalized?.date} • {rec.normalized?.amount} {rec.normalized?.currency}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
        <Button type="button" variant="secondary" size="sm" onClick={onBack}>
          {t("Cancel")}
        </Button>

        <Button
          type="button"
          data-testid="commit-import-btn"
          variant="primary"
          size="md"
          disabled={!canCommit}
          onClick={() => commitMutation.mutate()}
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          {commitMutation.isPending ? t("Committing into Ledger...") : t("Commit Transactions")}
        </Button>
      </div>
    </div>
  );
};
