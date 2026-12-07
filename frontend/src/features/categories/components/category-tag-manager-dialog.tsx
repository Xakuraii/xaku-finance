import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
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
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"categories" | "tags">(initialTab);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Category form state
  const [catName, setCatName] = useState("");
  const [catKind, setCatKind] = useState<"income" | "expense">("expense");
  const [catParentId, setCatParentId] = useState("");
  const [catColor, setCatColor] = useState("#F0B90B");
  const [editingCat, setEditingCat] = useState<CategoryItem | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [reassignTarget, setReassignTarget] = useState<Record<string, string>>({});

  // Tag form state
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
  const topParents = categories.filter((c) => c.kind === catKind && !c.parent_id && !c.is_archived);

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
      setErrorMsg(err instanceof IpcError || err instanceof Error ? err.message : "Failed to add category.");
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
      setErrorMsg(err instanceof IpcError || err instanceof Error ? err.message : "Failed to update category.");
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
      setErrorMsg(err instanceof IpcError || err instanceof Error ? err.message : "Failed to archive category.");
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
      setErrorMsg(err instanceof IpcError || err instanceof Error ? err.message : "Failed to add tag.");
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
      setErrorMsg(err instanceof IpcError || err instanceof Error ? err.message : "Failed to update tag.");
    },
  });

  const deleteTagMutation = useMutation({
    mutationFn: (id: string) => deleteTag(id),
    onSuccess: () => {
      setErrorMsg(null);
      invalidateAll();
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof IpcError || err instanceof Error ? err.message : "Cannot delete tag.");
    },
  });

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl z-50 text-main overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-[var(--accent)]/12 border border-[var(--accent)]/30 text-[var(--accent-text)]">
                {tab === "categories" ? <FolderTree className="w-4 h-4" /> : <Tag className="w-4 h-4" />}
              </div>
              <div>
                <Dialog.Title className="text-base font-bold text-main">
                  Categories &amp; Tags
                </Dialog.Title>
                <p className="text-xs text-muted">
                  Customize expense/income categories and cross-cutting analytical tags.
                </p>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="p-1.5 rounded-lg text-muted hover:text-main hover:bg-[var(--surface-raised)] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="px-6 pt-3 flex items-center gap-2 border-b border-[var(--border)] bg-[var(--surface-raised)]/40">
            <button
              type="button"
              onClick={() => {
                setTab("categories");
                setErrorMsg(null);
              }}
              className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                tab === "categories"
                  ? "border-[var(--accent)] text-[var(--accent-text)]"
                  : "border-transparent text-muted hover:text-main"
              }`}
            >
              Categories ({flatCategories.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("tags");
                setErrorMsg(null);
              }}
              className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                tab === "tags"
                  ? "border-[var(--accent)] text-[var(--accent-text)]"
                  : "border-transparent text-muted hover:text-main"
              }`}
            >
              Tags ({tags.length})
            </button>
          </div>

          <div className="p-6 overflow-y-auto space-y-5 flex-1">
            {errorMsg && (
              <div className="p-3 rounded-lg bg-[var(--negative-bg)] border border-[var(--negative-border)] text-xs text-[var(--negative)]">
                {errorMsg}
              </div>
            )}

            {tab === "categories" ? (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!catName.trim()) return;
                    createCatMutation.mutate();
                  }}
                  className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 p-3.5 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)]"
                >
                  <input
                    type="text"
                    placeholder="New category name..."
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    required
                    className="sm:col-span-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-main focus:border-[var(--accent)] focus:outline-none"
                  />
                  <select
                    value={catKind}
                    onChange={(e) => {
                      setCatKind(e.target.value as "income" | "expense");
                      setCatParentId("");
                    }}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-main focus:outline-none"
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>
                  <select
                    value={catParentId}
                    onChange={(e) => setCatParentId(e.target.value)}
                    className="sm:col-span-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-main focus:outline-none"
                  >
                    <option value="">Top-level category</option>
                    {topParents.map((p) => (
                      <option key={p.id} value={p.id}>
                        Under {p.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={catColor}
                      onChange={(e) => setCatColor(e.target.value)}
                      className="w-8 h-8 rounded cursor-pointer border border-[var(--border)] bg-transparent p-0.5 shrink-0"
                      aria-label="Category color"
                    />
                    <button
                      type="submit"
                      disabled={createCatMutation.isPending || !catName.trim()}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-gold text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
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
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: c.color || "#F0B90B" }}
                          />
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editCatName}
                                onChange={(e) => setEditCatName(e.target.value)}
                                className="rounded border border-[var(--accent)] bg-[var(--surface-raised)] px-2 py-0.5 text-xs text-main focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateCatMutation.mutate({ id: c.id, name: editCatName.trim() })
                                }
                                className="p-1 text-positive hover:bg-[var(--surface-raised)] rounded cursor-pointer"
                                title="Save"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCat(null)}
                                className="p-1 text-muted hover:text-main rounded cursor-pointer"
                                title="Cancel"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-medium text-main truncate">
                                {c.parent_id ? `↳ ${c.name}` : c.name}
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded uppercase font-semibold ${
                                  c.kind === "income"
                                    ? "bg-[var(--positive-bg)] text-[var(--positive)]"
                                    : "bg-[var(--surface-raised)] text-muted"
                                }`}
                              >
                                {c.kind}
                              </span>
                              {c.is_system && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--border)] text-faint">
                                  Built-in
                                </span>
                              )}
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
                              className="p-1.5 rounded-lg text-muted hover:text-main hover:bg-[var(--surface-raised)] cursor-pointer"
                              title="Rename category"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {!c.is_system && sameKindOthers.length > 0 && (
                              <div className="flex items-center gap-1">
                                <select
                                  value={reassignTarget[c.id] || sameKindOthers[0].id}
                                  onChange={(e) =>
                                    setReassignTarget((prev) => ({ ...prev, [c.id]: e.target.value }))
                                  }
                                  className="max-w-[120px] rounded border border-[var(--border)] bg-[var(--surface-raised)] px-1.5 py-1 text-[10px] text-muted"
                                  title="Reassign existing transactions to..."
                                >
                                  {sameKindOthers.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      → {t.name}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    archiveCatMutation.mutate({
                                      id: c.id,
                                      reassign: reassignTarget[c.id] || sameKindOthers[0].id,
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-muted hover:text-negative hover:bg-[var(--surface-raised)] cursor-pointer"
                                  title="Archive & reassign transactions"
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
              </>
            ) : (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!tagName.trim()) return;
                    createTagMutation.mutate();
                  }}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 p-3.5 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)]"
                >
                  <input
                    type="text"
                    placeholder="New tag label (e.g. Work Travel, Tax Deductible)..."
                    value={tagName}
                    onChange={(e) => setTagName(e.target.value)}
                    required
                    className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-main focus:border-[var(--accent)] focus:outline-none"
                  />
                  <input
                    type="color"
                    value={tagColor}
                    onChange={(e) => setTagColor(e.target.value)}
                    className="w-8 h-8 rounded cursor-pointer border border-[var(--border)] bg-transparent p-0.5 shrink-0"
                    aria-label="Tag color"
                  />
                  <button
                    type="submit"
                    disabled={createTagMutation.isPending || !tagName.trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gold text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Tag
                  </button>
                </form>

                {tags.length === 0 ? (
                  <div className="py-10 text-center text-xs text-muted border border-dashed border-[var(--border)] rounded-xl">
                    No custom tags created yet. Add one above or enter tags while recording transactions.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {tags.map((t) => {
                      const isEditing = editingTag?.id === t.id;
                      return (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: t.color || "#F0B90B" }}
                            />
                            {isEditing ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={editTagName}
                                  onChange={(e) => setEditTagName(e.target.value)}
                                  className="w-28 rounded border border-[var(--accent)] bg-[var(--surface-raised)] px-2 py-0.5 text-xs text-main focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateTagMutation.mutate({ id: t.id, name: editTagName.trim() })
                                  }
                                  className="p-1 text-positive cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingTag(null)}
                                  className="p-1 text-muted cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs font-medium text-main truncate">#{t.name}</span>
                            )}
                          </div>
                          {!isEditing && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTag(t);
                                  setEditTagName(t.name);
                                }}
                                className="p-1.5 rounded text-muted hover:text-main hover:bg-[var(--surface-raised)] cursor-pointer"
                                title="Rename tag"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {!t.is_system && (
                                <button
                                  type="button"
                                  onClick={() => deleteTagMutation.mutate(t.id)}
                                  className="p-1.5 rounded text-muted hover:text-negative hover:bg-[var(--surface-raised)] cursor-pointer"
                                  title="Delete unused tag"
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
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
