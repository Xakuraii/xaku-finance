import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Lock, Shield, ShieldCheck } from "lucide-react";
import {
  disableAppLock,
  getAppLockStatus,
  lockAppNow,
  runVaultHealthCheck,
  setAppLock,
  VaultHealthReport,
} from "../api/settings-api";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  SelectInput,
  Skeleton,
  StatusBadge,
  TextInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface SecuritySectionProps {
  onFeedback: (msg: { type: "success" | "error"; message: string }) => void;
}

export const SecuritySection: React.FC<SecuritySectionProps> = ({ onFeedback }) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [lockMode, setLockMode] = useState<"pin" | "password">("pin");
  const [newSecret, setNewSecret] = useState("");
  const [confirmSecret, setConfirmSecret] = useState("");
  const [currentSecret, setCurrentSecret] = useState("");
  const [autoLockMinutes, setAutoLockMinutes] = useState("15");
  const [healthReport, setHealthReport] = useState<VaultHealthReport | null>(null);
  const [isCheckingVault, setIsCheckingVault] = useState(false);

  const { data: lockStatus, isLoading } = useQuery({
    queryKey: ["settings", "app-lock"],
    queryFn: getAppLockStatus,
  });

  useEffect(() => {
    if (!lockStatus) return;
    if (lockStatus.mode === "pin" || lockStatus.mode === "password") {
      setLockMode(lockStatus.mode);
    }
    if (typeof lockStatus.auto_lock_minutes === "number") {
      setAutoLockMinutes(String(lockStatus.auto_lock_minutes));
    }
  }, [lockStatus]);

  const enableLockMutation = useMutation({
    mutationFn: () => {
      if (!newSecret || newSecret.length < 4) {
        throw new Error(t("Passcode or PIN must be at least 4 characters."));
      }
      if (newSecret !== confirmSecret) {
        throw new Error(t("Confirmation secret does not match."));
      }
      return setAppLock({
        secret: newSecret,
        mode: lockMode,
        auto_lock_minutes: parseInt(autoLockMinutes, 10) || 15,
        current_secret: lockStatus?.enabled ? currentSecret || undefined : undefined,
      });
    },
    onSuccess: (status) => {
      queryClient.setQueryData(["settings", "app-lock"], status);
      setNewSecret("");
      setConfirmSecret("");
      setCurrentSecret("");
      onFeedback({ type: "success", message: t("Application lock configuration saved.") });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Failed to update application lock."),
      });
    },
  });

  const disableLockMutation = useMutation({
    mutationFn: () => disableAppLock(currentSecret || undefined),
    onSuccess: (status) => {
      queryClient.setQueryData(["settings", "app-lock"], status);
      setCurrentSecret("");
      onFeedback({ type: "success", message: t("Application lock disabled.") });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Failed to disable application lock."),
      });
    },
  });

  const handleVaultCheck = async () => {
    setIsCheckingVault(true);
    try {
      const report = await runVaultHealthCheck();
      setHealthReport(report);
      onFeedback({
        type: report.ok ? "success" : "error",
        message: report.ok
          ? t("SQLCipher v{version} integrity & foreign key checks passed.", {
              version: report.cipher_version,
            })
          : t("Vault integrity check reported warnings."),
      });
    } catch (err: unknown) {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Vault check failed."),
      });
    } finally {
      setIsCheckingVault(false);
    }
  };

  if (isLoading) {
    return <Skeleton className="h-72" />;
  }

  return (
    <div className="space-y-5">
      {/* SQLCipher Encryption Status */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Shield className="w-4 h-4 text-[var(--positive)]" />
                {t("Local Database Encryption (SQLCipher)")}
              </CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {t("Your financial ledger is encrypted at rest using SQLCipher with the key bound to your OS keystore.")}
              </p>
            </div>
            <StatusBadge tone="positive" dot>
              {t("Active")}
            </StatusBadge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3.5 text-xs">
            <div>
              <div className="font-semibold text-[var(--text)]">{t("Cipher & Schema Verification")}</div>
              <div className="text-[var(--text-muted)] mt-0.5">
                {t("Inspect live SQLCipher integrity, WAL durability, and foreign key constraints.")}
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={isCheckingVault}
              onClick={() => void handleVaultCheck()}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
            >
              {t("Verify Vault Health")}
            </Button>
          </div>

          {healthReport && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-2.5">
                <div className="text-[var(--text-muted)] text-[11px]">{t("Cipher")}</div>
                <div className="font-mono font-semibold text-[var(--text)] mt-0.5">
                  {healthReport.cipher_version}
                </div>
              </div>
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-2.5">
                <div className="text-[var(--text-muted)] text-[11px]">{t("Schema")}</div>
                <div className="font-mono font-semibold text-[var(--text)] mt-0.5">
                  v{healthReport.schema_version}
                </div>
              </div>
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-2.5">
                <div className="text-[var(--text-muted)] text-[11px]">{t("Integrity")}</div>
                <div className="font-semibold text-[var(--positive)] mt-0.5">
                  {healthReport.integrity_ok ? t("OK") : t("Alert")}
                </div>
              </div>
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-2.5">
                <div className="text-[var(--text-muted)] text-[11px]">{t("Journal Mode")}</div>
                <div className="font-mono font-semibold text-[var(--text)] mt-0.5">
                  {healthReport.journal_mode}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Optional Application Lock */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="w-4 h-4 text-[var(--accent-text)]" />
                {t("Optional Application Lock")}
              </CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {t("Require a PIN or passphrase when launching XakuFinance or after idle inactivity.")}
              </p>
            </div>
            <StatusBadge tone={lockStatus?.enabled ? "accent" : "neutral"}>
              {lockStatus?.enabled
                ? t("Enabled ({mode})", { mode: lockStatus.mode ?? "PIN" })
                : t("Disabled")}
            </StatusBadge>
          </div>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              enableLockMutation.mutate();
            }}
            className="space-y-4 max-w-xl"
          >
            {lockStatus?.enabled && (
              <Field label={t("Current Passcode / PIN")}>
                {({ id, describedBy }) => (
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="password"
                    value={currentSecret}
                    onChange={(e) => setCurrentSecret(e.target.value)}
                    placeholder={t("Required to modify or disable lock")}
                  />
                )}
              </Field>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label={t("Lock Method")}>
                {({ id, describedBy }) => (
                  <SelectInput
                    id={id}
                    aria-describedby={describedBy}
                    value={lockMode}
                    onChange={(e) => setLockMode(e.target.value as "pin" | "password")}
                  >
                    <option value="pin">{t("Numeric PIN")}</option>
                    <option value="password">{t("Passphrase")}</option>
                  </SelectInput>
                )}
              </Field>
              <Field label={t("Auto-Lock Timeout")}>
                {({ id, describedBy }) => (
                  <SelectInput
                    id={id}
                    aria-describedby={describedBy}
                    value={autoLockMinutes}
                    onChange={(e) => setAutoLockMinutes(e.target.value)}
                  >
                    <option value="0">{t("Disabled (launch only)")}</option>
                    <option value="5">{t("5 minutes idle")}</option>
                    <option value="15">{t("15 minutes idle")}</option>
                    <option value="30">{t("30 minutes idle")}</option>
                    <option value="60">{t("1 hour idle")}</option>
                  </SelectInput>
                )}
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label={lockStatus?.enabled ? t("New PIN / Passphrase") : t("PIN / Passphrase")}>
                {({ id, describedBy }) => (
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="password"
                    value={newSecret}
                    onChange={(e) => setNewSecret(e.target.value)}
                    placeholder={t("Min 4 characters")}
                  />
                )}
              </Field>
              <Field label={t("Confirm PIN / Passphrase")}>
                {({ id, describedBy }) => (
                  <TextInput
                    id={id}
                    aria-describedby={describedBy}
                    type="password"
                    value={confirmSecret}
                    onChange={(e) => setConfirmSecret(e.target.value)}
                    placeholder={t("Repeat secret")}
                  />
                )}
              </Field>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={enableLockMutation.isPending}
              >
                {lockStatus?.enabled ? t("Update Lock Credentials") : t("Enable Application Lock")}
              </Button>

              {lockStatus?.enabled && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() =>
                      void lockAppNow().then(() =>
                        queryClient.invalidateQueries({ queryKey: ["settings", "app-lock"] })
                      )
                    }
                    leftIcon={<Lock className="w-4 h-4" />}
                  >
                    {t("Lock Now")}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="md"
                    loading={disableLockMutation.isPending}
                    onClick={() => disableLockMutation.mutate()}
                  >
                    {t("Disable Lock")}
                  </Button>
                </>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};
