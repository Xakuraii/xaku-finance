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

export async function createCategory(input: {
  name: string;
  kind: "income" | "expense";
  parent_id?: string | null;
  icon?: string | null;
  color?: string | null;
}): Promise<CategoryItem> {
  return ipcInvoke<CategoryItem>("create_category", { input });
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
