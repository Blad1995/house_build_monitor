export type PaidStatus = "unpaid" | "partial" | "paid";

export type Supplier = {
  id: number;
  name: string;
  email: string;
  telephone: string | null;
  website: string | null;
  bank_account_number: string;
};

export type NewSupplierBody = {
  name: string;
  email: string;
  telephone: string | null;
  website?: string | null;
  bank_account_number: string;
};

export type SupplierPatch = {
  name?: string;
  email?: string;
  telephone?: string | null;
  website?: string | null;
  bank_account_number?: string;
};

export type InvoiceLine = {
  id: number;
  invoice_id: number;
  label: string;
  price_without_vat: string;
};

export type Invoice = {
  id: number;
  name: string;
  category: string;
  note: string | null;
  price_without_vat: string;
  price_with_vat: string;
  vat_rate_percent: string;
  paid_amount: string;
  mortgage_can_cover: boolean;
  payment_date: string | null;
  paid_status: PaidStatus;
  supplier: Supplier | null;
  lines: InvoiceLine[];
};

export type NewInvoiceBody = {
  name: string;
  category: string;
  note: string | null;
  vat_rate_percent: string;
  paid_amount: string;
  mortgage_can_cover: boolean;
  payment_date: string | null;
  supplier_id: number | null;
  price_without_vat: string;
};

export type InvoicePatch = {
  name?: string;
  category?: string;
  note?: string | null;
  price_without_vat?: string;
  vat_rate_percent?: string;
  paid_amount?: string;
  mortgage_can_cover?: boolean;
  payment_date?: string | null;
  supplier_id?: number | null;
};

export type NewInvoiceLineBody = {
  label: string;
  price_without_vat: string;
};

export type InvoiceLinePatch = {
  label?: string;
  price_without_vat?: string;
};

const INVOICE_LIST_MONEY_FIELDS = [
  "price_without_vat",
  "price_with_vat",
  "vat_rate_percent",
  "paid_amount",
] as const;

/** Type guard for GET /invoices JSON (ignores extra fields such as supplier). */
export function isInvoiceList(data: unknown): data is Invoice[] {
  if (!Array.isArray(data)) {
    return false;
  }
  for (const row of data) {
    if (typeof row !== "object" || row === null) {
      return false;
    }
    const record = row as Record<string, unknown>;
    for (const field of INVOICE_LIST_MONEY_FIELDS) {
      if (typeof record[field] !== "string") {
        return false;
      }
    }
  }
  return true;
}