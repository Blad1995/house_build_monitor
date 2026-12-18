/** World unit for floor-plan geometry (matches future drawing JSON). */
export const PLAN_UNIT = "mm" as const;

/** Default snap grid spacing in millimetres. */
export const DEFAULT_GRID_MM = 100;

/** Major grid lines every N minor cells. */
export const GRID_MAJOR_EVERY = 10;

/** Minimum wall length in mm to keep after drawing. */
export const MIN_LINE_LENGTH_MM = 1;

/** Minimum catalog object width or depth in millimetres. */
export const MIN_OBJECT_SIZE_MM = 100;

/** Default interior wall thickness in millimetres. */
export const DEFAULT_WALL_THICKNESS_MM = 220;

/** Thickness choices shown in the wall toolbar. Other values are custom. */
export const WALL_THICKNESS_OPTIONS_MM = [100, 150, 220] as const;

export type PlanShapeKind = "wall" | "line" | "rectangle" | "ellipse";

export type PlanLine = {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessMm: number;
  /** Missing kind is a wall, so older in-memory drawings still render. */
  kind?: PlanShapeKind;
  /** Locked shapes stay selected but cannot be moved or resized. */
  locked?: boolean;
};

export function shapeKind(line: Pick<PlanLine, "kind">): PlanShapeKind {
  return line.kind ?? "wall";
}

export function isLineLocked(line: Pick<PlanLine, "locked">): boolean {
  return line.locked === true;
}

export type PlanCatalogKind =
  | "chair"
  | "table"
  | "stairs-u"
  | "door-opening"
  | "door-sliding"
  | "window-opening"
  | "window-sliding";

export type PlanHand = "left" | "right";
export type PlanFacing = 1 | -1;
export type PlanPlacement = "free" | "wall";

export type PlanObject = {
  id: string;
  kind: PlanCatalogKind;
  x: number;
  y: number;
  widthMm: number;
  depthMm: number;
  rotationDeg: number;
  facing: PlanFacing;
  hand: PlanHand;
  locked?: boolean;
};

export type PlanDrawingDocument = {
  floorId: string;
  unit: typeof PLAN_UNIT;
  gridMm: number;
  lines: PlanLine[];
  objects: PlanObject[];
};

export type PlanViewState = {
  panX: number;
  panY: number;
  scale: number;
};

export const DEFAULT_PLAN_VIEW: PlanViewState = {
  panX: 64,
  panY: 64,
  scale: 0.06,
};

export function createEmptyDrawing(
  floorId: string,
  gridMm: number = DEFAULT_GRID_MM,
): PlanDrawingDocument {
  return {
    floorId,
    unit: PLAN_UNIT,
    gridMm,
    lines: [],
    objects: [],
  };
}

export function ensureDrawingForFloor(
  floorId: string,
  existing: PlanDrawingDocument | undefined,
): PlanDrawingDocument {
  if (existing !== undefined && existing.floorId === floorId) {
    return { ...existing, objects: existing.objects ?? [] };
  }
  return createEmptyDrawing(floorId);
}

export function isObjectLocked(object: Pick<PlanObject, "locked">): boolean {
  return object.locked === true;
}

/**
 * Keep rotation in SVG clockwise degrees within `[0, 360)`.
 */
export function normalizeRotationDeg(rotationDeg: number): number {
  const normalized = rotationDeg % 360;
  return normalized < 0 ? normalized + 360 : normalized;
}

/** Move a catalog object by a world-space delta without changing its size or rotation. */
export function translateObject(
  object: PlanObject,
  dx: number,
  dy: number,
): PlanObject {
  return {
    ...object,
    x: object.x + dx,
    y: object.y + dy,
  };
}

export function lineLengthMm(
  line: Pick<PlanLine, "x1" | "y1" | "x2" | "y2">,
): number {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  return Math.hypot(dx, dy);
}

/**
 * Format a length for display; world coordinates stay in millimetres.
 */
export function formatLengthMm(lengthMm: number): string {
  if (!Number.isFinite(lengthMm) || lengthMm < 0) {
    return "—";
  }
  if (lengthMm >= 1000) {
    const metres = lengthMm / 1000;
    const rounded =
      metres >= 10
        ? metres.toFixed(1)
        : metres.toFixed(2).replace(/\.?0+$/, "");
    return `${rounded} m`;
  }
  return `${Math.round(lengthMm)} mm`;
}

export function clampScale(scale: number): number {
  return Math.min(4, Math.max(0.01, scale));
}

/**
 * Zoom around a screen-space point while keeping that world point fixed.
 */
export function zoomAtPoint(
  view: PlanViewState,
  screenX: number,
  screenY: number,
  scaleFactor: number,
): PlanViewState {
  const nextScale = clampScale(view.scale * scaleFactor);
  if (nextScale === view.scale) {
    return view;
  }
  const worldX = (screenX - view.panX) / view.scale;
  const worldY = (screenY - view.panY) / view.scale;
  return {
    scale: nextScale,
    panX: screenX - worldX * nextScale,
    panY: screenY - worldY * nextScale,
  };
}

export function visibleWorldBounds(
  width: number,
  height: number,
  view: PlanViewState,
  paddingMm = 500,
) {
  const { panX, panY, scale } = view;
  return {
    left: -panX / scale - paddingMm,
    top: -panY / scale - paddingMm,
    right: (width - panX) / scale + paddingMm,
    bottom: (height - panY) / scale + paddingMm,
  };
}

export function screenToWorld(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  view: PlanViewState,
): { x: number; y: number } {
  const screenX = clientX - rect.left;
  const screenY = clientY - rect.top;
  return {
    x: (screenX - view.panX) / view.scale,
    y: (screenY - view.panY) / view.scale,
  };
}

/** Snap tolerance in world mm from a screen-pixel radius at the current zoom. */
export function snapRadiusMm(scale: number, screenPx = 12): number {
  return screenPx / scale;
}

function snapToGrid(value: number, gridMm: number): number {
  return Math.round(value / gridMm) * gridMm;
}

function snapToGridPoint(
  x: number,
  y: number,
  gridMm: number,
): { x: number; y: number } {
  return {
    x: snapToGrid(x, gridMm),
    y: snapToGrid(y, gridMm),
  };
}

function applyOrthogonal(
  x: number,
  y: number,
  anchorX: number,
  anchorY: number,
): { x: number; y: number } {
  const dx = x - anchorX;
  const dy = y - anchorY;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { x, y: anchorY };
  }
  return { x: anchorX, y };
}

function findEndpointSnap(
  x: number,
  y: number,
  endpoints: readonly { x: number; y: number }[],
  radiusMm: number,
): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestDist = radiusMm;
  for (const point of endpoints) {
    const dist = Math.hypot(x - point.x, y - point.y);
    if (dist <= bestDist) {
      bestDist = dist;
      best = point;
    }
  }
  return best;
}

export type SnapPointOptions = {
  gridMm: number;
  scale: number;
  endpoints?: readonly { x: number; y: number }[];
  anchor?: { x: number; y: number } | null;
  orthogonal?: boolean;
  /** Right-angle snap on a rectangle or ellipse locks equal width and height. */
  square?: boolean;
  /** Hold Ctrl to snap onto corners and edges of other shapes. */
  joinShapes?: boolean;
  joinLines?: readonly PlanLine[];
  exceptLineId?: string;
};

export type WallCorner = { x: number; y: number };

/**
 * Four corners of a wall rectangle. The centerline runs from start to end;
 * thickness is applied equally on both sides.
 */
export function wallCorners(
  line: Pick<PlanLine, "x1" | "y1" | "x2" | "y2" | "thicknessMm">,
): WallCorner[] {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const length = Math.hypot(dx, dy);
  const half =
    (line.thicknessMm > 0 ? line.thicknessMm : DEFAULT_WALL_THICKNESS_MM) / 2;
  if (length < 0.001) {
    return [
      { x: line.x1 - half, y: line.y1 - half },
      { x: line.x1 + half, y: line.y1 - half },
      { x: line.x1 + half, y: line.y1 + half },
      { x: line.x1 - half, y: line.y1 + half },
    ];
  }
  const px = (-dy / length) * half;
  const py = (dx / length) * half;
  return [
    { x: line.x1 + px, y: line.y1 + py },
    { x: line.x2 + px, y: line.y2 + py },
    { x: line.x2 - px, y: line.y2 - py },
    { x: line.x1 - px, y: line.y1 - py },
  ];
}

export function wallPointsAttribute(
  line: Pick<PlanLine, "x1" | "y1" | "x2" | "y2" | "thicknessMm">,
): string {
  return wallCorners(line)
    .map((corner) => `${corner.x},${corner.y}`)
    .join(" ");
}

export function closestPointOnSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { x: number; y: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return { x: x1, y: y1 };
  }
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return { x: x1 + t * dx, y: y1 + t * dy };
}

function shapeOutline(line: PlanLine): { x: number; y: number }[] {
  const kind = shapeKind(line);
  if (kind === "wall") {
    return wallCorners(line);
  }
  if (kind === "rectangle") {
    return rectangleCorners(line);
  }
  if (kind === "ellipse") {
    const rx = Math.abs(line.x2 - line.x1);
    const ry = Math.abs(line.y2 - line.y1);
    return [
      { x: line.x1 - rx, y: line.y1 - ry },
      { x: line.x1 + rx, y: line.y1 - ry },
      { x: line.x1 + rx, y: line.y1 + ry },
      { x: line.x1 - rx, y: line.y1 + ry },
    ];
  }
  return [
    { x: line.x1, y: line.y1 },
    { x: line.x2, y: line.y2 },
  ];
}

/**
 * Corners and edge points other shapes can snap to while Ctrl is held.
 */
export function collectJoinTargets(
  lines: readonly PlanLine[],
  exceptLineId?: string,
): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  for (const line of lines) {
    if (line.id === exceptLineId) {
      continue;
    }
    const outline = shapeOutline(line);
    points.push(...outline);
    if (shapeKind(line) === "wall" || shapeKind(line) === "line") {
      points.push({ x: line.x1, y: line.y1 }, { x: line.x2, y: line.y2 });
    }
    for (let index = 0; index < outline.length; index += 1) {
      const start = outline[index];
      const end = outline[(index + 1) % outline.length];
      if (start === undefined || end === undefined) {
        continue;
      }
      points.push({
        x: (start.x + end.x) / 2,
        y: (start.y + end.y) / 2,
      });
    }
  }
  return points;
}

function findJoinSnap(
  x: number,
  y: number,
  lines: readonly PlanLine[],
  exceptLineId: string | undefined,
  radiusMm: number,
): { x: number; y: number } | null {
  const corners = collectJoinTargets(lines, exceptLineId);
  let best = findEndpointSnap(x, y, corners, radiusMm);
  let bestDist = best === null ? radiusMm : Math.hypot(x - best.x, y - best.y);

  for (const line of lines) {
    if (line.id === exceptLineId) {
      continue;
    }
    const outline = shapeOutline(line);
    for (let index = 0; index < outline.length; index += 1) {
      const start = outline[index];
      const end = outline[(index + 1) % outline.length];
      if (start === undefined || end === undefined) {
        continue;
      }
      const projected = closestPointOnSegment(
        x,
        y,
        start.x,
        start.y,
        end.x,
        end.y,
      );
      const dist = Math.hypot(x - projected.x, y - projected.y);
      if (dist <= bestDist) {
        bestDist = dist;
        best = projected;
      }
    }
  }
  return best;
}

/**
 * Snap a world point to the grid, to a right angle when that snap is on,
 * and onto other shapes when Ctrl is held.
 */
export function snapWorldPoint(
  x: number,
  y: number,
  options: SnapPointOptions,
): { x: number; y: number } {
  const {
    gridMm,
    scale,
    endpoints = [],
    anchor = null,
    orthogonal = false,
    square = false,
    joinShapes = false,
    joinLines = [],
    exceptLineId,
  } = options;

  let sx = x;
  let sy = y;

  if (square && anchor !== null) {
    const grid = snapToGridPoint(sx, sy, gridMm);
    const dx = grid.x - anchor.x;
    const dy = grid.y - anchor.y;
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    const signX = dx === 0 ? 1 : Math.sign(dx);
    const signY = dy === 0 ? 1 : Math.sign(dy);
    sx = anchor.x + signX * side;
    sy = anchor.y + signY * side;
  } else if (orthogonal && anchor !== null) {
    const ortho = applyOrthogonal(sx, sy, anchor.x, anchor.y);
    const horizontal = ortho.y === anchor.y;
    if (horizontal) {
      sx = snapToGrid(ortho.x, gridMm);
      sy = anchor.y;
    } else {
      sx = anchor.x;
      sy = snapToGrid(ortho.y, gridMm);
    }
  } else {
    const gridSnapped = snapToGridPoint(sx, sy, gridMm);
    sx = gridSnapped.x;
    sy = gridSnapped.y;
  }

  const radiusMm = snapRadiusMm(scale, joinShapes ? 18 : 12);
  if (joinShapes && joinLines.length > 0) {
    const joined = findJoinSnap(sx, sy, joinLines, exceptLineId, radiusMm);
    if (joined !== null) {
      return joined;
    }
  }

  const endpointHit = findEndpointSnap(sx, sy, endpoints, snapRadiusMm(scale));
  if (endpointHit !== null) {
    return endpointHit;
  }

  return { x: sx, y: sy };
}

export function rectangleCorners(
  line: Pick<PlanLine, "x1" | "y1" | "x2" | "y2">,
): { x: number; y: number }[] {
  return [
    { x: line.x1, y: line.y1 },
    { x: line.x2, y: line.y1 },
    { x: line.x2, y: line.y2 },
    { x: line.x1, y: line.y2 },
  ];
}

export function rectangleSizeMm(
  line: Pick<PlanLine, "x1" | "y1" | "x2" | "y2">,
) {
  return {
    widthMm: Math.abs(line.x2 - line.x1),
    heightMm: Math.abs(line.y2 - line.y1),
  };
}

export function ellipseSizeMm(line: Pick<PlanLine, "x1" | "y1" | "x2" | "y2">) {
  return {
    widthMm: Math.abs(line.x2 - line.x1) * 2,
    heightMm: Math.abs(line.y2 - line.y1) * 2,
  };
}

export function collectLineEndpoints(
  lines: readonly PlanLine[],
  exceptLineId?: string,
): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  for (const line of lines) {
    if (line.id === exceptLineId) {
      continue;
    }
    points.push({ x: line.x1, y: line.y1 }, { x: line.x2, y: line.y2 });
  }
  return points;
}

/**
 * Distance from a point to a line segment in world mm.
 */
export function distancePointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(px - x1, py - y1);
  }
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY);
}

export function hitTestLine(
  worldX: number,
  worldY: number,
  line: PlanLine,
  extraMm: number,
): boolean {
  const kind = shapeKind(line);
  if (kind === "rectangle") {
    const left = Math.min(line.x1, line.x2) - extraMm;
    const right = Math.max(line.x1, line.x2) + extraMm;
    const top = Math.min(line.y1, line.y2) - extraMm;
    const bottom = Math.max(line.y1, line.y2) + extraMm;
    return (
      worldX >= left && worldX <= right && worldY >= top && worldY <= bottom
    );
  }
  if (kind === "ellipse") {
    const rx = Math.abs(line.x2 - line.x1) + extraMm;
    const ry = Math.abs(line.y2 - line.y1) + extraMm;
    if (rx <= 0 || ry <= 0) {
      return false;
    }
    const nx = (worldX - line.x1) / rx;
    const ny = (worldY - line.y1) / ry;
    return nx * nx + ny * ny <= 1;
  }
  if (kind === "line") {
    return (
      distancePointToSegment(
        worldX,
        worldY,
        line.x1,
        line.y1,
        line.x2,
        line.y2,
      ) <= extraMm
    );
  }
  const half =
    (line.thicknessMm > 0 ? line.thicknessMm : DEFAULT_WALL_THICKNESS_MM) / 2;
  return (
    distancePointToSegment(
      worldX,
      worldY,
      line.x1,
      line.y1,
      line.x2,
      line.y2,
    ) <=
    half + extraMm
  );
}

export function findLineIdsInRect(
  lines: readonly PlanLine[],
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
  for (const line of lines) {
    const bounds = shapeBounds(line);
    const misses =
      bounds.right < left ||
      bounds.left > right ||
      bounds.bottom < top ||
      bounds.top > bottom;
    if (!misses) {
      ids.push(line.id);
    }
  }
  return ids;
}

function shapeBounds(line: PlanLine): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const kind = shapeKind(line);
  if (kind === "ellipse") {
    const rx = Math.abs(line.x2 - line.x1);
    const ry = Math.abs(line.y2 - line.y1);
    return {
      left: line.x1 - rx,
      right: line.x1 + rx,
      top: line.y1 - ry,
      bottom: line.y1 + ry,
    };
  }
  let left = Math.min(line.x1, line.x2);
  let right = Math.max(line.x1, line.x2);
  let top = Math.min(line.y1, line.y2);
  let bottom = Math.max(line.y1, line.y2);
  if (kind === "wall") {
    const half =
      (line.thicknessMm > 0 ? line.thicknessMm : DEFAULT_WALL_THICKNESS_MM) / 2;
    left -= half;
    right += half;
    top -= half;
    bottom += half;
  }
  return { left, right, top, bottom };
}

export function findLineAtPoint(
  worldX: number,
  worldY: number,
  lines: readonly PlanLine[],
  toleranceMm: number,
): PlanLine | null {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index];
    if (line === undefined) {
      continue;
    }
    if (hitTestLine(worldX, worldY, line, toleranceMm)) {
      return line;
    }
  }
  return null;
}

export function updateLineEndpoint(
  lines: PlanLine[],
  lineId: string,
  endpoint: "start" | "end",
  x: number,
  y: number,
): PlanLine[] {
  return lines.map((line) => {
    if (line.id !== lineId) {
      return line;
    }
    if (endpoint === "start") {
      return { ...line, x1: x, y1: y };
    }
    return { ...line, x2: x, y2: y };
  });
}

export function updateLineThickness(
  lines: PlanLine[],
  lineId: string,
  thicknessMm: number,
): PlanLine[] {
  return lines.map((line) =>
    line.id === lineId && shapeKind(line) === "wall"
      ? { ...line, thicknessMm }
      : line,
  );
}

/** Keep the start and direction; set the centerline length. */
export function setLineLength(line: PlanLine, lengthMm: number): PlanLine {
  const length = lineLengthMm(line);
  if (length < 0.001) {
    return { ...line, x2: line.x1 + lengthMm, y2: line.y1 };
  }
  const scale = lengthMm / length;
  return {
    ...line,
    x2: line.x1 + (line.x2 - line.x1) * scale,
    y2: line.y1 + (line.y2 - line.y1) * scale,
  };
}

export function setRectangleSize(
  line: PlanLine,
  widthMm: number,
  heightMm: number,
): PlanLine {
  const signX = line.x2 >= line.x1 ? 1 : -1;
  const signY = line.y2 >= line.y1 ? 1 : -1;
  return {
    ...line,
    x2: line.x1 + signX * widthMm,
    y2: line.y1 + signY * heightMm,
  };
}

export function setEllipseSize(
  line: PlanLine,
  widthMm: number,
  heightMm: number,
): PlanLine {
  const signX = line.x2 >= line.x1 ? 1 : -1;
  const signY = line.y2 >= line.y1 ? 1 : -1;
  return {
    ...line,
    x2: line.x1 + signX * (widthMm / 2),
    y2: line.y1 + signY * (heightMm / 2),
  };
}

export function translateShapeStart(
  line: PlanLine,
  x: number,
  y: number,
): PlanLine {
  const dx = x - line.x1;
  const dy = y - line.y1;
  return {
    ...line,
    x1: x,
    y1: y,
    x2: line.x2 + dx,
    y2: line.y2 + dy,
  };
}

/** Move a shape by a world-space delta without changing its size. */
export function translateShape(
  line: PlanLine,
  dx: number,
  dy: number,
): PlanLine {
  return {
    ...line,
    x1: line.x1 + dx,
    y1: line.y1 + dy,
    x2: line.x2 + dx,
    y2: line.y2 + dy,
  };
}
