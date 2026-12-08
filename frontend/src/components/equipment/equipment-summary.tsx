import { formatCzk } from "@/lib/money";

export type EquipmentSummaryProps = {
  visibleCount: number;
  total: string | null;
  missingPriceCount: number;
};

export function EquipmentSummary({
  visibleCount,
  total,
  missingPriceCount,
}: EquipmentSummaryProps) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
      <span>
        <span className="text-muted-foreground">Visible items</span>{" "}
        <span className="font-medium tabular-nums">{visibleCount}</span>
      </span>
      {total !== null ? (
        <span>
          <span className="text-muted-foreground">Known prices total</span>{" "}
          <span className="font-medium tabular-nums">{formatCzk(total)}</span>
        </span>
      ) : null}
      <span>
        <span className="text-muted-foreground">Without price</span>{" "}
        <span className="font-medium tabular-nums">{missingPriceCount}</span>
      </span>
    </div>
  );
}