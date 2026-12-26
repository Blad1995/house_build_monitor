"use client";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronsUpDownIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { TableHead } from "@/components/ui/table";
import type { InvoiceSort, InvoiceSortKey } from "@/lib/invoice-view";
import { cn } from "@/lib/utils";

export function SortableHead({
  label,
  sortKey,
  sort,
  onSort,
  align = "left",
  className,
}: {
  label: string;
  sortKey: InvoiceSortKey;
  sort: InvoiceSort;
  onSort: (key: InvoiceSortKey) => void;
  align?: "left" | "right";
  className?: string;
}) {
  const active = sort.key === sortKey;
  const Icon = !active
    ? ChevronsUpDownIcon
    : sort.direction === "asc"
      ? ArrowUpIcon
      : ArrowDownIcon;
  const directionLabel = active
    ? sort.direction === "asc"
      ? "ascending"
      : "descending"
    : "not sorted";

  return (
    <TableHead className={className}>
      <div className={cn("flex", align === "right" && "justify-end")}>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Sort by ${label}, ${directionLabel}`}
          onClick={() => onSort(sortKey)}
        >
          {label}
          <Icon data-icon="inline-end" />
        </Button>
      </div>
    </TableHead>
  );
}