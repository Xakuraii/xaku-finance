import { ipcInvoke } from "@/lib/ipc/client";

export interface CategoryItem {
  id: string;
  name: string;
  kind: "income" | "expense";
  parent_id?: string | null;
  icon?: string | null;
  color?: string | null;
  is_system?: boolean;
  sort_order?: number;
  is_archived?: boolean;
  children?: CategoryItem[];
}

export async function fetchCategories(
  includeArchived: boolean | unknown = false,
  kind?: "income" | "expense"
): Promise<CategoryItem[]> {
  return ipcInvoke<CategoryItem[]>("list_categories", {
    includeArchived: typeof includeArchived === "boolean" ? includeArchived : false,
    kind: typeof kind === "string" ? kind : null,
  });
}

export interface TagItem {
  id: string;
  name: string;
  color?: string | null;
  is_system: boolean;
  created_at: string;
}

export async function createCategory(input: {
  name: string;
  kind: "income" | "expense";
  parent_id?: string | null;
  icon?: string | null;
  color?: string | null;
}): Promise<CategoryItem> {
  return ipcInvoke<CategoryItem>("create_category", { input });
}

export async function updateCategory(
  categoryId: string,
  input: { name?: string; icon?: string | null; color?: string | null; sort_order?: number }
): Promise<CategoryItem> {
  return ipcInvoke<CategoryItem>("update_category", { categoryId, input });
}

export async function archiveCategory(
  categoryId: string,
  reassignToCategoryId?: string
): Promise<CategoryItem> {
  return ipcInvoke<CategoryItem>("archive_category", {
    categoryId,
    reassignToCategoryId: reassignToCategoryId ?? null,
  });
}

export async function fetchTags(): Promise<TagItem[]> {
  return ipcInvoke<TagItem[]>("list_tags");
}

export async function createTag(input: { name: string; color?: string | null }): Promise<TagItem> {
  return ipcInvoke<TagItem>("create_tag", { input });
}

export async function updateTag(
  tagId: string,
  input: { name?: string; color?: string | null }
): Promise<TagItem> {
  return ipcInvoke<TagItem>("update_tag", { tagId, input });
}

export async function deleteTag(tagId: string): Promise<void> {
  return ipcInvoke<void>("delete_tag", { tagId });
}
