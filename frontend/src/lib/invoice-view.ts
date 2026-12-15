import { compareByLocale } from "@/lib/locale";
import type { Invoice, PaidStatus } from "@/lib/invoices";
import {
  centsToAmount,
  compareAmounts,
  subtractAmounts,
  toCents,
} from "@/lib/money";

export type CategoryGross = {
  category: string;
  gross: string;
};

export type MonthGross = {
  month: string;
  gross: string;
};

export type DashboardSummary = {
  count: number;
  gross: string;
  paid: string;
  remaining: string;
  mortgageGross: string;
  byCategory: CategoryGross[];
  byMonth: MonthGross[];
  undatedCount: number;
};

export function summarizeInvoices(invoices: Invoice[]): DashboardSummary {
  let grossCents = BigInt(0);
  let paidCents = BigInt(0);
  let remainingCents = BigInt(0);
  let mortgageGrossCents = BigInt(0);
  let undatedCount = 0;

  const categoryCents = new Map<string, bigint>();
  const monthCents = new Map<string, bigint>();

  for (const invoice of invoices) {
    const invoiceGross = toCents(invoice.price_with_vat);
    const invoicePaid = toCents(invoice.paid_amount);
    const invoiceRemaining = invoiceGross - invoicePaid;

    grossCents += invoiceGross;
    paidCents += invoicePaid;
    remainingCents += invoiceRemaining;

    if (invoice.mortgage_can_cover) {
      mortgageGrossCents += invoiceGross;
    }

    const prevCategory = categoryCents.get(invoice.category) ?? BigInt(0);
    categoryCents.set(invoice.category, prevCategory + invoiceGross);

    if (invoice.payment_date === null) {
      undatedCount += 1;
    } else {
      const month = invoice.payment_date.slice(0, 7);
      const prevMonth = monthCents.get(month) ?? BigInt(0);
      monthCents.set(month, prevMonth + invoiceGross);
    }
  }

  const byCategory: CategoryGross[] = [...categoryCents.entries()]
    .map(([category, cents]) => ({
      category,
      gross: centsToAmount(cents),
    }))
    .sort((a, b) => compareAmounts(b.gross, a.gross));

  const byMonth: MonthGross[] = [...monthCents.entries()]
    .map(([month, cents]) => ({
      month,
      gross: centsToAmount(cents),
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  return {
    count: invoices.length,
    gross: centsToAmount(grossCents),
    paid: centsToAmount(paidCents),
    remaining: centsToAmount(remainingCents),
    mortgageGross: centsToAmount(mortgageGrossCents),
    byCategory,
    byMonth,
    undatedCount,
  };
}

export type InvoiceSortKey =
  | "name"
  | "category"
  | "payment_date"
  | "gross"
  | "paid"
  | "remaining"
  | "paid_status"
  | "mortgage";

export type InvoiceSortDirection = "asc" | "desc";

export type InvoiceSort = {
  key: InvoiceSortKey;
  direction: InvoiceSortDirection;
};

const PAID_STATUS_RANK: Record<PaidStatus, number> = {
  unpaid: 0,
  partial: 1,
  paid: 2,
};

function compareText(a: string, b: string): number {
  return compareByLocale(a, b);
}

function comparePaymentDates(
  a: string | null,
  b: string | null,
  direction: InvoiceSortDirection,
): number {
  if (a === null && b === null) {
    return 0;
  }
  if (a === null) {
    return 1;
  }
  if (b === null) {
    return -1;
  }
  const factor = direction === "asc" ? 1 : -1;
  return a.localeCompare(b) * factor;
}

function compareInvoices(a: Invoice, b: Invoice, sort: InvoiceSort): number {
  if (sort.key === "payment_date") {
    return comparePaymentDates(a.payment_date, b.payment_date, sort.direction);
  }

  const factor = sort.direction === "asc" ? 1 : -1;
  switch (sort.key) {
    case "name":
      return compareText(a.name, b.name) * factor;
    case "category":
      return compareText(a.category, b.category) * factor;
    case "gross":
      return compareAmounts(a.price_with_vat, b.price_with_vat) * factor;
    case "paid":
      return compareAmounts(a.paid_amount, b.paid_amount) * factor;
    case "remaining":
      return (
        compareAmounts(
          subtractAmounts(a.price_with_vat, a.paid_amount),
          subtractAmounts(b.price_with_vat, b.paid_amount),
        ) * factor
      );
    case "paid_status":
      return (
        (PAID_STATUS_RANK[a.paid_status] - PAID_STATUS_RANK[b.paid_status]) *
        factor
      );
    case "mortgage":
      return (
        (Number(a.mortgage_can_cover) - Number(b.mortgage_can_cover)) * factor
      );
  }
}

export function sortInvoices(
  invoices: Invoice[],
  sort: InvoiceSort = { key: "payment_date", direction: "desc" },
): Invoice[] {
  return [...invoices].sort((a, b) => {
    const result = compareInvoices(a, b, sort);
    if (result !== 0) {
      return result;
    }
    return b.id - a.id;
  });
}
