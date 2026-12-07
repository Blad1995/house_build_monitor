import type { Invoice } from "@/lib/invoices";
import { centsToAmount, compareAmounts, toCents } from "@/lib/money";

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

export function sortInvoices(invoices: Invoice[]): Invoice[] {
  return [...invoices].sort((a, b) => {
    const aDate = a.payment_date;
    const bDate = b.payment_date;

    if (aDate === null && bDate === null) {
      return b.id - a.id;
    }
    if (aDate === null) {
      return 1;
    }
    if (bDate === null) {
      return -1;
    }
    if (aDate !== bDate) {
      return bDate.localeCompare(aDate);
    }
    return b.id - a.id;
  });
}