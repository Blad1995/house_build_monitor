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
} as const;
