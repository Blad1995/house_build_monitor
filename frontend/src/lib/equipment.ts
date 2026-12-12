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

export type NewEquipmentBody = {
  name: string;
  room: Room;
  status: EquipmentStatus;
  item_type: string | null;
  price: string | null;
  website: string | null;
  note: string | null;
};

export type EquipmentPatch = Partial<NewEquipmentBody>;

export const STATUS_LABELS: Record<EquipmentStatus, string> = {
  idea: "Idea",
  shortlist: "Shortlist",
  favorite: "Favorite",
  bought: "Bought",
  rejected: "Rejected",
};

export type EquipmentFormDraft = {
  name: string;
  room: Room | "";
  status: EquipmentStatus;
  item_type: string;
  price: string;
  website: string;
  note: string;
};

export type EquipmentFormField = keyof EquipmentFormDraft;

const PRICE = /^\d+(\.\d{1,2})?$/;

export function emptyEquipmentDraft(): EquipmentFormDraft {
  return {
    name: "",
    room: "",
    status: "idea",
    item_type: "",
    price: "",
    website: "",
    note: "",
  };
}

export function equipmentDraftFromItem(item: EquipmentItem): EquipmentFormDraft {
  return {
    name: item.name,
    room: item.room,
    status: item.status,
    item_type: item.item_type ?? "",
    price: item.price ?? "",
    website: item.website ?? "",
    note: item.note ?? "",
  };
}

export function optionalEquipmentText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function validateEquipmentDraft(
  draft: EquipmentFormDraft,
): Partial<Record<EquipmentFormField, string>> {
  const errors: Partial<Record<EquipmentFormField, string>> = {};
  const name = draft.name.trim();

  if (name === "") {
    errors.name = "Name is required.";
  } else if (name.length > 200) {
    errors.name = "Name must be at most 200 characters.";
  }

  if (draft.room === "" || !(ROOMS as readonly string[]).includes(draft.room)) {
    errors.room = "Select a room.";
  }

  if (!(EQUIPMENT_STATUSES as readonly string[]).includes(draft.status)) {
    errors.status = "Select a status.";
  }

  const priceTrimmed = draft.price.trim();
  if (priceTrimmed !== "" && !PRICE.test(priceTrimmed)) {
    errors.price = "Enter a valid amount (e.g. 100 or 100.50).";
  }

  if (draft.item_type.trim().length > 100) {
    errors.item_type = "Item type must be at most 100 characters.";
  }
  if (draft.website.trim().length > 2048) {
    errors.website = "Website must be at most 2048 characters.";
  }
  if (draft.note.trim().length > 2000) {
    errors.note = "Note must be at most 2000 characters.";
  }

  return errors;
}

export function buildNewEquipmentBody(draft: EquipmentFormDraft): NewEquipmentBody {
  const room = draft.room as Room;
  const priceTrimmed = draft.price.trim();
  return {
    name: draft.name.trim(),
    room,
    status: draft.status,
    item_type: optionalEquipmentText(draft.item_type),
    price: priceTrimmed === "" ? null : priceTrimmed,
    website: optionalEquipmentText(draft.website),
    note: optionalEquipmentText(draft.note),
  };
}

export function buildEquipmentPatch(
  item: EquipmentItem,
  draft: EquipmentFormDraft,
): EquipmentPatch {
  const patch: EquipmentPatch = {};
  const name = draft.name.trim();
  if (name !== item.name) {
    patch.name = name;
  }

  const room = draft.room as Room;
  if (room !== item.room) {
    patch.room = room;
  }

  if (draft.status !== item.status) {
    patch.status = draft.status;
  }

  const itemType = optionalEquipmentText(draft.item_type);
  if (itemType !== item.item_type) {
    patch.item_type = itemType;
  }

  const priceTrimmed = draft.price.trim();
  const nextPrice = priceTrimmed === "" ? null : priceTrimmed;
  if (nextPrice !== item.price) {
    patch.price = nextPrice;
  }

  const website = optionalEquipmentText(draft.website);
  if (website !== item.website) {
    patch.website = website;
  }

  const note = optionalEquipmentText(draft.note);
  if (note !== item.note) {
    patch.note = note;
  }

  return patch;
}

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