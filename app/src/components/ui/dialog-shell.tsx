import React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/i18n-context";

export interface DialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

const DIALOG_WIDTH: Record<"sm" | "md" | "lg" | "xl", string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-2xl",
};

export const DialogShell: React.FC<DialogShellProps> = ({
  open,
  onOpenChange,
  title,
  description,
  icon,
  size = "md",
  children,
  footer,
  className,
}) => {
  const { t } = useI18n();
  return (
  <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
      <Dialog.Content
        className={cn(
          "fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-popover)] focus:outline-none",
          DIALOG_WIDTH[size],
          className
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-start gap-2.5 min-w-0">
            {icon && (
              <span
                className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-text)]"
                aria-hidden="true"
              >
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <Dialog.Title className="font-display text-base font-semibold text-[var(--text)] leading-snug">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                  {description}
                </Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{t("Dialog content")}</Dialog.Description>
              )}
            </div>
          </div>

          <Dialog.Close asChild>
            <button
              type="button"
              aria-label={t("Close dialog")}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </Dialog.Close>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3.5 bg-[var(--surface)]">
            {footer}
          </div>
        )}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
  );
};

export interface DrawerShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  size?: "md" | "lg";
  children: React.ReactNode;
  footer?: React.ReactNode;
  headerActions?: React.ReactNode;
}

export const DrawerShell: React.FC<DrawerShellProps> = ({
  open,
  onOpenChange,
  title,
  description,
  icon,
  size = "md",
  children,
  footer,
  headerActions,
}) => {
  const { t } = useI18n();
  return (
  <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
      <Dialog.Content
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex h-full w-full flex-col border-l border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-popover)] focus:outline-none",
          size === "lg" ? "max-w-xl" : "max-w-lg"
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
          <div className="flex items-start gap-2.5 min-w-0">
            {icon && (
              <span
                className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-text)]"
                aria-hidden="true"
              >
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <Dialog.Title className="font-display text-base font-semibold text-[var(--text)] leading-snug">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                  {description}
                </Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{t("Panel details")}</Dialog.Description>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {headerActions}
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t("Close")}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {footer && (
          <div className="border-t border-[var(--border)] px-6 py-4 bg-[var(--surface)]">
            {footer}
          </div>
        )}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
  );
};
