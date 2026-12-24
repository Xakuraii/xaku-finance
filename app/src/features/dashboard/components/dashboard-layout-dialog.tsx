import React, { useState } from "react";
import { ArrowUp, ArrowDown, Check, RotateCcw, LayoutDashboard } from "lucide-react";
import { WidgetLayoutItem } from "../api/dashboard-api";
import { Button, DialogShell } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";
import { cn } from "@/lib/utils";

interface DashboardLayoutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentLayout: WidgetLayoutItem[];
  onSave: (widgets: WidgetLayoutItem[]) => Promise<void>;
  onReset: () => Promise<void>;
}

const DashboardLayoutEditor: React.FC<{
  initialLayout: WidgetLayoutItem[];
  onClose: () => void;
  onSave: (widgets: WidgetLayoutItem[]) => Promise<void>;
  onReset: () => Promise<void>;
}> = ({ initialLayout, onClose, onSave, onReset }) => {
  const { t } = useI18n();
  const [widgets, setWidgets] = useState<WidgetLayoutItem[]>(() => [...initialLayout]);
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const moveWidget = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= widgets.length) return;
    const next = [...widgets];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    setWidgets(next);
  };

  const toggleWidget = (index: number) => {
    setWidgets((prev) =>
      prev.map((w, idx) => (idx === index ? { ...w, enabled: !w.enabled } : w))
    );
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      await onSave(widgets);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    try {
      setIsResetting(true);
      await onReset();
      onClose();
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="max-h-[360px] overflow-y-auto space-y-2 pr-1">
        {widgets.map((widget, idx) => (
          <div
            key={widget.key}
            className={cn(
              "flex items-center justify-between p-2.5 rounded-[var(--radius-md)] border transition-colors",
              widget.enabled
                ? "bg-[var(--surface-raised)] border-[var(--border)]"
                : "bg-[var(--surface-inset)] border-[var(--border-subtle)] opacity-60"
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                role="checkbox"
                aria-checked={widget.enabled}
                onClick={() => toggleWidget(idx)}
                className={cn(
                  "w-5 h-5 rounded-[4px] flex items-center justify-center border transition-colors cursor-pointer shrink-0",
                  widget.enabled
                    ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--on-accent)]"
                    : "border-[var(--border-strong)] bg-[var(--surface)]"
                )}
                title={widget.enabled ? t("Hide widget") : t("Show widget")}
              >
                {widget.enabled && <Check className="w-3.5 h-3.5" />}
              </button>
              <span className="text-sm font-medium text-[var(--text)] truncate">
                {t(widget.title || widget.key)}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => moveWidget(idx, "up")}
                disabled={idx === 0}
                className="p-1 rounded-[var(--radius-sm)] hover:bg-[var(--surface-hover)] text-[var(--text-muted)] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                aria-label={t("Move {widget} up", { widget: t(widget.title || widget.key) })}
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => moveWidget(idx, "down")}
                disabled={idx === widgets.length - 1}
                className="p-1 rounded-[var(--radius-sm)] hover:bg-[var(--surface-hover)] text-[var(--text-muted)] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                aria-label={t("Move {widget} down", { widget: t(widget.title || widget.key) })}
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="ghost"
          size="xs"
          leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
          disabled={isResetting || isSaving}
          onClick={handleReset}
        >
          {t("Reset to defaults")}
        </Button>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={isSaving || isResetting}>
            {t("Cancel")}
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={isSaving}
            disabled={isResetting}
            onClick={handleSave}
          >
            {isSaving ? t("Saving...") : t("Save Layout")}
          </Button>
        </div>
      </div>
    </div>
  );
};

export const DashboardLayoutDialog: React.FC<DashboardLayoutDialogProps> = ({
  open,
  onOpenChange,
  currentLayout,
  onSave,
  onReset,
}) => {
  const { t } = useI18n();
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={t("Customize Dashboard")}
      description={t(
        "Reorder dashboard widgets or toggle visibility. Preferences persist locally."
      )}
      icon={<LayoutDashboard className="w-4 h-4" />}
    >
      {open && (
        <DashboardLayoutEditor
          initialLayout={currentLayout}
          onClose={() => onOpenChange(false)}
          onSave={onSave}
          onReset={onReset}
        />
      )}
    </DialogShell>
  );
};
