import {
  PLAN_UNIT,
  type PlanDrawingDocument,
  type PlanHand,
  type PlanLine,
  type PlanObject,
  type PlanRoom,
} from "@/lib/plan-drawing";

import { apiGet, apiPut } from "@/lib/api";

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

type PlanRoomApi = {
  id: string;
  name: string;
  seed_x: number;
  seed_y: number;
  covering_id: number | null;
};

type PlanDrawingApi = {
  floor_id: string;
  unit: "mm";
  grid_mm: number;
  lines: PlanLineApi[];
  objects: PlanObjectApi[];
  rooms?: PlanRoomApi[];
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

function roomFromApi(room: PlanRoomApi): PlanRoom {
  return {
    id: room.id,
    name: room.name,
    seedX: room.seed_x,
    seedY: room.seed_y,
    coveringId: room.covering_id,
  };
}

export function drawingFromApi(drawing: PlanDrawingApi): PlanDrawingDocument {
  return {
    floorId: drawing.floor_id,
    unit: PLAN_UNIT,
    gridMm: drawing.grid_mm,
    lines: drawing.lines.map(lineFromApi),
    objects: drawing.objects.map(objectFromApi),
    rooms: (drawing.rooms ?? []).map(roomFromApi),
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

function roomToApi(room: PlanRoom): PlanRoomApi {
  return {
    id: room.id,
    name: room.name,
    seed_x: room.seedX,
    seed_y: room.seedY,
    covering_id: room.coveringId,
  };
}

export function drawingToApi(drawing: PlanDrawingDocument): PlanDrawingApi {
  return {
    floor_id: drawing.floorId,
    unit: drawing.unit,
    grid_mm: drawing.gridMm,
    lines: drawing.lines.map(lineToApi),
    objects: drawing.objects.map(objectToApi),
    rooms: (drawing.rooms ?? []).map(roomToApi),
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