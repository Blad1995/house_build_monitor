import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { EquipmentItem, EquipmentStatus } from "@/lib/equipment";
import {
  type EquipmentRoomGroup,
  sumKnownPrices,
} from "@/lib/equipment-view";
import { formatCzk } from "@/lib/money";

const STATUS_LABELS: Record<EquipmentStatus, string> = {
  idea: "Idea",
  shortlist: "Shortlist",
  favorite: "Favorite",
  bought: "Bought",
  rejected: "Rejected",
};

function StatusBadge({ status }: { status: EquipmentStatus }) {
  switch (status) {
    case "idea":
      return <Badge variant="outline">{STATUS_LABELS.idea}</Badge>;
    case "shortlist":
      return <Badge variant="secondary">{STATUS_LABELS.shortlist}</Badge>;
    case "favorite":
      return <Badge variant="default">{STATUS_LABELS.favorite}</Badge>;
    case "bought":
      return (
        <Badge variant="default" className="bg-emerald-600 text-white">
          {STATUS_LABELS.bought}
        </Badge>
      );
    case "rejected":
      return <Badge variant="destructive">{STATUS_LABELS.rejected}</Badge>;
  }
}

function EquipmentWebsite({ website }: { website: string }) {
  if (website.startsWith("http://") || website.startsWith("https://")) {
    return (
      <a
        href={website}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline-offset-4 hover:underline"
      >
        {website}
      </a>
    );
  }
  return <span>{website}</span>;
}

function EquipmentCard({ item }: { item: EquipmentItem }) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <CardTitle className="text-base">{item.name}</CardTitle>
          <StatusBadge status={item.status} />
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        <p>
          <span className="text-muted-foreground">Price </span>
          {item.price !== null ? (
            <span className="font-medium tabular-nums">
              {formatCzk(item.price)}
            </span>
          ) : (
            <span className="text-muted-foreground">No price</span>
          )}
        </p>
        {item.website !== null ? (
          <p>
            <span className="text-muted-foreground">Website </span>
            <EquipmentWebsite website={item.website} />
          </p>
        ) : null}
        {item.note !== null ? (
          <p>
            <span className="text-muted-foreground">Note </span>
            {item.note}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export type EquipmentRoomSectionProps = {
  group: EquipmentRoomGroup;
};

export function EquipmentRoomSection({ group }: EquipmentRoomSectionProps) {
  const roomItems = group.types.flatMap((typeGroup) => typeGroup.items);
  const { total } = sumKnownPrices(roomItems);
  const visibleCount = roomItems.length;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold tracking-tight">{group.room}</h2>
        <span className="text-sm text-muted-foreground">
          {visibleCount} {visibleCount === 1 ? "item" : "items"}
        </span>
        {total !== null ? (
          <span className="text-sm font-medium tabular-nums">
            {formatCzk(total)}
          </span>
        ) : null}
      </div>

      {group.types.map((typeGroup) => (
        <div key={typeGroup.itemType} className="flex flex-col gap-3">
          <CardDescription className="text-sm font-medium text-foreground">
            {typeGroup.itemType}
            <span className="ml-2 font-normal text-muted-foreground">
              ({typeGroup.items.length})
            </span>
          </CardDescription>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {typeGroup.items.map((item) => (
              <EquipmentCard key={item.id} item={item} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}