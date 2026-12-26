import {
  EQUIPMENT_STATUSES,
  ROOMS,
  type EquipmentItem,
  type EquipmentStatus,
  type Room,
} from "@/lib/equipment";
import { compareByLocale } from "@/lib/locale";
import { addAmounts } from "@/lib/money";

export type EquipmentFilters = {
  name: string;
  rooms: Room[];
  itemTypes: string[];
  statuses: EquipmentStatus[];
};

export const DEFAULT_STATUSES: EquipmentStatus[] = [
  "idea",
  "shortlist",
  "favorite",
  "bought",
  "rejected",
];

export const EMPTY_EQUIPMENT_FILTERS: EquipmentFilters = {
  name: "",
  rooms: [],
  itemTypes: [],
  statuses: DEFAULT_STATUSES,
};

export type EquipmentTypeGroup = { itemType: string; items: EquipmentItem[] };
export type EquipmentRoomGroup = { room: Room; types: EquipmentTypeGroup[] };

const NO_TYPE_LABEL = "No type";

function matchesNonStatusFilters(
  item: EquipmentItem,
  filters: EquipmentFilters,
): boolean {
  const needle = filters.name.trim();
  if (
    needle.length > 0 &&
    !item.name.toLowerCase().includes(needle.toLowerCase())
  ) {
    return false;
  }
  if (filters.rooms.length > 0 && !filters.rooms.includes(item.room)) {
    return false;
  }
  if (filters.itemTypes.length > 0) {
    if (
      item.item_type === null ||
      !filters.itemTypes.includes(item.item_type)
    ) {
      return false;
    }
  }
  return true;
}

export function filterEquipment(
  items: EquipmentItem[],
  filters: EquipmentFilters,
): EquipmentItem[] {
  if (filters.statuses.length === 0) {
    return [];
  }
  return items.filter((item) => {
    if (!matchesNonStatusFilters(item, filters)) {
      return false;
    }
    return filters.statuses.includes(item.status);
  });
}

export function countByStatus(
  items: EquipmentItem[],
  filters: EquipmentFilters,
): Record<EquipmentStatus, number> {
  const counts = Object.fromEntries(
    EQUIPMENT_STATUSES.map((status) => [status, 0]),
  ) as Record<EquipmentStatus, number>;
  for (const item of items) {
    if (!matchesNonStatusFilters(item, filters)) {
      continue;
    }
    counts[item.status] += 1;
  }
  return counts;
}

export function sumKnownPrices(items: EquipmentItem[]): {
  total: string | null;
  missingPriceCount: number;
} {
  let total: string | null = null;
  let missingPriceCount = 0;
  for (const item of items) {
    if (item.price === null) {
      missingPriceCount += 1;
      continue;
    }
    total = total === null ? item.price : addAmounts(total, item.price);
  }
  return { total, missingPriceCount };
}

function sortItems(items: EquipmentItem[]): EquipmentItem[] {
  return [...items].sort((a, b) => {
    const byName = compareByLocale(a.name, b.name);
    if (byName !== 0) {
      return byName;
    }
    return a.id - b.id;
  });
}

function typeLabel(item: EquipmentItem): string {
  return item.item_type ?? NO_TYPE_LABEL;
}

function compareTypeLabels(a: string, b: string): number {
  if (a === NO_TYPE_LABEL) {
    return 1;
  }
  if (b === NO_TYPE_LABEL) {
    return -1;
  }
  return compareByLocale(a, b);
}

export function distinctItemTypes(items: EquipmentItem[]): string[] {
  const types = new Set<string>();
  for (const item of items) {
    if (item.item_type !== null) {
      types.add(item.item_type);
    }
  }
  return [...types].sort((a, b) => compareByLocale(a, b));
}

export function groupEquipment(items: EquipmentItem[]): EquipmentRoomGroup[] {
  const byRoom = new Map<Room, EquipmentItem[]>();
  for (const item of items) {
    const roomItems = byRoom.get(item.room) ?? [];
    roomItems.push(item);
    byRoom.set(item.room, roomItems);
  }

  const groups: EquipmentRoomGroup[] = [];
  for (const room of ROOMS) {
    const roomItems = byRoom.get(room);
    if (roomItems === undefined || roomItems.length === 0) {
      continue;
    }

    const byType = new Map<string, EquipmentItem[]>();
    for (const item of roomItems) {
      const label = typeLabel(item);
      const typeItems = byType.get(label) ?? [];
      typeItems.push(item);
      byType.set(label, typeItems);
    }

    const typeLabels = [...byType.keys()].sort(compareTypeLabels);
    const types: EquipmentTypeGroup[] = [];
    for (const itemType of typeLabels) {
      const typeItems = byType.get(itemType);
      if (typeItems === undefined) {
        continue;
      }
      types.push({ itemType, items: sortItems(typeItems) });
    }

    groups.push({ room, types });
  }
  return groups;
}
