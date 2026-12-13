"use client";

import { useParams } from "next/navigation";

import { MortgageDetailView } from "@/components/mortgages/mortgage-detail";

function routeId(param: string | string[] | undefined): string {
  if (typeof param === "string") {
    return param;
  }
  if (Array.isArray(param)) {
    return param[0] ?? "";
  }
  return "";
}

export default function MortgageDetailPage() {
  const params = useParams();
  return <MortgageDetailView mortgageId={routeId(params.id)} />;
}
