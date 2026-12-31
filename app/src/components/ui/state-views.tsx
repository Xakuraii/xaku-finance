import React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { DialogShell } from "./dialog-shell";
import { useI18n } from "@/lib/i18n/i18n-context";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  dashed?: boolean;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  dashed = false,
  className,
}) => (
  <div
    className={cn(
      "flex flex-col items-center justify-center rounded-[var(--radius-xl)] px-6 py-10 text-center",
      dashed
        ? "border border-dashed border-[var(--border)] bg-[var(--surface)]"
        : "border border-[var(--border)] bg-[var(--surface)]",
      className
    )}
  >
    {icon && (
      <div
        className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--accent-text)]"
        aria-hidden="true"
      >
        {icon}
      </div>
    )}
    <h3 className="text-sm font-semibold text-[var(--text)]">{title}</h3>
    {description && (
      <p className="mt-1 max-w-sm text-xs text-[var(--text-muted)] leading-relaxed">
        {description}
      </p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title,
  message,
  onRetry,
  retryLabel,
  className,
}) => {
  const { t } = useI18n();
  return (
  <div
    role="alert"
    className={cn(
      "flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-xl)] border border-[var(--negative-border)] bg-[var(--negative-bg)] px-4 py-3.5 text-xs",
      className
    )}
  >
    <div className="flex items-start gap-2.5 min-w-0">
      <AlertCircle className="h-4 w-4 text-[var(--negative)] shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold text-[var(--negative)]">{title ?? t("Unable to load data")}</p>
        <p className="text-[var(--text-secondary)] mt-0.5 break-words">{message}</p>
      </div>
    </div>
    {onRetry && (
      <Button variant="secondary" size="xs" onClick={onRetry}>
        {retryLabel ?? t("Try again")}
      </Button>
    )}
  </div>
  );
};

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div
    aria-hidden="true"
    className={cn("rounded-[var(--radius-md)] bg-[var(--surface-raised)] animate-pulse", className)}
  />
);

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  consequence?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  loading?: boolean;
  onConfirm: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  consequence,
  confirmLabel,
  cancelLabel,
  tone = "danger",
  loading = false,
  onConfirm,
}) => {
  const { t } = useI18n();
  return (
  <DialogShell
    open={open}
    onOpenChange={onOpenChange}
    title={title}
    description={description}
    size="sm"
    footer={
      <>
        <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)} disabled={loading}>
          {cancelLabel ?? t("Cancel")}
        </Button>
        <Button
          variant={tone === "danger" ? "danger" : "primary"}
          size="sm"
          loading={loading}
          onClick={onConfirm}
        >
          {confirmLabel ?? t("Confirm")}
        </Button>
      </>
    }
  >
    {consequence && (
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs text-[var(--text-muted)] leading-relaxed">
        {consequence}
      </div>
    )}
  </DialogShell>
  );
};
