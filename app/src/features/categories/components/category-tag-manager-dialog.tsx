import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  FolderTree,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
  Check,
} from "lucide-react";
import {
  archiveCategory,
  CategoryItem,
  createCategory,
  createTag,
  deleteTag,
  fetchCategories,
  fetchTags,
  TagItem,
  updateCategory,
  updateTag,
} from "../api";
import { queryKeys } from "@/lib/query-keys";
import { IpcError } from "@/lib/ipc/client";
import {
  Button,
  DialogShell,
  EmptyState,
  ErrorState,
  SegmentedControl,
  SelectInput,
  StatusBadge,
  TextInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface CategoryTagManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: "categories" | "tags";
}

function flatten(items: CategoryItem[]): CategoryItem[] {
  const out: CategoryItem[] = [];
  for (const item of items) {
    out.push(item);
    if (item.children?.length) {
      out.push(...item.children);
    }
  }
  return out;
}

export const CategoryTagManagerDialog: React.FC<CategoryTagManagerDialogProps> = ({
  open,
  onOpenChange,
  initialTab = "categories",
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"categories" | "tags">(initialTab);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [catName, setCatName] = useState("");
  const [catKind, setCatKind] = useState<"income" | "expense">("expense");
  const [catParentId, setCatParentId] = useState("");
  const [catColor, setCatColor] = useState("#F0B90B");
  const [editingCat, setEditingCat] = useState<CategoryItem | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [reassignTarget, setReassignTarget] = useState<Record<string, string>>({});

  const [tagName, setTagName] = useState("");
  const [tagColor, setTagColor] = useState("#F0B90B");
  const [editingTag, setEditingTag] = useState<TagItem | null>(null);
  const [editTagName, setEditTagName] = useState("");

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => fetchCategories(false),
    enabled: open,
  });

  const { data: tags = [] } = useQuery({
    queryKey: ["tags"],
    queryFn: fetchTags,
    enabled: open,
  });

  const flatCategories = flatten(categories);
  const topParents = categories.filter(
    (c) => c.kind === catKind && !c.parent_id && !c.is_archived
  );

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["categories"] });
    queryClient.invalidateQueries({ queryKey: ["tags"] });
    queryClient.invalidateQueries({ queryKey: ["budgets"] });
    queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
    queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
  };

  const createCatMutation = useMutation({
    mutationFn: () =>
      createCategory({
        name: catName.trim(),
        kind: catKind,
        parent_id: catParentId || null,
        color: catColor,
      }),
    onSuccess: () => {
      setCatName("");
      setCatParentId("");
      setErrorMsg(null);
      invalidateAll();
    },
    onError: (err: unknown) => {
      setErrorMsg(
        err instanceof IpcError || err instanceof Error ? err.message : t("Failed to add category.")
      );
    },
  });

  const updateCatMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => updateCategory(id, { name }),
    onSuccess: () => {
      setEditingCat(null);
      setErrorMsg(null);
      invalidateAll();
    },
    onError: (err: unknown) => {
      setErrorMsg(
        err instanceof IpcError || err instanceof Error ? err.message : t("Failed to update category.")
      );
    },
  });

  const archiveCatMutation = useMutation({
    mutationFn: ({ id, reassign }: { id: string; reassign?: string }) =>
      archiveCategory(id, reassign),
    onSuccess: () => {
      setErrorMsg(null);
      invalidateAll();
    },
    onError: (err: unknown) => {
      setErrorMsg(
        err instanceof IpcError || err instanceof Error ? err.message : t("Failed to archive category.")
      );
    },
  });

  const createTagMutation = useMutation({
    mutationFn: () => createTag({ name: tagName.trim(), color: tagColor }),
    onSuccess: () => {
      setTagName("");
      setErrorMsg(null);
      invalidateAll();
    },
    onError: (err: unknown) => {
      setErrorMsg(
        err instanceof IpcError || err instanceof Error ? err.message : t("Failed to add tag.")
      );
    },
  });

  const updateTagMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => updateTag(id, { name }),
    onSuccess: () => {
      setEditingTag(null);
      setErrorMsg(null);
      invalidateAll();
    },
    onError: (err: unknown) => {
      setErrorMsg(
        err instanceof IpcError || err instanceof Error ? err.message : t("Failed to update tag.")
      );
    },
  });

  const deleteTagMutation = useMutation({
    mutationFn: (id: string) => deleteTag(id),
    onSuccess: () => {
      setErrorMsg(null);
      invalidateAll();
    },
    onError: (err: unknown) => {
      setErrorMsg(
        err instanceof IpcError || err instanceof Error ? err.message : t("Cannot delete tag.")
      );
    },
  });

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={t("Categories & Tags")}
      description={t("Customize expense/income categories and analytical transaction tags.")}
      icon={tab === "categories" ? <FolderTree className="w-4 h-4" /> : <Tag className="w-4 h-4" />}
      size="xl"
    >
      <div className="space-y-4">
        <SegmentedControl
          ariaLabel={t("Taxonomy manager section")}
          value={tab}
          onChange={(next) => {
            setTab(next);
            setErrorMsg(null);
          }}
          options={[
            { value: "categories", label: t("Categories ({count})", { count: flatCategories.length }) },
            { value: "tags", label: t("Tags ({count})", { count: tags.length }) },
          ]}
          size="xs"
        />

        {errorMsg && <ErrorState message={errorMsg} />}

        {tab === "categories" ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!catName.trim()) return;
                createCatMutation.mutate();
              }}
              className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 p-3.5 rounded-[var(--radius-lg)] bg-[var(--surface-raised)] border border-[var(--border)]"
            >
              <TextInput
                compact
                type="text"
                placeholder={t("New category name...")}
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                required
                className="sm:col-span-2 bg-[var(--surface)]"
              />
              <SelectInput
                compact
                value={catKind}
                onChange={(e) => {
                  setCatKind(e.target.value as "income" | "expense");
                  setCatParentId("");
                }}
                className="bg-[var(--surface)]"
              >
                <option value="expense">{t("Expense")}</option>
                <option value="income">{t("Income")}</option>
              </SelectInput>
              <SelectInput
                compact
                value={catParentId}
                onChange={(e) => setCatParentId(e.target.value)}
                className="sm:col-span-2 bg-[var(--surface)]"
              >
                <option value="">{t("Top-level category")}</option>
                {topParents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {t("Under {name}", { name: p.name })}
                  </option>
                ))}
              </SelectInput>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={catColor}
                  onChange={(e) => setCatColor(e.target.value)}
                  className="w-8 h-8 rounded-[var(--radius-sm)] cursor-pointer border border-[var(--border)] bg-transparent p-0.5 shrink-0"
                  aria-label={t("Category color")}
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={createCatMutation.isPending || !catName.trim()}
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  className="flex-1"
                >
                  {t("Add")}
                </Button>
              </div>
            </form>

            <div className="space-y-2">
              {flatCategories.map((c) => {
                const isEditing = editingCat?.id === c.id;
                const sameKindOthers = flatCategories.filter(
                  (x) => x.kind === c.kind && x.id !== c.id
                );
                return (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: c.color || "#F0B90B" }}
                      />
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <TextInput
                            compact
                            value={editCatName}
                            onChange={(e) => setEditCatName(e.target.value)}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateCatMutation.mutate({ id: c.id, name: editCatName.trim() })
                            }
                            className="p-1 text-[var(--positive)] hover:bg-[var(--surface-raised)] rounded cursor-pointer"
                            title={t("Save")}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCat(null)}
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] rounded cursor-pointer"
                            title={t("Cancel")}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-medium text-[var(--text)] truncate">
                            {c.parent_id ? `↳ ${c.name}` : c.name}
                          </span>
                          <StatusBadge tone={c.kind === "income" ? "positive" : "neutral"}>
                            {c.kind === "income" ? t("income") : t("expense")}
                          </StatusBadge>
                          {c.is_system && <StatusBadge tone="neutral">{t("Built-in")}</StatusBadge>}
                        </div>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCat(c);
                            setEditCatName(c.name);
                          }}
                          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] cursor-pointer"
                          title={t("Rename category")}
                          aria-label={t("Rename {name}", { name: c.name })}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {!c.is_system && sameKindOthers.length > 0 && (
                          <div className="flex items-center gap-1">
                            <SelectInput
                              compact
                              value={reassignTarget[c.id] || sameKindOthers[0].id}
                              onChange={(e) =>
                                setReassignTarget((prev) => ({
                                  ...prev,
                                  [c.id]: e.target.value,
                                }))
                              }
                              className="max-w-[125px]"
                              title={t("Reassign existing transactions to...")}
                            >
                              {sameKindOthers.map((otherCat) => (
                                <option key={otherCat.id} value={otherCat.id}>
                                  → {otherCat.name}
                                </option>
                              ))}
                            </SelectInput>
                            <button
                              type="button"
                              onClick={() =>
                                archiveCatMutation.mutate({
                                  id: c.id,
                                  reassign: reassignTarget[c.id] || sameKindOthers[0].id,
                                })
                              }
                              className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--negative)] hover:bg-[var(--surface-raised)] cursor-pointer"
                              title={t("Archive & reassign transactions")}
                              aria-label={t("Archive {name}", { name: c.name })}
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!tagName.trim()) return;
                createTagMutation.mutate();
              }}
              className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 p-3.5 rounded-[var(--radius-lg)] bg-[var(--surface-raised)] border border-[var(--border)]"
            >
              <TextInput
                compact
                type="text"
                placeholder={t("New tag label (e.g. Work Travel, Tax Deductible)...")}
                value={tagName}
                onChange={(e) => setTagName(e.target.value)}
                required
                className="flex-1 bg-[var(--surface)]"
              />
              <input
                type="color"
                value={tagColor}
                onChange={(e) => setTagColor(e.target.value)}
                className="w-8 h-8 rounded-[var(--radius-sm)] cursor-pointer border border-[var(--border)] bg-transparent p-0.5 shrink-0"
                aria-label={t("Tag color")}
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={createTagMutation.isPending || !tagName.trim()}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                {t("Create Tag")}
              </Button>
            </form>

            {tags.length === 0 ? (
              <EmptyState
                title={t("No custom tags created yet")}
                description={t("Add a tag above or enter comma-separated tags while recording transactions.")}
                dashed
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {tags.map((tag) => {
                  const isEditing = editingTag?.id === tag.id;
                  return (
                    <div
                      key={tag.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: tag.color || "#F0B90B" }}
                        />
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <TextInput
                              compact
                              value={editTagName}
                              onChange={(e) => setEditTagName(e.target.value)}
                              className="w-28"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateTagMutation.mutate({ id: tag.id, name: editTagName.trim() })
                              }
                              className="p-1 text-[var(--positive)] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTag(null)}
                              className="p-1 text-[var(--text-muted)] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-[var(--text)] truncate">
                            #{tag.name}
                          </span>
                        )}
                      </div>
                      {!isEditing && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTag(tag);
                              setEditTagName(tag.name);
                            }}
                            className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] cursor-pointer"
                            title={t("Rename tag")}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {!tag.is_system && (
                            <button
                              type="button"
                              onClick={() => deleteTagMutation.mutate(tag.id)}
                              className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--negative)] hover:bg-[var(--surface-raised)] cursor-pointer"
                              title={t("Delete unused tag")}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </DialogShell>
  );
};
