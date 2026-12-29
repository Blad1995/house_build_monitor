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
