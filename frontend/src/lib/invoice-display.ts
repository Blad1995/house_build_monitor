import { formatIsoDate } from "@/lib/locale";
import type { PaidStatus } from "@/lib/invoices";

export function formatPaymentDate(date: string | null): string {
  if (date === null) {
    return "No date";
  }
  return formatIsoDate(date);
}

export function paidStatusLabel(status: PaidStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}
