import {
  closestPointOnSegment,
  DEFAULT_WALL_THICKNESS_MM,
  distancePointToSegment,
  normalizeRotationDeg,
  shapeKind,
  snapRadiusMm,
  snapWorldPoint,
  type PlanCatalogKind,
  type PlanFacing,
  type PlanHand,
  type PlanLine,
  type PlanObject,
  type PlanPlacement,
} from "@/lib/plan-drawing";

export type PlanCatalogItem = {
  kind: PlanCatalogKind;
  label: string;
  category: "furniture" | "openings" | "stairs";
  placement: PlanPlacement;
  defaultWidthMm: number;
  defaultDepthMm: number;
  canRotate: boolean;
  canFlip: boolean;
};

export const CATALOG_ITEMS: readonly PlanCatalogItem[] = [
  {
    kind: "chair",
    label: "Chair",
    category: "furniture",
    placement: "free",
    defaultWidthMm: 450,
    defaultDepthMm: 500,
    canRotate: true,
    canFlip: false,
  },
  {
    kind: "table",
    label: "Table",
    category: "furniture",
    placement: "free",
    defaultWidthMm: 1400,
    defaultDepthMm: 800,
    canRotate: true,
    canFlip: false,
  },
  {
    kind: "stairs-u",
    label: "U-shaped stairs",
    category: "stairs",
    placement: "free",
    defaultWidthMm: 1800,
    defaultDepthMm: 2400,
    canRotate: true,
    canFlip: false,
  },
  {
    kind: "door-opening",
    label: "Opening door",
    category: "openings",
    placement: "wall",
    defaultWidthMm: 900,
    defaultDepthMm: DEFAULT_WALL_THICKNESS_MM,
    canRotate: false,
    canFlip: true,
  },
  {
    kind: "door-sliding",
    label: "Sliding door",
    category: "openings",
    placement: "wall",
    defaultWidthMm: 1800,
    defaultDepthMm: DEFAULT_WALL_THICKNESS_MM,
    canRotate: false,
    canFlip: true,
  },
  {
    kind: "window-opening",
    label: "Opening window",
    category: "openings",
    placement: "wall",
    defaultWidthMm: 1200,
    defaultDepthMm: DEFAULT_WALL_THICKNESS_MM,
    canRotate: false,
    canFlip: true,
  },
  {
    kind: "window-sliding",
    label: "Sliding window",
    category: "openings",
    placement: "wall",
    defaultWidthMm: 1500,
    defaultDepthMm: DEFAULT_WALL_THICKNESS_MM,
    canRotate: false,
    canFlip: true,
  },
];

/** Return registry metadata for a catalog kind. */
export function catalogItem(kind: PlanCatalogKind): PlanCatalogItem {
  const item = CATALOG_ITEMS.find((entry) => entry.kind === kind);
  if (item === undefined) {
    throw new Error(`Unknown catalog kind: ${kind}`);
  }
  return item;
}

/** True when the kind is a wall-snapped door or window. */
export function isOpeningKind(kind: PlanCatalogKind): boolean {
  return catalogItem(kind).placement === "wall";
}

/** Place a new catalog object at a world centre with registry default size. */
export function createPlanObject(
  kind: PlanCatalogKind,
  x: number,
  y: number,
): PlanObject {
  const item = catalogItem(kind);
  return {
    id: crypto.randomUUID(),
    kind,
    x,
    y,
    widthMm: item.defaultWidthMm,
    depthMm: item.defaultDepthMm,
    rotationDeg: 0,
    facing: 1,
    hand: "left",
  };
}

/** Add a rotation delta when the catalog item allows rotation. */
export function rotateObjectBy(
  object: PlanObject,
  deltaDeg: number,
): PlanObject {
  if (!catalogItem(object.kind).canRotate) {
    return object;
  }
  return {
    ...object,
    rotationDeg: normalizeRotationDeg(object.rotationDeg + deltaDeg),
  };
}

/** Toggle which side of the wall the opening faces when flipping is allowed. */
export function flipObjectFacing(object: PlanObject): PlanObject {
  if (!catalogItem(object.kind).canFlip) {
    return object;
  }
  const nextFacing: PlanFacing = object.facing === 1 ? -1 : 1;
  return { ...object, facing: nextFacing };
}

/** Toggle hinge or slide hand when flipping is allowed. */
export function flipObjectHand(object: PlanObject): PlanObject {
  if (!catalogItem(object.kind).canFlip) {
    return object;
  }
  const nextHand: PlanHand = object.hand === "left" ? "right" : "left";
  return { ...object, hand: nextHand };
}

function worldFromLocal(
  localX: number,
  localY: number,
  object: PlanObject,
): { x: number; y: number } {
  const rad = (object.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: object.x + localX * cos - localY * sin,
    y: object.y + localX * sin + localY * cos,
  };
}

function localFromWorld(
  worldX: number,
  worldY: number,
  object: PlanObject,
): { x: number; y: number } {
  const dx = worldX - object.x;
  const dy = worldY - object.y;
  const rad = (object.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: dx * cos + dy * sin,
    y: -dx * sin + dy * cos,
  };
}

/** Corners of the instance rectangle in world millimetres. */
export function objectCorners(object: PlanObject): { x: number; y: number }[] {
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  return [
    worldFromLocal(-halfW, -halfD, object),
    worldFromLocal(halfW, -halfD, object),
    worldFromLocal(halfW, halfD, object),
    worldFromLocal(-halfW, halfD, object),
  ];
}

function openingDoorArcLocalBounds(object: PlanObject): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const hingeX =
    object.hand === "left" ? -object.widthMm / 2 : object.widthMm / 2;
  const span = object.widthMm;
  if (object.hand === "left" && object.facing === 1) {
    return {
      left: hingeX,
      right: hingeX + span,
      top: 0,
      bottom: span,
    };
  }
  if (object.hand === "left" && object.facing === -1) {
    return {
      left: hingeX,
      right: hingeX + span,
      top: -span,
      bottom: 0,
    };
  }
  if (object.hand === "right" && object.facing === 1) {
    return {
      left: hingeX - span,
      right: hingeX,
      top: 0,
      bottom: span,
    };
  }
  return {
    left: hingeX - span,
    right: hingeX,
    top: -span,
    bottom: 0,
  };
}

/** Axis-aligned bounds that cover the instance rectangle and opening-door swing arc. */
export function objectBounds(object: PlanObject): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const points = objectCorners(object);
  if (object.kind === "door-opening") {
    const arc = openingDoorArcLocalBounds(object);
    points.push(
      worldFromLocal(arc.left, arc.top, object),
      worldFromLocal(arc.right, arc.top, object),
      worldFromLocal(arc.right, arc.bottom, object),
      worldFromLocal(arc.left, arc.bottom, object),
    );
  }
  let left = points[0]?.x ?? object.x;
  let right = left;
  let top = points[0]?.y ?? object.y;
  let bottom = top;
  for (const point of points) {
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
    top = Math.min(top, point.y);
    bottom = Math.max(bottom, point.y);
  }
  return { left, right, top, bottom };
}

function pointInLocalRect(
  localX: number,
  localY: number,
  left: number,
  right: number,
  top: number,
  bottom: number,
  extraMm: number,
): boolean {
  return (
    localX >= left - extraMm &&
    localX <= right + extraMm &&
    localY >= top - extraMm &&
    localY <= bottom + extraMm
  );
}

/** True when a world point hits the rotated instance or opening-door swing arc. */
export function hitTestObject(
  worldX: number,
  worldY: number,
  object: PlanObject,
  extraMm: number,
): boolean {
  const local = localFromWorld(worldX, worldY, object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  if (
    pointInLocalRect(local.x, local.y, -halfW, halfW, -halfD, halfD, extraMm)
  ) {
    return true;
  }
  if (object.kind !== "door-opening") {
    return false;
  }
  const arc = openingDoorArcLocalBounds(object);
  return pointInLocalRect(
    local.x,
    local.y,
    arc.left,
    arc.right,
    arc.top,
    arc.bottom,
    extraMm,
  );
}

/** Return object ids whose axis-aligned bounds overlap a marquee rectangle. */
export function findObjectIdsInRect(
  objects: readonly PlanObject[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): string[] {
  const left = Math.min(x1, x2);
  const right = Math.max(x1, x2);
  const top = Math.min(y1, y2);
  const bottom = Math.max(y1, y2);
  const ids: string[] = [];
  for (const object of objects) {
    const bounds = objectBounds(object);
    const misses =
      bounds.right < left ||
      bounds.left > right ||
      bounds.bottom < top ||
      bounds.top > bottom;
    if (!misses) {
      ids.push(object.id);
    }
  }
  return ids;
}

/** Return the topmost object under a world point, if any. */
export function findObjectAtPoint(
  worldX: number,
  worldY: number,
  objects: readonly PlanObject[],
  extraMm: number,
): PlanObject | null {
  for (let index = objects.length - 1; index >= 0; index -= 1) {
    const object = objects[index];
    if (object === undefined) {
      continue;
    }
    if (hitTestObject(worldX, worldY, object, extraMm)) {
      return object;
    }
  }
  return null;
}

/** Snap a wall opening to the nearest wall centreline or fall back to grid placement. */
export function snapOpeningToWall(args: {
  x: number;
  y: number;
  lines: readonly PlanLine[];
  scale: number;
  gridMm: number;
  rotationDeg: number;
  widthMm: number;
}): {
  x: number;
  y: number;
  rotationDeg: number;
  depthMm: number;
  snapped: boolean;
} {
  const { x, y, lines, scale, gridMm, rotationDeg } = args;
  const radiusMm = snapRadiusMm(scale);
  let bestDistance = Number.POSITIVE_INFINITY;
  let bestX = x;
  let bestY = y;
  let bestRotation = rotationDeg;
  let bestDepthMm = DEFAULT_WALL_THICKNESS_MM;
  let foundWall = false;

  for (const line of lines) {
    if (shapeKind(line) !== "wall") {
      continue;
    }
    const distance = distancePointToSegment(
      x,
      y,
      line.x1,
      line.y1,
      line.x2,
      line.y2,
    );
    if (distance > radiusMm || distance >= bestDistance) {
      continue;
    }
    const projected = closestPointOnSegment(
      x,
      y,
      line.x1,
      line.y1,
      line.x2,
      line.y2,
    );
    bestDistance = distance;
    foundWall = true;
    bestX = projected.x;
    bestY = projected.y;
    const wallAngleDeg =
      Math.atan2(line.y2 - line.y1, line.x2 - line.x1) * (180 / Math.PI);
    bestRotation = normalizeRotationDeg(wallAngleDeg);
    bestDepthMm =
      line.thicknessMm > 0 ? line.thicknessMm : DEFAULT_WALL_THICKNESS_MM;
  }

  if (foundWall) {
    return {
      x: bestX,
      y: bestY,
      rotationDeg: bestRotation,
      depthMm: bestDepthMm,
      snapped: true,
    };
  }

  const gridSnapped = snapWorldPoint(x, y, { gridMm, scale });
  return {
    x: gridSnapped.x,
    y: gridSnapped.y,
    rotationDeg,
    depthMm: DEFAULT_WALL_THICKNESS_MM,
    snapped: false,
  };
}
