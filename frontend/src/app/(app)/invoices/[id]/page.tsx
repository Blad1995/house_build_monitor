"use client";

import { useParams } from "next/navigation";

import { InvoiceDetail } from "@/components/invoices/invoice-detail";

function routeId(param: string | string[] | undefined): string {
  if (typeof param === "string") {
    return param;
  }
  if (Array.isArray(param)) {
    return param[0] ?? "";
  }
  return "";
}

export default function InvoiceDetailPage() {
  const params = useParams();
  return <InvoiceDetail invoiceId={routeId(params.id)} />;
}
