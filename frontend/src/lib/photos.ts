import { apiGet } from "@/lib/api";

export type MediaKind = "photo";

export type Photo = {
  id: number;
  kind: MediaKind;
  name: string;
  description: string | null;
  place: string | null;
  phase_id: number | null;
  trade_id: number | null;
  phase_name: string | null;
  trade_name: string | null;
  content_type: string;
  display_width: number;
  display_height: number;
  created_at: string;
};

function isMediaKind(value: unknown): value is MediaKind {
  return value === "photo";
}

function isOptionalString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function isOptionalNumber(value: unknown): boolean {
  return value === null || typeof value === "number";
}

function isPhoto(value: unknown): value is Photo {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "number") {
    return false;
  }
  if (!isMediaKind(record.kind)) {
    return false;
  }
  if (typeof record.name !== "string") {
    return false;
  }
  if (!isOptionalString(record.description)) {
    return false;
  }
  if (!isOptionalString(record.place)) {
    return false;
  }
  if (!isOptionalNumber(record.phase_id)) {
    return false;
  }
  if (!isOptionalNumber(record.trade_id)) {
    return false;
  }
  if (!isOptionalString(record.phase_name)) {
    return false;
  }
  if (!isOptionalString(record.trade_name)) {
    return false;
  }
  if (typeof record.content_type !== "string") {
    return false;
  }
  if (typeof record.display_width !== "number") {
    return false;
  }
  if (typeof record.display_height !== "number") {
    return false;
  }
  return typeof record.created_at === "string";
}

export function isPhotoList(data: unknown): data is Photo[] {
  if (!Array.isArray(data)) {
    return false;
  }
  return data.every(isPhoto);
}

export async function listPhotos(): Promise<Photo[]> {
  return apiGet<Photo[]>("/photos");
}
