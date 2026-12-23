import { PLAN_UNIT, type PlanDrawingDocument, type PlanHand, type PlanLine, type PlanObject } from "@/lib/plan-drawing";

import { apiGet, apiGetBlob, apiPut } from "@/lib/api";

type PlanLineApi = {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness_mm: number;
  locked?: boolean;
};

type PlanObjectApi = {
  id: string;
  kind: string;
  x: number;
  y: number;
  width_mm: number;
  depth_mm: number;
  rotation_deg: number;
  facing: 1 | -1;
  hand: PlanHand;
  locked?: boolean;
  height_mm?: number;
};

type PlanDrawingApi = {
  floor_id: string;
  unit: "mm";
  grid_mm: number;
  lines: PlanLineApi[];
  objects: PlanObjectApi[];
};

type PlanFloorSlotApi = {
  floor_id: string;
  drawing: PlanDrawingApi | null;
};

type PlanListApi = {
  floors: PlanFloorSlotApi[];
};

function lineFromApi(line: PlanLineApi): PlanLine {
  return {
    id: line.id,
    x1: line.x1,
    y1: line.y1,
    x2: line.x2,
    y2: line.y2,
    thicknessMm: line.thickness_mm,
    locked: line.locked,
  };
}

function objectFromApi(object: PlanObjectApi): PlanObject {
  return {
    id: object.id,
    kind: object.kind as PlanObject["kind"],
    x: object.x,
    y: object.y,
    widthMm: object.width_mm,
    depthMm: object.depth_mm,
    rotationDeg: object.rotation_deg,
    facing: object.facing,
    hand: object.hand,
    locked: object.locked,
    heightMm: object.height_mm,
  };
}

export function drawingFromApi(drawing: PlanDrawingApi): PlanDrawingDocument {
  return {
    floorId: drawing.floor_id,
    unit: PLAN_UNIT,
    gridMm: drawing.grid_mm,
    lines: drawing.lines.map(lineFromApi),
    objects: drawing.objects.map(objectFromApi),
  };
}

function lineToApi(line: PlanLine): PlanLineApi {
  return {
    id: line.id,
    x1: line.x1,
    y1: line.y1,
    x2: line.x2,
    y2: line.y2,
    thickness_mm: line.thicknessMm,
    locked: line.locked,
  };
}

function objectToApi(object: PlanObject): PlanObjectApi {
  return {
    id: object.id,
    kind: object.kind,
    x: object.x,
    y: object.y,
    width_mm: object.widthMm,
    depth_mm: object.depthMm,
    rotation_deg: object.rotationDeg,
    facing: object.facing,
    hand: object.hand,
    locked: object.locked,
    height_mm: object.heightMm,
  };
}

export function drawingToApi(drawing: PlanDrawingDocument): PlanDrawingApi {
  return {
    floor_id: drawing.floorId,
    unit: drawing.unit,
    grid_mm: drawing.gridMm,
    lines: drawing.lines.map(lineToApi),
    objects: drawing.objects.map(objectToApi),
  };
}

export async function fetchPlanDrawings(): Promise<Record<string, PlanDrawingDocument>> {
  const body = await apiGet<PlanListApi>("/plans");
  const result: Record<string, PlanDrawingDocument> = {};
  for (const slot of body.floors) {
    if (slot.drawing !== null) {
      result[slot.floor_id] = drawingFromApi(slot.drawing);
    }
  }
  return result;
}

export async function savePlanDrawing(
  floorId: string,
  drawing: PlanDrawingDocument,
): Promise<void> {
  await apiPut(`/plans/${floorId}`, drawingToApi(drawing));
}

export async function fetchPlanExportPdf(floorId: string): Promise<Blob> {
  return apiGetBlob(`/plans/${floorId}/export.pdf`);
}