"use client";

import * as React from "react";
import { ChevronDownIcon, FilterXIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  EQUIPMENT_STATUSES,
  ROOMS,
  type EquipmentItem,
  type EquipmentStatus,
} from "@/lib/equipment";
import { countByStatus, type EquipmentFilters } from "@/lib/equipment-view";

const STATUS_LABELS: Record<EquipmentStatus, string> = {
  idea: "Idea",
  shortlist: "Shortlist",
  favorite: "Favorite",
  bought: "Bought",
  rejected: "Rejected",
};

function nextStatusSelection(
  previous: EquipmentStatus[],
  next: EquipmentStatus[],
): EquipmentStatus[] {
  const removed = previous.filter((status) => !next.includes(status));
  const added = next.filter((status) => !previous.includes(status));
  // A click on one of several selected statuses shows only that status.
  // The catalog on screen then changes to those rows.
  if (removed.length === 1 && added.length === 0 && previous.length > 1) {
    return removed;
  }
  return next;
}

function distinctItemTypes(items: EquipmentItem[]): string[] {
  const types = new Set<string>();
  for (const item of items) {
    if (item.item_type !== null) {
      types.add(item.item_type);
    }
  }
  return [...types].sort((a, b) => a.localeCompare(b, "cs"));
}

export type EquipmentFilterBarProps = {
  items: EquipmentItem[];
  filters: EquipmentFilters;
  nameDraft: string;
  filterActive: boolean;
  onNameDraftChange: (value: string) => void;
  onFiltersChange: (filters: EquipmentFilters) => void;
  onReset: () => void;
};

export function EquipmentFilterBar({
  items,
  filters,
  nameDraft,
  filterActive,
  onNameDraftChange,
  onFiltersChange,
  onReset,
}: EquipmentFilterBarProps) {
  const itemTypeOptions = React.useMemo(() => distinctItemTypes(items), [items]);
  const statusCounts = React.useMemo(
    () => countByStatus(items, filters),
    [items, filters],
  );

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Input
        className="w-full min-w-40 sm:max-w-xs"
        placeholder="Search by name…"
        value={nameDraft}
        onChange={(event) => onNameDraftChange(event.target.value)}
        aria-label="Filter by equipment name"
      />

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" className="min-w-32 justify-between">
              Rooms
              {filters.rooms.length > 0 ? (
                <Badge variant="secondary" className="ml-1">
                  {filters.rooms.length}
                </Badge>
              ) : null}
              <ChevronDownIcon data-icon="inline-end" />
            </Button>
          }
        />
        <DropdownMenuContent className="w-56" align="start">
          <DropdownMenuGroup>
            {ROOMS.map((room) => (
              <DropdownMenuCheckboxItem
                key={room}
                checked={filters.rooms.includes(room)}
                onCheckedChange={(checked) => {
                  onFiltersChange({
                    ...filters,
                    rooms: checked
                      ? [...filters.rooms, room]
                      : filters.rooms.filter((r) => r !== room),
                  });
                }}
              >
                {room}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" className="min-w-32 justify-between">
              Item types
              {filters.itemTypes.length > 0 ? (
                <Badge variant="secondary" className="ml-1">
                  {filters.itemTypes.length}
                </Badge>
              ) : null}
              <ChevronDownIcon data-icon="inline-end" />
            </Button>
          }
        />
        <DropdownMenuContent className="w-56" align="start">
          <DropdownMenuGroup>
            {itemTypeOptions.length === 0 ? (
              <DropdownMenuCheckboxItem disabled checked={false}>
                No item types
              </DropdownMenuCheckboxItem>
            ) : (
              itemTypeOptions.map((itemType) => (
                <DropdownMenuCheckboxItem
                  key={itemType}
                  checked={filters.itemTypes.includes(itemType)}
                  onCheckedChange={(checked) => {
                    onFiltersChange({
                      ...filters,
                      itemTypes: checked
                        ? [...filters.itemTypes, itemType]
                        : filters.itemTypes.filter((t) => t !== itemType),
                    });
                  }}
                >
                  {itemType}
                </DropdownMenuCheckboxItem>
              ))
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Separator orientation="vertical" className="hidden h-6 sm:block" />

      <ToggleGroup
        multiple
        variant="outline"
        size="sm"
        value={[...filters.statuses]}
        onValueChange={(values) =>
          onFiltersChange({
            ...filters,
            statuses: nextStatusSelection(
              filters.statuses,
              values as EquipmentStatus[],
            ),
          })
        }
        aria-label="Equipment status filter"
      >
        {EQUIPMENT_STATUSES.map((status) => (
          <ToggleGroupItem key={status} value={status}>
            {STATUS_LABELS[status]}
            <Badge variant="secondary" className="ml-1">
              {statusCounts[status]}
            </Badge>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {filterActive ? (
        <Button variant="ghost" size="sm" onClick={onReset}>
          <FilterXIcon data-icon="inline-start" />
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}