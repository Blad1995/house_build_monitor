import { apiDelete, apiGet, apiSend } from "@/lib/api";
import { compareByLocale } from "@/lib/locale";
import {
  compareAmounts,
  formatMoneyForInput,
  parseMoneyInput,
} from "@/lib/money";

export type BudgetItemLink = {
  id: number;
  budget_item_id: number;
  invoice_id: number;
  invoice_line_id: number | null;
  invoice_name: string;
  line_label: string | null;
  net: string;
  vat_rate_percent: string;
  gross: string;
};

export type BudgetItem = {
  id: number;
  name: string;
  category: string;
  note: string | null;
  planned_price: string;
  real_price: string | null;
  links: BudgetItemLink[];
};

export type BudgetItemList = {
  items: BudgetItem[];
  total_planned: string;
  total_real: string;
};

export type NewBudgetItemBody = {
  name: string;
  category: string;
  note: string | null;
  planned_price: string;
};

export type BudgetItemPatch = Partial<NewBudgetItemBody>;

export type NewBudgetItemLinkBody = {
  invoice_id: number;
  invoice_line_id?: number | null;
};

export const BUDGET_CATEGORY_SEEDS = [
  "Projekt a povolení",
  "Zemní práce",
  "Základová deska",
  "Svislé konstrukce",
  "Vodorovné konstrukce",
  "Střecha",
  "Okna a dveře",
  "Fasáda a zateplení",
  "Příčky, omítky, podlahy",
  "Vytápění",
  "Zdravotní technika",
  "Elektroinstalace",
  "Vzduchotechnika",
  "Koupelny a kuchyň",
  "Venkovní úpravy",
  "Rezerva",
] as const;

export type BudgetFormDraft = {
  name: string;
  category: string;
  note: string;
  planned_price: string;
};

export type BudgetFormField = keyof BudgetFormDraft;

export const BUDGET_FORM_FOCUS_ORDER: BudgetFormField[] = [
  "name",
  "category",
  "planned_price",
  "note",
];

const BUDGET_FIELD_ELEMENT_ID: Record<BudgetFormField, string> = {
  name: "budget-name",
  category: "budget-category",
  planned_price: "budget-planned",
  note: "budget-note",
};

export type BudgetSpendComparison = "over" | "under";

function optionalNote(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function emptyBudgetDraft(): BudgetFormDraft {
  return {
    name: "",
    category: "",
    note: "",
    planned_price: "",
  };
}

export function budgetDraftFromItem(item: BudgetItem): BudgetFormDraft {
  return {
    name: item.name,
    category: item.category,
    note: item.note ?? "",
    planned_price: formatMoneyForInput(item.planned_price),
  };
}

export function distinctCategoriesFromItems(items: BudgetItem[]): string[] {
  const seen = new Set<string>();
  for (const item of items) {
    const category = item.category.trim();
    if (category !== "") {
      seen.add(category);
    }
  }
  return [...seen].sort((a, b) => compareByLocale(a, b));
}

export function categorySuggestions(items: BudgetItem[]): string[] {
  const merged = new Set<string>(BUDGET_CATEGORY_SEEDS);
  for (const category of distinctCategoriesFromItems(items)) {
    merged.add(category);
  }
  return [...merged].sort((a, b) => compareByLocale(a, b));
}

export function linkedInvoiceNames(item: BudgetItem): string {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const link of item.links) {
    if (!seen.has(link.invoice_name)) {
      seen.add(link.invoice_name);
      names.push(link.invoice_name);
    }
  }
  return names.join(", ");
}

export function budgetItemHasLinks(item: BudgetItem): boolean {
  return item.links.length > 0;
}

export function anyBudgetItemHasLinks(items: BudgetItem[]): boolean {
  return items.some(budgetItemHasLinks);
}

export function budgetSpendComparison(
  item: BudgetItem,
): BudgetSpendComparison | null {
  if (item.real_price === null) {
    return null;
  }
  const compared = compareAmounts(item.real_price, item.planned_price);
  if (compared > 0) {
    return "over";
  }
  if (compared < 0) {
    return "under";
  }
  return null;
}

export function focusFirstBudgetFieldError(
  errors: Partial<Record<BudgetFormField, string>>,
): void {
  for (const field of BUDGET_FORM_FOCUS_ORDER) {
    if (errors[field] !== undefined) {
      document.getElementById(BUDGET_FIELD_ELEMENT_ID[field])?.focus();
      return;
    }
  }
}

export function validateBudgetDraft(
  draft: BudgetFormDraft,
): Partial<Record<BudgetFormField, string>> {
  const errors: Partial<Record<BudgetFormField, string>> = {};
  const name = draft.name.trim();
  const category = draft.category.trim();

  if (name === "") {
    errors.name = "Name is required.";
  } else if (name.length > 200) {
    errors.name = "Name must be at most 200 characters.";
  }

  if (category === "") {
    errors.category = "Category is required.";
  } else if (category.length > 200) {
    errors.category = "Category must be at most 200 characters.";
  }

  const planned = draft.planned_price.trim();
  if (planned === "") {
    errors.planned_price = "Planned price is required.";
  } else if (parseMoneyInput(planned) === null) {
    errors.planned_price = "Enter a valid amount.";
  }

  if (draft.note.trim().length > 2000) {
    errors.note = "Note must be at most 2000 characters.";
  }

  return errors;
}

export function buildNewBudgetItemBody(
  draft: BudgetFormDraft,
): NewBudgetItemBody {
  return {
    name: draft.name.trim(),
    category: draft.category.trim(),
    note: optionalNote(draft.note),
    planned_price:
      parseMoneyInput(draft.planned_price.trim()) ?? draft.planned_price.trim(),
  };
}

export function buildBudgetItemPatch(
  original: BudgetItem,
  draft: BudgetFormDraft,
): BudgetItemPatch {
  const body = buildNewBudgetItemBody(draft);
  const patch: BudgetItemPatch = {};
  if (body.name !== original.name) {
    patch.name = body.name;
  }
  if (body.category !== original.category) {
    patch.category = body.category;
  }
  if (body.note !== original.note) {
    patch.note = body.note;
  }
  if (body.planned_price !== original.planned_price) {
    patch.planned_price = body.planned_price;
  }
  return patch;
}

export async function listBudgetItems(): Promise<BudgetItemList> {
  return apiGet<BudgetItemList>("/budget/items");
}

export async function createBudgetItem(
  body: NewBudgetItemBody,
): Promise<BudgetItem> {
  return apiSend<BudgetItem>("POST", "/budget/items", body);
}

export async function updateBudgetItem(
  itemId: number,
  body: BudgetItemPatch,
): Promise<BudgetItem> {
  return apiSend<BudgetItem>("PATCH", `/budget/items/${itemId}`, body);
}

export async function deleteBudgetItem(itemId: number): Promise<void> {
  await apiDelete(`/budget/items/${itemId}`);
}

export async function linkBudgetItem(
  itemId: number,
  body: NewBudgetItemLinkBody,
): Promise<BudgetItem> {
  return apiSend<BudgetItem>("POST", `/budget/items/${itemId}/links`, body);
}

export async function unlinkBudgetItem(
  itemId: number,
  linkId: number,
): Promise<BudgetItem> {
  const item = await apiDelete<BudgetItem>(
    `/budget/items/${itemId}/links/${linkId}`,
  );
  if (item === undefined) {
    throw new Error("Unlink did not return budget item.");
  }
  return item;
}
