export const ROOMS = [
  "Living room",
  "Office",
  "Kitchen",
  "Bathrooms",
  "Technical room",
  "Bedroom",
  "Other",
  "Outdoor",
] as const;

export type Room = (typeof ROOMS)[number];

export const EQUIPMENT_STATUSES = [
  "idea",
  "shortlist",
  "favorite",
  "bought",
  "rejected",
] as const;

export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];

export type EquipmentItem = {
  id: number;
  room: Room;
  name: string;
  website: string | null;
  price: string | null;
  status: EquipmentStatus;
  note: string | null;
  item_type: string | null;
};

const PRICE = /^\d+(\.\d{1,2})?$/;

function isRoom(value: unknown): value is Room {
  return typeof value === "string" && (ROOMS as readonly string[]).includes(value);
}

function isEquipmentStatus(value: unknown): value is EquipmentStatus {
  return (
    typeof value === "string" &&
    (EQUIPMENT_STATUSES as readonly string[]).includes(value)
  );
}

function isOptionalString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function isEquipmentItem(value: unknown): value is EquipmentItem {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "number") {
    return false;
  }
  if (typeof record.name !== "string") {
    return false;
  }
  if (!isRoom(record.room)) {
    return false;
  }
  if (!isEquipmentStatus(record.status)) {
    return false;
  }
  if (!isOptionalString(record.website)) {
    return false;
  }
  if (!isOptionalString(record.note)) {
    return false;
  }
  if (!isOptionalString(record.item_type)) {
    return false;
  }
  const price = record.price;
  if (price === null) {
    return true;
  }
  if (typeof price !== "string") {
    return false;
  }
  return PRICE.test(price);
}

export function isEquipmentList(data: unknown): data is EquipmentItem[] {
  if (!Array.isArray(data)) {
    return false;
  }
  return data.every(isEquipmentItem);
}