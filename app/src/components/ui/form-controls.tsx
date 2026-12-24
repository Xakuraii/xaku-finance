import React, { useId } from "react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/i18n-context";

const INPUT_BASE_CLASS =
  "w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] transition-colors focus:border-[var(--accent)] focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed";

export interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  optional?: boolean;
  className?: string;
  children: (props: { id: string; describedBy?: string; invalid?: boolean }) => React.ReactNode;
}

export const Field: React.FC<FieldProps> = ({
  label,
  htmlFor,
  hint,
  error,
  required,
  optional,
  className,
  children,
}) => {
  const { t } = useI18n();
  const autoId = useId();
  const id = htmlFor || autoId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-xs font-medium text-[var(--text-muted)]">
        {label}
        {required && (
          <span className="text-[var(--negative)] ml-0.5" aria-hidden="true">
            *
          </span>
        )}
        {optional && <span className="text-[var(--text-faint)] font-normal ml-1">{t("(Optional)")}</span>}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error && (
        <p id={errorId} role="alert" className="text-[11px] text-[var(--negative)]">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="text-[11px] text-[var(--text-faint)]">
          {hint}
        </p>
      )}
    </div>
  );
};

export const TextInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; compact?: boolean }
>(({ invalid, compact, className, ...props }, ref) => (
  <input
    ref={ref}
    aria-invalid={invalid || undefined}
    className={cn(
      INPUT_BASE_CLASS,
      compact && "py-1.5 text-xs",
      invalid && "border-[var(--negative)] focus:border-[var(--negative)]",
      className
    )}
    {...props}
  />
));
TextInput.displayName = "TextInput";

export const SelectInput = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean; compact?: boolean }
>(({ invalid, compact, className, children, ...props }, ref) => (
  <select
    ref={ref}
    aria-invalid={invalid || undefined}
    className={cn(
      INPUT_BASE_CLASS,
      compact && "py-1.5 text-xs",
      invalid && "border-[var(--negative)] focus:border-[var(--negative)]",
      className
    )}
    {...props}
  >
    {children}
  </select>
));
SelectInput.displayName = "SelectInput";

export const TextareaInput = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }
>(({ invalid, className, ...props }, ref) => (
  <textarea
    ref={ref}
    aria-invalid={invalid || undefined}
    className={cn(
      INPUT_BASE_CLASS,
      invalid && "border-[var(--negative)] focus:border-[var(--negative)]",
      className
    )}
    {...props}
  />
));
TextareaInput.displayName = "TextareaInput";

export interface CheckboxFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: React.ReactNode;
  description?: string;
}

export const CheckboxField: React.FC<CheckboxFieldProps> = ({
  label,
  description,
  className,
  ...props
}) => (
  <label className={cn("inline-flex items-start gap-2 text-xs text-[var(--text-muted)] cursor-pointer select-none", className)}>
    <input
      type="checkbox"
      className="mt-0.5 h-3.5 w-3.5 rounded-[4px] border-[var(--border)] bg-[var(--surface)] accent-[var(--accent)] cursor-pointer"
      {...props}
    />
    <span>
      <span className="font-medium text-[var(--text)]">{label}</span>
      {description && <span className="block text-[11px] text-[var(--text-faint)] mt-0.5">{description}</span>}
    </span>
  </label>
);
