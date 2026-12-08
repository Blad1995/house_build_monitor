import { format } from "date-fns";
import { cs } from "date-fns/locale";
import type { DateRange } from "react-day-picker";

import type { PaidStatus } from "@/lib/invoices";

export type MortgageFilter = "all" | "yes" | "no";
export type PaidStatusFilter = "all" | PaidStatus;

export type InvoiceFilters = {
  name: string;
  selectedCategories: string[];
  mortgage: MortgageFilter;
  paidStatus: PaidStatusFilter;
  paymentDateFrom: string;
  paymentDateTo: string;
};

export const EMPTY_FILTERS: InvoiceFilters = {
  name: "",
  selectedCategories: [],
  mortgage: "all",
  paidStatus: "all",
  paymentDateFrom: "",
  paymentDateTo: "",
};

export const NAME_FILTER_DEBOUNCE_MS = 300;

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
  if (filters.paidStatus !== "all") {
    params.set("paid_status", filters.paidStatus);
  }
  if (filters.paymentDateFrom) {
    params.set("payment_date_from", filters.paymentDateFrom);
  }
  if (filters.paymentDateTo) {
    params.set("payment_date_to", filters.paymentDateTo);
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
    filters.paidStatus !== "all" ||
    filters.paymentDateFrom !== "" ||
    filters.paymentDateTo !== ""
  );
}

export function parseDateRange(filters: InvoiceFilters): DateRange | undefined {
  const from = filters.paymentDateFrom
    ? new Date(`${filters.paymentDateFrom}T12:00:00`)
    : undefined;
  const to = filters.paymentDateTo
    ? new Date(`${filters.paymentDateTo}T12:00:00`)
    : undefined;
  if (!from && !to) {
    return undefined;
  }
  return { from, to };
}

export function dateRangeToFilterStrings(range: DateRange | undefined): {
  paymentDateFrom: string;
  paymentDateTo: string;
} {
  return {
    paymentDateFrom: range?.from ? format(range.from, "yyyy-MM-dd") : "",
    paymentDateTo: range?.to ? format(range.to, "yyyy-MM-dd") : "",
  };
}

export function formatDateRangeLabel(filters: InvoiceFilters): string {
  if (filters.paymentDateFrom && filters.paymentDateTo) {
    const from = new Date(`${filters.paymentDateFrom}T12:00:00`);
    const to = new Date(`${filters.paymentDateTo}T12:00:00`);
    return `${format(from, "d. M. yyyy", { locale: cs })} – ${format(to, "d. M. yyyy", { locale: cs })}`;
  }
  if (filters.paymentDateFrom) {
    const from = new Date(`${filters.paymentDateFrom}T12:00:00`);
    return format(from, "d. M. yyyy", { locale: cs });
  }
  return "Payment dates";
}