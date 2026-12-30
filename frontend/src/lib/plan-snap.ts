import {
  DEFAULT_WALL_THICKNESS_MM,
  distancePointToSegment,
  normalizeRotationDeg,
  snapRadiusMm,
  snapWorldPoint,
  type PlanLine,
  type PlanObject,
} from "./plan-drawing";

/** Millimetres: on-face / on-body tests. */
const JOIN_EPS_MM = 0.5;

/** Align object rotation to a wall when within this many degrees. */
const ROTATION_SNAP_DEG = 15;

/** Skip join fill when walls are this close to parallel (|dir · normal|). */
const PARALLEL_DOT_MIN = 1e-3;

export type SnapFreeObjectOptions = {
  gridMm: number;
  scale: number;
};

type WallFace = {
  lineId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  nx: number;
  ny: number;
  wallAngleDeg: number;
};

function wallThicknessMm(line: Pick<PlanLine, "thicknessMm">): number {
  return line.thicknessMm > 0 ? line.thicknessMm : DEFAULT_WALL_THICKNESS_MM;
}

function axisOf(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { length: number; ux: number; uy: number } | null {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 0.001) {
    return null;
  }
  return { length, ux: (x2 - x1) / length, uy: (y2 - y1) / length };
}

function wallFaces(line: PlanLine): WallFace[] {
  const axis = axisOf(line.x1, line.y1, line.x2, line.y2);
  if (axis === null) {
    return [];
  }
  const half = wallThicknessMm(line) / 2;
  const px = -axis.uy;
  const py = axis.ux;
  const wallAngleDeg =
    Math.atan2(line.y2 - line.y1, line.x2 - line.x1) * (180 / Math.PI);
  return [
    {
      lineId: line.id,
      x1: line.x1 + px * half,
      y1: line.y1 + py * half,
      x2: line.x2 + px * half,
      y2: line.y2 + py * half,
      nx: px,
      ny: py,
      wallAngleDeg,
    },
    {
      lineId: line.id,
      x1: line.x1 - px * half,
      y1: line.y1 - py * half,
      x2: line.x2 - px * half,
      y2: line.y2 - py * half,
      nx: -px,
      ny: -py,
      wallAngleDeg,
    },
  ];
}

function objectWorldCorners(object: PlanObject): { x: number; y: number }[] {
  const rad = (object.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const locals: readonly [number, number][] = [
    [-halfW, -halfD],
    [halfW, -halfD],
    [halfW, halfD],
    [-halfW, halfD],
  ];
  return locals.map(([lx, ly]) => ({
    x: object.x + lx * cos - ly * sin,
    y: object.y + lx * sin + ly * cos,
  }));
}

function objectHalfExtentAlong(
  object: PlanObject,
  nx: number,
  ny: number,
): number {
  const rad = (object.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const localXDot = Math.abs(cos * nx + sin * ny);
  const localYDot = Math.abs(-sin * nx + cos * ny);
  return (object.widthMm / 2) * localXDot + (object.depthMm / 2) * localYDot;
}

function intervalsOverlap(
  a0: number,
  a1: number,
  b0: number,
  b1: number,
): boolean {
  return a0 <= b1 + JOIN_EPS_MM && b0 <= a1 + JOIN_EPS_MM;
}

function overlapsAlongFace(object: PlanObject, face: WallFace): boolean {
  const axis = axisOf(face.x1, face.y1, face.x2, face.y2);
  if (axis === null) {
    return false;
  }
  let minO = Number.POSITIVE_INFINITY;
  let maxO = Number.NEGATIVE_INFINITY;
  for (const corner of objectWorldCorners(object)) {
    const along =
      (corner.x - face.x1) * axis.ux + (corner.y - face.y1) * axis.uy;
    minO = Math.min(minO, along);
    maxO = Math.max(maxO, along);
  }
  return intervalsOverlap(minO, maxO, 0, axis.length);
}

function angleDeltaDeg(a: number, b: number): number {
  const delta =
    Math.abs(normalizeRotationDeg(a) - normalizeRotationDeg(b)) % 360;
  return delta > 180 ? 360 - delta : delta;
}

function nearestWallAlignedRotation(
  currentDeg: number,
  wallAngleDeg: number,
): number {
  const quarters = [0, 90, 180, 270];
  let best = normalizeRotationDeg(wallAngleDeg);
  let bestDelta = 180;
  for (const quarter of quarters) {
    const candidate = normalizeRotationDeg(wallAngleDeg + quarter);
    const delta = angleDeltaDeg(currentDeg, candidate);
    if (delta < bestDelta) {
      bestDelta = delta;
      best = candidate;
    }
  }
  return best;
}

function centreInsideWallBody(x: number, y: number, line: PlanLine): boolean {
  const half = wallThicknessMm(line) / 2;
  return (
    distancePointToSegment(x, y, line.x1, line.y1, line.x2, line.y2) <=
    half + JOIN_EPS_MM
  );
}

/**
 * Distance along `extendDir` from `px,py` to the far face of `other`, or null
 * if this endpoint does not meet the other wall's body.
 */
function extensionToFarFace(
  px: number,
  py: number,
  extendUx: number,
  extendUy: number,
  other: PlanLine,
): number | null {
  const axis = axisOf(other.x1, other.y1, other.x2, other.y2);
  if (axis === null) {
    return null;
  }
  const half = wallThicknessMm(other) / 2;
  const nx = -axis.uy;
  const ny = axis.ux;
  const relX = px - other.x1;
  const relY = py - other.y1;
  const perp = relX * nx + relY * ny;
  if (Math.abs(perp) > half + JOIN_EPS_MM) {
    return null;
  }
  const along = relX * axis.ux + relY * axis.uy;
  const pad = half + JOIN_EPS_MM;
  if (along < -pad || along > axis.length + pad) {
    return null;
  }
  const dist = distancePointToSegment(
    px,
    py,
    other.x1,
    other.y1,
    other.x2,
    other.y2,
  );
  if (dist > half + JOIN_EPS_MM) {
    return null;
  }
  const nDot = extendUx * nx + extendUy * ny;
  if (Math.abs(nDot) < PARALLEL_DOT_MIN) {
    return null;
  }
  const tPlus = (half - perp) / nDot;
  const tMinus = (-half - perp) / nDot;
  const tFar = Math.max(tPlus, tMinus);
  if (tFar <= JOIN_EPS_MM) {
    return null;
  }
  const tMax = (2 * half) / Math.abs(nDot) + JOIN_EPS_MM;
  if (tFar > tMax + JOIN_EPS_MM) {
    return null;
  }
  return tFar;
}

function bestEndExtension(
  px: number,
  py: number,
  extendUx: number,
  extendUy: number,
  selfId: string,
  lines: readonly PlanLine[],
): number {
  let best = 0;
  for (const other of lines) {
    if (other.id === selfId) {
      continue;
    }
    const t = extensionToFarFace(px, py, extendUx, extendUy, other);
    if (t !== null && t > best) {
      best = t;
    }
  }
  return best;
}

/**
 * View-time copy of a wall with endpoints extended through walls they meet.
 * Stored centerlines are not modified.
 */
export function wallLineWithJoins(
  line: PlanLine,
  lines: readonly PlanLine[],
): PlanLine {
  const axis = axisOf(line.x1, line.y1, line.x2, line.y2);
  if (axis === null) {
    return line;
  }
  const tStart = bestEndExtension(
    line.x1,
    line.y1,
    -axis.ux,
    -axis.uy,
    line.id,
    lines,
  );
  const tEnd = bestEndExtension(
    line.x2,
    line.y2,
    axis.ux,
    axis.uy,
    line.id,
    lines,
  );
  if (tStart <= JOIN_EPS_MM && tEnd <= JOIN_EPS_MM) {
    return line;
  }
  const start = tStart > JOIN_EPS_MM ? tStart : 0;
  const end = tEnd > JOIN_EPS_MM ? tEnd : 0;
  return {
    ...line,
    x1: line.x1 - axis.ux * start,
    y1: line.y1 - axis.uy * start,
    x2: line.x2 + axis.ux * end,
    y2: line.y2 + axis.uy * end,
  };
}

type FaceSnapHit = {
  lineId: string;
  nx: number;
  ny: number;
  faceX: number;
  faceY: number;
  wallAngleDeg: number;
  gap: number;
};

function findBestFaceSnap(
  object: PlanObject,
  lines: readonly PlanLine[],
  radiusMm: number,
  skipLineIds: ReadonlySet<string>,
): FaceSnapHit | null {
  let best: FaceSnapHit | null = null;
  let bestAbsGap = Number.POSITIVE_INFINITY;
  for (const line of lines) {
    if (skipLineIds.has(line.id)) {
      continue;
    }
    const inside = centreInsideWallBody(object.x, object.y, line);
    for (const face of wallFaces(line)) {
      if (!overlapsAlongFace(object, face)) {
        continue;
      }
      const centreDist =
        (object.x - face.x1) * face.nx + (object.y - face.y1) * face.ny;
      if (!inside && centreDist < -JOIN_EPS_MM) {
        continue;
      }
      const halfExt = objectHalfExtentAlong(object, face.nx, face.ny);
      const gap = centreDist - halfExt;
      if (gap > radiusMm) {
        continue;
      }
      const absGap = Math.abs(gap);
      if (absGap < bestAbsGap) {
        bestAbsGap = absGap;
        best = {
          lineId: line.id,
          nx: face.nx,
          ny: face.ny,
          faceX: face.x1,
          faceY: face.y1,
          wallAngleDeg: face.wallAngleDeg,
          gap,
        };
      }
    }
  }
  return best;
}

function applyFaceSnap(object: PlanObject, hit: FaceSnapHit): PlanObject {
  const aligned = nearestWallAlignedRotation(
    object.rotationDeg,
    hit.wallAngleDeg,
  );
  const rotationDeg =
    angleDeltaDeg(object.rotationDeg, aligned) <= ROTATION_SNAP_DEG
      ? aligned
      : object.rotationDeg;
  const rotated = { ...object, rotationDeg };
  const halfExt = objectHalfExtentAlong(rotated, hit.nx, hit.ny);
  const centreDist =
    (rotated.x - hit.faceX) * hit.nx + (rotated.y - hit.faceY) * hit.ny;
  const gap = centreDist - halfExt;
  return {
    ...rotated,
    x: rotated.x - hit.nx * gap,
    y: rotated.y - hit.ny * gap,
  };
}

/**
 * Grid-snap a free object, then pull up to two edges flush to nearby wall faces.
 */
export function snapFreeObjectToWalls(
  object: PlanObject,
  lines: readonly PlanLine[],
  options: SnapFreeObjectOptions,
): PlanObject {
  const grid = snapWorldPoint(object.x, object.y, {
    gridMm: options.gridMm,
    scale: options.scale,
  });
  let current: PlanObject = { ...object, x: grid.x, y: grid.y };
  const radiusMm = snapRadiusMm(options.scale);
  const usedLineIds = new Set<string>();
  for (let pass = 0; pass < 2; pass += 1) {
    const hit = findBestFaceSnap(current, lines, radiusMm, usedLineIds);
    if (hit === null) {
      break;
    }
    usedLineIds.add(hit.lineId);
    current = applyFaceSnap(current, hit);
  }
  return current;
}
