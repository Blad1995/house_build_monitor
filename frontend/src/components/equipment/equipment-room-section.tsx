import { Trash2Icon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import {
  STATUS_LABELS,
  type EquipmentItem,
  type EquipmentStatus,
} from "@/lib/equipment";
import { type EquipmentRoomGroup, sumKnownPrices } from "@/lib/equipment-view";
import { formatCzk } from "@/lib/money";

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
        <Badge variant="default" className="bg-success text-success-foreground">
          {STATUS_LABELS.bought}
        </Badge>
      );
    case "rejected":
      return <Badge variant="destructive">{STATUS_LABELS.rejected}</Badge>;
  }
}

function websiteDomain(website: string): string {
  try {
    const hostname = new URL(website).hostname;
    return hostname.startsWith("www.") ? hostname.slice(4) : hostname;
  } catch {
    return website;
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
        {websiteDomain(website)}
      </a>
    );
  }
  return <span>{website}</span>;
}

type EquipmentCardProps = {
  item: EquipmentItem;
  onEdit: (item: EquipmentItem) => void;
  onDelete: (item: EquipmentItem) => void;
};

function EquipmentCard({ item, onEdit, onDelete }: EquipmentCardProps) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <div className="flex w-full min-w-0 items-start gap-2">
          <Button
            type="button"
            variant="link"
            className="h-auto min-w-0 flex-1 shrink justify-start whitespace-normal p-0 text-left text-base font-semibold"
            onClick={() => onEdit(item)}
          >
            {item.name}
          </Button>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${item.name}`}
              onClick={() => onDelete(item)}
            >
              <Trash2Icon />
            </Button>
            <StatusBadge status={item.status} />
          </div>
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
  onEdit: (item: EquipmentItem) => void;
  onDelete: (item: EquipmentItem) => void;
  isExiting?: (id: number) => boolean;
};

export function EquipmentRoomSection({
  group,
  onEdit,
  onDelete,
  isExiting,
}: EquipmentRoomSectionProps) {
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
              <div
                key={item.id}
                className={
                  isExiting?.(item.id) === true ? "card-exit" : "card-slot"
                }
              >
                <EquipmentCard
                  item={item}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
