import { object3dBottomMm, objectBodyHeightMm } from "@/lib/plan-catalog";
import {
  DEFAULT_WALL_HEIGHT_MM,
  DEFAULT_WALL_THICKNESS_MM,
  lineLengthMm,
  type PlanDrawingDocument,
  type PlanLine,
  type PlanObject,
} from "@/lib/plan-drawing";

export const MM_TO_M = 0.001;

export type Plan3dBox = {
  id: string;
  source: "wall" | "object";
  position: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
  rotationY: number;
};

export type Plan3dDisplayMode = "wireframe" | "filled";

export const WALL_FADE_START_M = 5;
export const WALL_FADE_END_M = 1.5;

export const PLAN_3D_COLORS = {
  wallFill: "#8a9e93",
  wallEdge: "#3f5349",
  objectFill: "#c5d1c9",
  objectEdge: "#5a6b62",
  groundFill: "#d5ddd6",
  groundWire: "#475569",
} as const;

export function closestDistanceToBoxM(
  camera: { x: number; y: number; z: number },
  box: Plan3dBox,
): number {
  const dx = camera.x - box.position.x;
  const dy = camera.y - box.position.y;
  const dz = camera.z - box.position.z;
  const c = Math.cos(-box.rotationY);
  const s = Math.sin(-box.rotationY);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const hx = box.size.x / 2;
  const hy = box.size.y / 2;
  const hz = box.size.z / 2;
  const qx = Math.min(hx, Math.max(-hx, lx));
  const qy = Math.min(hy, Math.max(-hy, dy));
  const qz = Math.min(hz, Math.max(-hz, lz));
  return Math.hypot(lx - qx, dy - qy, lz - qz);
}

export function wallOpacityFromDistanceM(distanceM: number): number {
  if (distanceM >= WALL_FADE_START_M) return 1;
  if (distanceM <= WALL_FADE_END_M) return 0;
  const t =
    (distanceM - WALL_FADE_END_M) / (WALL_FADE_START_M - WALL_FADE_END_M);
  return t * t * (3 - 2 * t);
}

function wallThicknessMm(line: Pick<PlanLine, "thicknessMm">): number {
  return line.thicknessMm > 0 ? line.thicknessMm : DEFAULT_WALL_THICKNESS_MM;
}

function wallToBox(line: PlanLine): Plan3dBox {
  const length = lineLengthMm(line);
  const thickness = wallThicknessMm(line);
  const centerX = (line.x1 + line.x2) / 2;
  const centerZ = (line.y1 + line.y2) / 2;
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;

  return {
    id: line.id,
    source: "wall",
    position: {
      x: centerX * MM_TO_M,
      y: (DEFAULT_WALL_HEIGHT_MM / 2) * MM_TO_M,
      z: centerZ * MM_TO_M,
    },
    size: {
      x: length * MM_TO_M,
      y: DEFAULT_WALL_HEIGHT_MM * MM_TO_M,
      z: thickness * MM_TO_M,
    },
    rotationY: -Math.atan2(dy, dx),
  };
}

function objectToBox(object: PlanObject): Plan3dBox {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);

  return {
    id: object.id,
    source: "object",
    position: {
      x: object.x * MM_TO_M,
      y: (bottomMm + heightMm / 2) * MM_TO_M,
      z: object.y * MM_TO_M,
    },
    size: {
      x: object.widthMm * MM_TO_M,
      y: heightMm * MM_TO_M,
      z: object.depthMm * MM_TO_M,
    },
    rotationY: (-object.rotationDeg * Math.PI) / 180,
  };
}

export function drawingTo3dBoxes(drawing: PlanDrawingDocument): Plan3dBox[] {
  return [...drawing.lines.map(wallToBox), ...drawing.objects.map(objectToBox)];
}
