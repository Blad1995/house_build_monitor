import { apiDelete, apiGet, apiSend, apiUpload } from "@/lib/api";

export type FloorCovering = {
  id: number;
  name: string;
  contentType: string;
  displayWidth: number;
  displayHeight: number;
  tileWidthMm: number;
  tileHeightMm: number;
  createdAt: string;
};

type FloorCoveringApi = {
  id: number;
  name: string;
  content_type: string;
  display_width: number;
  display_height: number;
  tile_width_mm: number;
  tile_height_mm: number;
  created_at: string;
};

export type FloorCoveringPatch = {
  name?: string;
  tile_width_mm?: number;
  tile_height_mm?: number;
};

function coveringFromApi(covering: FloorCoveringApi): FloorCovering {
  return {
    id: covering.id,
    name: covering.name,
    contentType: covering.content_type,
    displayWidth: covering.display_width,
    displayHeight: covering.display_height,
    tileWidthMm: covering.tile_width_mm,
    tileHeightMm: covering.tile_height_mm,
    createdAt: covering.created_at,
  };
}

export function coveringImageUrl(id: number): string {
  return `/api/floor-coverings/${id}/image`;
}

export async function fetchFloorCoverings(): Promise<FloorCovering[]> {
  const body = await apiGet<FloorCoveringApi[]>("/floor-coverings");
  return body.map(coveringFromApi);
}

export async function uploadFloorCovering(
  formData: FormData,
): Promise<FloorCovering> {
  const body = await apiUpload<FloorCoveringApi>("/floor-coverings", formData);
  return coveringFromApi(body);
}

export async function patchFloorCovering(
  id: number,
  patch: FloorCoveringPatch,
): Promise<FloorCovering> {
  const body = await apiSend<FloorCoveringApi>(
    "PATCH",
    `/floor-coverings/${id}`,
    patch,
  );
  return coveringFromApi(body);
}

export async function deleteFloorCovering(id: number): Promise<void> {
  await apiDelete(`/floor-coverings/${id}`);
}
