import type { PaidStatus } from "@/lib/invoices";

export type MortgageFilter = "all" | "yes" | "no";

export type InvoiceFilters = {
  name: string;
  selectedCategories: string[];
  mortgage: MortgageFilter;
  selectedPaidStatuses: PaidStatus[];
  paymentDateFrom: string;
  paymentDateTo: string;
  supplierId: number | null;
};

export const EMPTY_FILTERS: InvoiceFilters = {
  name: "",
  selectedCategories: [],
  mortgage: "all",
  selectedPaidStatuses: [],
  paymentDateFrom: "",
  paymentDateTo: "",
  supplierId: null,
};

export const NAME_FILTER_DEBOUNCE_MS = 300;

export const PAID_STATUS_OPTIONS: { value: PaidStatus; label: string }[] = [
  { value: "unpaid", label: "Unpaid" },
  { value: "partial", label: "Partial" },
  { value: "paid", label: "Paid" },
];

export function buildSearchParams(filters: InvoiceFilters): string {
  const params = new URLSearchParams();
  const name = filters.name.trim();
  if (name) {
    params.set("name", name);
  }
  for (const category of filters.selectedCategories) {
    params.append("category", category);
  }
  if (filters.mortgage === "yes") {
    params.set("mortgage_can_cover", "true");
  } else if (filters.mortgage === "no") {
    params.set("mortgage_can_cover", "false");
  }
  for (const status of filters.selectedPaidStatuses) {
    params.append("paid_status", status);
  }
  if (filters.paymentDateFrom) {
    params.set("payment_date_from", filters.paymentDateFrom);
  }
  if (filters.paymentDateTo) {
    params.set("payment_date_to", filters.paymentDateTo);
  }
  if (filters.supplierId !== null) {
    params.set("supplier_id", String(filters.supplierId));
  }
  return params.toString();
}

export function hasActiveFilter(
  filters: InvoiceFilters,
  nameOverride?: string,
): boolean {
  const name = (nameOverride ?? filters.name).trim();
  return (
    name !== "" ||
    filters.selectedCategories.length > 0 ||
    filters.mortgage !== "all" ||
    filters.selectedPaidStatuses.length > 0 ||
    filters.paymentDateFrom !== "" ||
    filters.paymentDateTo !== "" ||
    filters.supplierId !== null
  );
}
