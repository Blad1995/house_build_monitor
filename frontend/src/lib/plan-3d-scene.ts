import {
  object3dBottomMm,
  objectBodyHeightMm,
  openingDoorLeafOpenPose,
  worldFromLocal,
} from "@/lib/plan-catalog";
import {
  DEFAULT_WALL_HEIGHT_MM,
  DEFAULT_WALL_THICKNESS_MM,
  lineLengthMm,
  MIN_LINE_LENGTH_MM,
  type PlanCatalogKind,
  type PlanDrawingDocument,
  type PlanLine,
  type PlanObject,
} from "@/lib/plan-drawing";

/** Opening kinds that cut wall boxes in the 3D viewer (not `isOpeningKind`). */
export const PLAN_3D_HOLE_KINDS = [
  "door-opening",
  "door-sliding",
  "window-opening",
  "window-sliding",
] as const satisfies readonly PlanCatalogKind[];

export type Plan3dHoleKind = (typeof PLAN_3D_HOLE_KINDS)[number];

export function isPlan3dHoleKind(
  kind: PlanCatalogKind,
): kind is Plan3dHoleKind {
  return (PLAN_3D_HOLE_KINDS as readonly string[]).includes(kind);
}

export const MM_TO_M = 0.001;

export const LEAF_THICKNESS_MM = 40;

export const WORKTOP_THICKNESS_MM = 40;

export const FRIDGE_PANEL_THICKNESS_MM = 20;

export const STAIRS_LANDING_DEPTH_MM = 280;

export const STAIRS_LANDING_SLAB_MM = 80;

export const SINK_BASIN_INSET_MM = 40;

export const SINK_BASIN_DEPTH_MM = 100;

export const FAUCET_STEM_HEIGHT_MM = 160;

export const FAUCET_STEM_SIZE_MM = 30;

export const FAUCET_SPOUT_LENGTH_MM = 110;

export const FAUCET_SPOUT_SIZE_MM = 22;

const CLOSED_FRONT_PANEL_KINDS = [
  "fridge",
  "fridge-60",
  "fridge-90",
  "cupboard",
  "cupboard-overhead",
] as const satisfies readonly PlanCatalogKind[];

function isClosedFrontPanelKind(kind: PlanCatalogKind): boolean {
  return (CLOSED_FRONT_PANEL_KINDS as readonly string[]).includes(kind);
}

export type Plan3dWedgeHighZ = "pos" | "neg";

export type Plan3dBox = {
  id: string;
  source: "wall" | "object";
  position: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
  rotationY: number;
  shape?: "box" | "wedge";
  wedgeHighZ?: Plan3dWedgeHighZ;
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

type Vec3 = readonly [number, number, number];

function vec3Dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function vec3Cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function vec3Len(v: Vec3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

/** Local axes for a Y-rotated box (matches `closestDistanceToBoxM`). */
function plan3dBoxAxes(box: Plan3dBox): {
  x: Vec3;
  y: Vec3;
  z: Vec3;
} {
  const c = Math.cos(box.rotationY);
  const s = Math.sin(box.rotationY);
  return {
    x: [c, 0, s],
    y: [0, 1, 0],
    z: [-s, 0, c],
  };
}

function projectionRadiusOnAxis(box: Plan3dBox, axis: Vec3): number {
  const { x, y, z } = plan3dBoxAxes(box);
  const hx = box.size.x / 2;
  const hy = box.size.y / 2;
  const hz = box.size.z / 2;
  return (
    hx * Math.abs(vec3Dot(x, axis)) +
    hy * Math.abs(vec3Dot(y, axis)) +
    hz * Math.abs(vec3Dot(z, axis))
  );
}

/** Separating-axis test for two axis-aligned-in-Y `Plan3dBox` volumes. */
export function plan3dBoxesOverlapSat(a: Plan3dBox, b: Plan3dBox): boolean {
  const axes: Vec3[] = [];
  const aAxes = plan3dBoxAxes(a);
  const bAxes = plan3dBoxAxes(b);
  axes.push(aAxes.x, aAxes.y, aAxes.z, bAxes.x, bAxes.y, bAxes.z);
  for (const u of [aAxes.x, aAxes.y, aAxes.z]) {
    for (const v of [bAxes.x, bAxes.y, bAxes.z]) {
      const cross = vec3Cross(u, v);
      const len = vec3Len(cross);
      if (len > 1e-8) {
        axes.push([cross[0] / len, cross[1] / len, cross[2] / len] as const);
      }
    }
  }

  const delta: Vec3 = [
    b.position.x - a.position.x,
    b.position.y - a.position.y,
    b.position.z - a.position.z,
  ];

  for (const axis of axes) {
    const separation = Math.abs(vec3Dot(delta, axis));
    const sumRadii =
      projectionRadiusOnAxis(a, axis) + projectionRadiusOnAxis(b, axis);
    if (separation > sumRadii + 1e-9) {
      return false;
    }
  }
  return true;
}

type WallPlaneRect = {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
};

type WallPlaneRemnant = WallPlaneRect & {
  kind: "seg" | "lintel";
};

function wallPlaneArea(rect: WallPlaneRect): number {
  return (rect.u1 - rect.u0) * (rect.v1 - rect.v0);
}

function holeRectOnWall(
  line: PlanLine,
  object: PlanObject,
): WallPlaneRect | null {
  const length = lineLengthMm(line);
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const along =
    ((object.x - line.x1) * dx + (object.y - line.y1) * dy) / length;
  const halfW = object.widthMm / 2;
  const u0 = Math.max(0, along - halfW);
  const u1 = Math.min(length, along + halfW);
  const bottomMm = object3dBottomMm(object);
  const topMm = bottomMm + objectBodyHeightMm(object);
  const v0 = Math.max(0, bottomMm);
  const v1 = Math.min(DEFAULT_WALL_HEIGHT_MM, topMm);
  if (u1 - u0 < MIN_LINE_LENGTH_MM || v1 - v0 < MIN_LINE_LENGTH_MM) {
    return null;
  }
  return { u0, u1, v0, v1 };
}

function subtractHoleFromRemnant(
  remnant: WallPlaneRect,
  hole: WallPlaneRect,
): WallPlaneRemnant[] {
  const overlapU0 = Math.max(remnant.u0, hole.u0);
  const overlapU1 = Math.min(remnant.u1, hole.u1);
  const overlapV0 = Math.max(remnant.v0, hole.v0);
  const overlapV1 = Math.min(remnant.v1, hole.v1);
  if (overlapU0 >= overlapU1 || overlapV0 >= overlapV1) {
    return [{ ...remnant, kind: "seg" }];
  }

  const pieces: WallPlaneRemnant[] = [];

  if (hole.u0 - remnant.u0 >= MIN_LINE_LENGTH_MM) {
    pieces.push({
      u0: remnant.u0,
      u1: hole.u0,
      v0: remnant.v0,
      v1: remnant.v1,
      kind: "seg",
    });
  }
  if (remnant.u1 - hole.u1 >= MIN_LINE_LENGTH_MM) {
    pieces.push({
      u0: hole.u1,
      u1: remnant.u1,
      v0: remnant.v0,
      v1: remnant.v1,
      kind: "seg",
    });
  }
  const bandU0 = overlapU0;
  const bandU1 = overlapU1;
  if (hole.v0 - remnant.v0 >= MIN_LINE_LENGTH_MM) {
    pieces.push({
      u0: bandU0,
      u1: bandU1,
      v0: remnant.v0,
      v1: hole.v0,
      kind: "seg",
    });
  }
  if (remnant.v1 - hole.v1 >= MIN_LINE_LENGTH_MM) {
    pieces.push({
      u0: bandU0,
      u1: bandU1,
      v0: hole.v1,
      v1: remnant.v1,
      kind: "lintel",
    });
  }
  return pieces;
}

function subtractHoleFromRemnants(
  remnants: WallPlaneRemnant[],
  hole: WallPlaneRect,
): WallPlaneRemnant[] {
  return remnants.flatMap((remnant) => subtractHoleFromRemnant(remnant, hole));
}

function wallRotationY(line: PlanLine): number {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  return -Math.atan2(dy, dx);
}

function wallSegmentToBox(
  line: PlanLine,
  rect: WallPlaneRect,
  id: string,
): Plan3dBox {
  const length = lineLengthMm(line);
  const thickness = wallThicknessMm(line);
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const ux = dx / length;
  const uz = dy / length;
  const alongCenter = (rect.u0 + rect.u1) / 2;
  const heightCenter = (rect.v0 + rect.v1) / 2;
  const segLength = rect.u1 - rect.u0;
  const segHeight = rect.v1 - rect.v0;

  return {
    id,
    source: "wall",
    position: {
      x: (line.x1 + ux * alongCenter) * MM_TO_M,
      y: heightCenter * MM_TO_M,
      z: (line.y1 + uz * alongCenter) * MM_TO_M,
    },
    size: {
      x: segLength * MM_TO_M,
      y: segHeight * MM_TO_M,
      z: thickness * MM_TO_M,
    },
    rotationY: wallRotationY(line),
  };
}

function splitWallAroundOpenings(
  line: PlanLine,
  wallBox: Plan3dBox,
  holeObjects: PlanObject[],
  objectBoxes: ReadonlyMap<string, Plan3dBox>,
): { boxes: Plan3dBox[]; cutObjectIds: string[] } {
  const overlapping = holeObjects.filter((object) => {
    const objectBox = objectBoxes.get(object.id);
    return objectBox !== undefined && plan3dBoxesOverlapSat(wallBox, objectBox);
  });

  if (overlapping.length === 0) {
    return { boxes: [wallBox], cutObjectIds: [] };
  }

  const holes: { objectId: string; rect: WallPlaneRect }[] = [];
  for (const object of overlapping) {
    const rect = holeRectOnWall(line, object);
    if (rect !== null) {
      holes.push({ objectId: object.id, rect });
    }
  }

  if (holes.length === 0) {
    return { boxes: [wallBox], cutObjectIds: [] };
  }

  const length = lineLengthMm(line);
  let remnants: WallPlaneRemnant[] = [
    {
      u0: 0,
      u1: length,
      v0: 0,
      v1: DEFAULT_WALL_HEIGHT_MM,
      kind: "seg",
    },
  ];

  const cutObjectIds = new Set<string>();
  for (const { objectId, rect } of holes) {
    const areaBefore = remnants.reduce((sum, r) => sum + wallPlaneArea(r), 0);
    remnants = subtractHoleFromRemnants(remnants, rect);
    const areaAfter = remnants.reduce((sum, r) => sum + wallPlaneArea(r), 0);
    if (areaBefore - areaAfter >= MIN_LINE_LENGTH_MM) {
      cutObjectIds.add(objectId);
    }
  }

  if (cutObjectIds.size === 0) {
    return { boxes: [wallBox], cutObjectIds: [] };
  }

  let segIndex = 0;
  let lintelIndex = 0;
  const boxes = remnants.map((remnant) => {
    const id =
      remnant.kind === "lintel"
        ? `${line.id}:lintel-${lintelIndex++}`
        : `${line.id}:seg-${segIndex++}`;
    return wallSegmentToBox(line, remnant, id);
  });

  return { boxes, cutObjectIds: [...cutObjectIds] };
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

function doorOpeningLeafToBox(object: PlanObject): Plan3dBox {
  const { hingeLocalX, openLocalY } = openingDoorLeafOpenPose(object);
  const heightMm = objectBodyHeightMm(object);
  const bottomMm = object3dBottomMm(object);
  const openEndY = openLocalY * object.widthMm;
  const thicknessOffset =
    (object.hand === "left" ? 1 : -1) * (LEAF_THICKNESS_MM / 2);
  const centerPlan = worldFromLocal(
    hingeLocalX + thicknessOffset,
    openEndY / 2,
    object,
  );

  return {
    id: `${object.id}:leaf`,
    source: "object",
    position: {
      x: centerPlan.x * MM_TO_M,
      y: (bottomMm + heightMm / 2) * MM_TO_M,
      z: centerPlan.y * MM_TO_M,
    },
    size: {
      x: LEAF_THICKNESS_MM * MM_TO_M,
      y: heightMm * MM_TO_M,
      z: object.widthMm * MM_TO_M,
    },
    rotationY: (-object.rotationDeg * Math.PI) / 180,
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

function cupboardWorktopToBox(object: PlanObject): Plan3dBox {
  const bottomMm = object3dBottomMm(object);
  const carcassTopMm = bottomMm + objectBodyHeightMm(object);

  return {
    id: `${object.id}:worktop`,
    source: "object",
    position: {
      x: object.x * MM_TO_M,
      y: (carcassTopMm + WORKTOP_THICKNESS_MM / 2) * MM_TO_M,
      z: object.y * MM_TO_M,
    },
    size: {
      x: object.widthMm * MM_TO_M,
      y: WORKTOP_THICKNESS_MM * MM_TO_M,
      z: object.depthMm * MM_TO_M,
    },
    rotationY: (-object.rotationDeg * Math.PI) / 180,
  };
}

function sinkBasinToBox(object: PlanObject): Plan3dBox {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const topMm = bottomMm + heightMm;
  const basinWidthMm = Math.max(
    MIN_LINE_LENGTH_MM,
    object.widthMm - 2 * SINK_BASIN_INSET_MM,
  );
  const basinDepthMm = Math.max(
    MIN_LINE_LENGTH_MM,
    object.depthMm - 2 * SINK_BASIN_INSET_MM,
  );

  return {
    id: `${object.id}:basin`,
    source: "object",
    position: {
      x: object.x * MM_TO_M,
      y: (topMm - SINK_BASIN_DEPTH_MM / 2) * MM_TO_M,
      z: object.y * MM_TO_M,
    },
    size: {
      x: basinWidthMm * MM_TO_M,
      y: SINK_BASIN_DEPTH_MM * MM_TO_M,
      z: basinDepthMm * MM_TO_M,
    },
    rotationY: (-object.rotationDeg * Math.PI) / 180,
  };
}

function sinkFaucetStemToBox(object: PlanObject): Plan3dBox {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const topMm = bottomMm + heightMm;
  const stemLocalY = -object.depthMm / 2 + SINK_BASIN_INSET_MM;
  const centerPlan = worldFromLocal(0, stemLocalY, object);

  return {
    id: `${object.id}:faucet-stem`,
    source: "object",
    position: {
      x: centerPlan.x * MM_TO_M,
      y: (topMm + FAUCET_STEM_HEIGHT_MM / 2) * MM_TO_M,
      z: centerPlan.y * MM_TO_M,
    },
    size: {
      x: FAUCET_STEM_SIZE_MM * MM_TO_M,
      y: FAUCET_STEM_HEIGHT_MM * MM_TO_M,
      z: FAUCET_STEM_SIZE_MM * MM_TO_M,
    },
    rotationY: (-object.rotationDeg * Math.PI) / 180,
  };
}

function sinkFaucetSpoutToBox(object: PlanObject): Plan3dBox {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const topMm = bottomMm + heightMm;
  const stemLocalY = -object.depthMm / 2 + SINK_BASIN_INSET_MM;
  const spoutLocalY = stemLocalY + FAUCET_SPOUT_LENGTH_MM / 2;
  const centerPlan = worldFromLocal(0, spoutLocalY, object);

  return {
    id: `${object.id}:faucet-spout`,
    source: "object",
    position: {
      x: centerPlan.x * MM_TO_M,
      y: (topMm + FAUCET_STEM_HEIGHT_MM - FAUCET_SPOUT_SIZE_MM / 2) * MM_TO_M,
      z: centerPlan.y * MM_TO_M,
    },
    size: {
      x: FAUCET_STEM_SIZE_MM * MM_TO_M,
      y: FAUCET_SPOUT_SIZE_MM * MM_TO_M,
      z: FAUCET_SPOUT_LENGTH_MM * MM_TO_M,
    },
    rotationY: (-object.rotationDeg * Math.PI) / 180,
  };
}

function fridgeDoorPanelToBox(object: PlanObject, side: "L" | "R"): Plan3dBox {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const halfWidthMm = object.widthMm / 2;
  const facing = object.facing === -1 ? -1 : 1;
  const localX = side === "L" ? -object.widthMm / 4 : object.widthMm / 4;
  const localY = facing * (object.depthMm / 2 + FRIDGE_PANEL_THICKNESS_MM / 2);
  const centerPlan = worldFromLocal(localX, localY, object);

  return {
    id: `${object.id}:door-${side}`,
    source: "object",
    position: {
      x: centerPlan.x * MM_TO_M,
      y: (bottomMm + heightMm / 2) * MM_TO_M,
      z: centerPlan.y * MM_TO_M,
    },
    size: {
      x: halfWidthMm * MM_TO_M,
      y: heightMm * MM_TO_M,
      z: FRIDGE_PANEL_THICKNESS_MM * MM_TO_M,
    },
    rotationY: (-object.rotationDeg * Math.PI) / 180,
  };
}

function cabinetDoorLeafToBox(object: PlanObject, side: "L" | "R"): Plan3dBox {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const leafWidthMm = object.widthMm / 2;
  const facing = object.facing === -1 ? -1 : 1;
  const hingeLocalX = side === "L" ? -object.widthMm / 2 : object.widthMm / 2;
  const thicknessOffset = (side === "L" ? -1 : 1) * (LEAF_THICKNESS_MM / 2);
  const centerPlan = worldFromLocal(
    hingeLocalX + thicknessOffset,
    facing * (object.depthMm / 2 + leafWidthMm / 2),
    object,
  );

  return {
    id: `${object.id}:leaf-${side}`,
    source: "object",
    position: {
      x: centerPlan.x * MM_TO_M,
      y: (bottomMm + heightMm / 2) * MM_TO_M,
      z: centerPlan.y * MM_TO_M,
    },
    size: {
      x: LEAF_THICKNESS_MM * MM_TO_M,
      y: heightMm * MM_TO_M,
      z: leafWidthMm * MM_TO_M,
    },
    rotationY: (-object.rotationDeg * Math.PI) / 180,
  };
}

function stairsUFlightPlanCenter(
  object: PlanObject,
  side: "L" | "R",
): { x: number; y: number } {
  const localX = side === "L" ? -object.widthMm / 4 : object.widthMm / 4;
  return worldFromLocal(localX, 0, object);
}

function stairsUFlightToBox(
  object: PlanObject,
  side: "L" | "R",
  highZ: Plan3dWedgeHighZ,
  bottomMm: number,
  heightMm: number,
): Plan3dBox {
  const flightWidthMm = object.widthMm / 2;
  const centerPlan = stairsUFlightPlanCenter(object, side);

  return {
    id: `${object.id}:flight-${side}`,
    source: "object",
    shape: "wedge",
    wedgeHighZ: highZ,
    position: {
      x: centerPlan.x * MM_TO_M,
      y: (bottomMm + heightMm / 2) * MM_TO_M,
      z: centerPlan.y * MM_TO_M,
    },
    size: {
      x: flightWidthMm * MM_TO_M,
      y: heightMm * MM_TO_M,
      z: object.depthMm * MM_TO_M,
    },
    rotationY: (-object.rotationDeg * Math.PI) / 180,
  };
}

function stairsUFlightFillToBox(
  object: PlanObject,
  side: "L" | "R",
  bottomMm: number,
  heightMm: number,
): Plan3dBox {
  const flightWidthMm = object.widthMm / 2;
  const centerPlan = stairsUFlightPlanCenter(object, side);

  return {
    id: `${object.id}:flight-${side}-fill`,
    source: "object",
    position: {
      x: centerPlan.x * MM_TO_M,
      y: (bottomMm + heightMm / 2) * MM_TO_M,
      z: centerPlan.y * MM_TO_M,
    },
    size: {
      x: flightWidthMm * MM_TO_M,
      y: heightMm * MM_TO_M,
      z: object.depthMm * MM_TO_M,
    },
    rotationY: (-object.rotationDeg * Math.PI) / 180,
  };
}

function stairsULandingToBox(object: PlanObject): Plan3dBox {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const landingDepthMm = Math.min(
    STAIRS_LANDING_DEPTH_MM,
    Math.max(MIN_LINE_LENGTH_MM, object.depthMm / 6),
  );
  const centerPlan = worldFromLocal(
    0,
    -object.depthMm / 2 + landingDepthMm / 2,
    object,
  );

  return {
    id: `${object.id}:landing`,
    source: "object",
    position: {
      x: centerPlan.x * MM_TO_M,
      y: (bottomMm + heightMm / 2 + STAIRS_LANDING_SLAB_MM / 2) * MM_TO_M,
      z: centerPlan.y * MM_TO_M,
    },
    size: {
      x: object.widthMm * MM_TO_M,
      y: STAIRS_LANDING_SLAB_MM * MM_TO_M,
      z: landingDepthMm * MM_TO_M,
    },
    rotationY: (-object.rotationDeg * Math.PI) / 180,
  };
}

function stairsUToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const halfHeightMm = heightMm / 2;
  const mirrored = object.hand === "right";
  const lowerSide: "L" | "R" = mirrored ? "R" : "L";
  const upperSide: "L" | "R" = mirrored ? "L" : "R";

  return [
    stairsUFlightToBox(object, lowerSide, "neg", bottomMm, halfHeightMm),
    stairsUFlightFillToBox(object, upperSide, bottomMm, halfHeightMm),
    stairsUFlightToBox(
      object,
      upperSide,
      "pos",
      bottomMm + halfHeightMm,
      halfHeightMm,
    ),
    stairsULandingToBox(object),
  ];
}

export function drawingTo3dBoxes(drawing: PlanDrawingDocument): Plan3dBox[] {
  const holeObjects = drawing.objects.filter((object) =>
    isPlan3dHoleKind(object.kind),
  );
  const objectBoxes = new Map(
    drawing.objects.map((object) => [object.id, objectToBox(object)]),
  );
  const cutOpeningIds = new Set<string>();
  const wallBoxes: Plan3dBox[] = [];

  for (const line of drawing.lines) {
    const wallBox = wallToBox(line);
    const { boxes, cutObjectIds } = splitWallAroundOpenings(
      line,
      wallBox,
      holeObjects,
      objectBoxes,
    );
    wallBoxes.push(...boxes);
    for (const id of cutObjectIds) {
      cutOpeningIds.add(id);
    }
  }

  const objectBoxesOut = drawing.objects
    .filter(
      (object) =>
        object.kind !== "stairs-u" &&
        !(isPlan3dHoleKind(object.kind) && cutOpeningIds.has(object.id)),
    )
    .map(objectToBox);

  const doorLeafBoxes = drawing.objects
    .filter(
      (object) =>
        object.kind === "door-opening" && cutOpeningIds.has(object.id),
    )
    .map(doorOpeningLeafToBox);

  const cupboardWorktopBoxes = drawing.objects
    .filter((object) => object.kind === "cupboard")
    .map(cupboardWorktopToBox);

  const fridgeDoorPanelBoxes = drawing.objects
    .filter((object) => isClosedFrontPanelKind(object.kind))
    .flatMap((object) => [
      fridgeDoorPanelToBox(object, "L"),
      fridgeDoorPanelToBox(object, "R"),
    ]);

  const cabinetDoorLeafBoxes = drawing.objects
    .filter((object) => object.kind === "bookshelf")
    .flatMap((object) => [
      cabinetDoorLeafToBox(object, "L"),
      cabinetDoorLeafToBox(object, "R"),
    ]);

  const sinkExtraBoxes = drawing.objects
    .filter((object) => object.kind === "sink")
    .flatMap((object) => [
      sinkBasinToBox(object),
      sinkFaucetStemToBox(object),
      sinkFaucetSpoutToBox(object),
    ]);

  const stairsBoxes = drawing.objects
    .filter((object) => object.kind === "stairs-u")
    .flatMap(stairsUToBoxes);

  return [
    ...wallBoxes,
    ...objectBoxesOut,
    ...doorLeafBoxes,
    ...cupboardWorktopBoxes,
    ...fridgeDoorPanelBoxes,
    ...cabinetDoorLeafBoxes,
    ...sinkExtraBoxes,
    ...stairsBoxes,
  ];
}
