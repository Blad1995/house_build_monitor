export type PaidStatus = "unpaid" | "partial" | "paid";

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
  lines: InvoiceLine[];
};