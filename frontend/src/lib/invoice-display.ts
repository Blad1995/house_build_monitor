import type { PaidStatus } from "@/lib/invoices";

export function formatPaymentDate(date: string | null): string {
  if (date === null) {
    return "No date";
  }
  return new Date(`${date}T12:00:00`).toLocaleDateString("cs-CZ");
}

export function paidStatusLabel(status: PaidStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}