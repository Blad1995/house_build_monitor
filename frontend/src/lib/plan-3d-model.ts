import { worldFromLocal } from "@/lib/plan-catalog";
import { MIN_LINE_LENGTH_MM, type PlanObject } from "@/lib/plan-drawing";

export const MM_TO_M = 0.001;

export type Plan3dWedgeHighZ = "pos" | "neg";

export type Plan3dMaterial = "solid" | "glass" | "metal";

export type Plan3dShape = "box" | "wedge" | "cylinder";

export type Plan3dBox = {
  id: string;
  source: "wall" | "object";
  position: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
  rotationY: number;
  shape?: Plan3dShape;
  wedgeHighZ?: Plan3dWedgeHighZ;
  color?: string;
  edgeColor?: string;
  material?: Plan3dMaterial;
  opacity?: number;
};

export type Plan3dDisplayMode = "wireframe" | "filled";

export const PLAN_3D_COLORS = {
  wallFill: "#8a9e93",
  wallEdge: "#3f5349",
  objectFill: "#c5d1c9",
  objectEdge: "#5a6b62",
  groundFill: "#d5ddd6",
  groundWire: "#475569",
  glassFill: "#9ec8d4",
  glassEdge: "#3d6570",
  fabricFill: "#cbb8a4",
  fabricBack: "#b29d88",
  fabricEdge: "#6e5d4c",
  woodFill: "#d2c4b0",
  woodEdge: "#6e6356",
  metalFill: "#8a9196",
  metalEdge: "#4a5156",
  ceramicFill: "#e6eaec",
  ceramicEdge: "#7a8488",
  terracottaFill: "#c47a5a",
  terracottaEdge: "#7a4634",
  linenFill: "#ddd6cc",
  linenEdge: "#7a7268",
  plantFill: "#7d9a78",
  plantEdge: "#4a5f46",
  screenFill: "#3a4146",
  applianceFill: "#d5dbe0",
  applianceEdge: "#5c656b",
  appliancePanel: "#3e454b",
  hobFill: "#2f3438",
  kidsWoodFill: "#e4c48a",
  kidsWoodEdge: "#8a6238",
  kidsAccentFill: "#5ea8b4",
  kidsAccentEdge: "#2f6570",
  kidsFabricFill: "#e39aa4",
  kidsFabricEdge: "#8a4d56",
  kidsLidFill: "#d9b56a",
  stairFill: "#c4b49a",
  stairEdge: "#6a5c48",
  worktopFill: "#ece4d8",
  worktopEdge: "#8a7d6e",
} as const;

export type Plan3dLocalPart = {
  id: string;
  localX: number;
  localY: number;
  centerYMm: number;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  rotationYOffset?: number;
  color?: string;
  edgeColor?: string;
  material?: Plan3dMaterial;
  opacity?: number;
  shape?: Plan3dShape;
};

function sizeMm(value: number): number {
  return Math.max(MIN_LINE_LENGTH_MM, value);
}

export function plan3dBoxFromLocal(
  object: PlanObject,
  spec: Plan3dLocalPart,
): Plan3dBox {
  const centerPlan = worldFromLocal(spec.localX, spec.localY, object);
  return {
    id: spec.id,
    source: "object",
    position: {
      x: centerPlan.x * MM_TO_M,
      y: spec.centerYMm * MM_TO_M,
      z: centerPlan.y * MM_TO_M,
    },
    size: {
      x: sizeMm(spec.widthMm) * MM_TO_M,
      y: sizeMm(spec.heightMm) * MM_TO_M,
      z: sizeMm(spec.depthMm) * MM_TO_M,
    },
    rotationY:
      (-object.rotationDeg * Math.PI) / 180 + (spec.rotationYOffset ?? 0),
    color: spec.color,
    edgeColor: spec.edgeColor,
    material: spec.material,
    opacity: spec.opacity,
    shape: spec.shape,
  };
}
