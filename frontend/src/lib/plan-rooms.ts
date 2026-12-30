import type { PlanLine, PlanRoom } from "@/lib/plan-drawing";

export type PlanPoint = { x: number; y: number };

export type RoomFace = {
  polygon: PlanPoint[];
};

export type ResolvedPlanRoom = PlanRoom & {
  polygon: PlanPoint[] | null;
};

const VERTEX_SNAP_MM = 1;
const MIN_ROOM_AREA_MM2 = 10_000;
const MIN_EDGE_LENGTH_MM = 0.5;
const COLLINEAR_EPS = 1e-6;

export function pointInPolygon(
  point: PlanPoint,
  polygon: readonly PlanPoint[],
): boolean {
  const n = polygon.length;
  if (n < 3) {
    return false;
  }
  let inside = false;
  let j = n - 1;
  for (let i = 0; i < n; i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    if (a === undefined || b === undefined) {
      j = i;
      continue;
    }
    if (a.y > point.y !== b.y > point.y) {
      const xIntersect =
        ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
      if (point.x < xIntersect) {
        inside = !inside;
      }
    }
    j = i;
  }
  return inside;
}

export function nextRoomName(rooms: readonly Pick<PlanRoom, "name">[]): string {
  const used = new Set<number>();
  for (const room of rooms) {
    const match = /^Room (\d+)$/.exec(room.name.trim());
    if (match === null) {
      continue;
    }
    const value = Number(match[1]);
    if (Number.isInteger(value) && value > 0) {
      used.add(value);
    }
  }
  let next = 1;
  while (used.has(next)) {
    next += 1;
  }
  return `Room ${next}`;
}

export function createPlanRoom({
  seedX,
  seedY,
  existing,
}: {
  seedX: number;
  seedY: number;
  existing: readonly Pick<PlanRoom, "name">[];
}): PlanRoom {
  return {
    id: crypto.randomUUID(),
    name: nextRoomName(existing),
    seedX,
    seedY,
    coveringId: null,
  };
}

export function detectRoomFaces(lines: readonly PlanLine[]): RoomFace[] {
  const segments = splitSegments(snapLineEndpoints(lines));
  const graph = buildGraph(segments);
  const faces = walkFaces(graph);
  if (faces.length === 0) {
    return [];
  }

  let outerIndex = 0;
  let largestAbs = -1;
  let outerSigned = 0;
  for (let index = 0; index < faces.length; index += 1) {
    const face = faces[index];
    if (face === undefined) {
      continue;
    }
    const abs = Math.abs(face.area);
    if (
      abs > largestAbs ||
      (abs === largestAbs && face.area < outerSigned)
    ) {
      largestAbs = abs;
      outerSigned = face.area;
      outerIndex = index;
    }
  }

  const rooms: RoomFace[] = [];
  for (let index = 0; index < faces.length; index += 1) {
    const face = faces[index];
    if (face === undefined) {
      continue;
    }
    if (index === outerIndex) {
      continue;
    }
    if (face.area <= 0) {
      continue;
    }
    if (Math.abs(face.area) < MIN_ROOM_AREA_MM2) {
      continue;
    }
    if (face.polygon.length < 3) {
      continue;
    }
    rooms.push({ polygon: face.polygon });
  }
  return rooms;
}

export function faceContainingPoint(
  lines: readonly PlanLine[],
  x: number,
  y: number,
): RoomFace | null {
  const point = { x, y };
  for (const face of detectRoomFaces(lines)) {
    if (pointInPolygon(point, face.polygon)) {
      return face;
    }
  }
  return null;
}

export function resolveRooms(
  rooms: readonly PlanRoom[],
  lines: readonly PlanLine[],
): ResolvedPlanRoom[] {
  const faces = detectRoomFaces(lines);
  const claimed = new Set<number>();
  return rooms.map((room) => {
    const seed = { x: room.seedX, y: room.seedY };
    const faceIndex = faces.findIndex((face) =>
      pointInPolygon(seed, face.polygon),
    );
    if (faceIndex < 0) {
      return { ...room, polygon: null };
    }
    if (claimed.has(faceIndex)) {
      return { ...room, polygon: null };
    }
    claimed.add(faceIndex);
    const face = faces[faceIndex];
    if (face === undefined) {
      return { ...room, polygon: null };
    }
    return { ...room, polygon: face.polygon };
  });
}

export function findRoomAtPoint(
  x: number,
  y: number,
  rooms: readonly ResolvedPlanRoom[],
): ResolvedPlanRoom | null {
  const point = { x, y };
  for (let index = rooms.length - 1; index >= 0; index -= 1) {
    const room = rooms[index];
    if (room === undefined || room.polygon === null) {
      continue;
    }
    if (pointInPolygon(point, room.polygon)) {
      return room;
    }
  }
  return null;
}

type RawSegment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

type GraphVertex = {
  id: number;
  x: number;
  y: number;
  neighbors: number[];
};

type Graph = {
  vertices: GraphVertex[];
};

type WalkedFace = {
  polygon: PlanPoint[];
  area: number;
};

function snapLineEndpoints(lines: readonly PlanLine[]): RawSegment[] {
  const vertices: PlanPoint[] = [];
  function snapPoint(x: number, y: number): PlanPoint {
    for (const existing of vertices) {
      if (Math.hypot(existing.x - x, existing.y - y) <= VERTEX_SNAP_MM) {
        return existing;
      }
    }
    const created = { x, y };
    vertices.push(created);
    return created;
  }

  const segments: RawSegment[] = [];
  for (const line of lines) {
    const start = snapPoint(line.x1, line.y1);
    const end = snapPoint(line.x2, line.y2);
    if (Math.hypot(end.x - start.x, end.y - start.y) < MIN_EDGE_LENGTH_MM) {
      continue;
    }
    segments.push({
      x1: start.x,
      y1: start.y,
      x2: end.x,
      y2: end.y,
    });
  }
  return segments;
}

function splitSegments(segments: RawSegment[]): RawSegment[] {
  const pointsOnSeg: PlanPoint[][] = segments.map((segment) => [
    { x: segment.x1, y: segment.y1 },
    { x: segment.x2, y: segment.y2 },
  ]);

  function addPoint(index: number, point: PlanPoint) {
    const list = pointsOnSeg[index];
    if (list === undefined) {
      return;
    }
    for (const existing of list) {
      if (Math.hypot(existing.x - point.x, existing.y - point.y) <= VERTEX_SNAP_MM) {
        return;
      }
    }
    list.push(point);
  }

  for (let i = 0; i < segments.length; i += 1) {
    const a = segments[i];
    if (a === undefined) {
      continue;
    }
    for (let j = i + 1; j < segments.length; j += 1) {
      const b = segments[j];
      if (b === undefined) {
        continue;
      }
      const crossing = properIntersection(a, b);
      if (crossing !== null) {
        addPoint(i, crossing);
        addPoint(j, crossing);
      }
      addTJunctions(a, b, (point, onA) => {
        addPoint(onA ? i : j, point);
      });
    }
  }

  const split: RawSegment[] = [];
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const points = pointsOnSeg[index];
    if (segment === undefined || points === undefined) {
      continue;
    }
    const dx = segment.x2 - segment.x1;
    const dy = segment.y2 - segment.y1;
    const lenSq = dx * dx + dy * dy;
    const ordered = [...points].sort((left, right) => {
      const tLeft =
        lenSq === 0
          ? 0
          : ((left.x - segment.x1) * dx + (left.y - segment.y1) * dy) / lenSq;
      const tRight =
        lenSq === 0
          ? 0
          : ((right.x - segment.x1) * dx + (right.y - segment.y1) * dy) / lenSq;
      return tLeft - tRight;
    });
    for (let k = 0; k < ordered.length - 1; k += 1) {
      const start = ordered[k];
      const end = ordered[k + 1];
      if (start === undefined || end === undefined) {
        continue;
      }
      if (Math.hypot(end.x - start.x, end.y - start.y) < MIN_EDGE_LENGTH_MM) {
        continue;
      }
      split.push({
        x1: start.x,
        y1: start.y,
        x2: end.x,
        y2: end.y,
      });
    }
  }
  return split;
}

function properIntersection(
  a: RawSegment,
  b: RawSegment,
): PlanPoint | null {
  const dax = a.x2 - a.x1;
  const day = a.y2 - a.y1;
  const dbx = b.x2 - b.x1;
  const dby = b.y2 - b.y1;
  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) <= COLLINEAR_EPS) {
    return null;
  }
  const t = ((b.x1 - a.x1) * dby - (b.y1 - a.y1) * dbx) / denom;
  const u = ((b.x1 - a.x1) * day - (b.y1 - a.y1) * dax) / denom;
  if (t <= 1e-4 || t >= 1 - 1e-4 || u <= 1e-4 || u >= 1 - 1e-4) {
    return null;
  }
  return {
    x: a.x1 + t * dax,
    y: a.y1 + t * day,
  };
}

function addTJunctions(
  a: RawSegment,
  b: RawSegment,
  add: (point: PlanPoint, onA: boolean) => void,
) {
  considerEndpointOnSegment(a.x1, a.y1, b, (point) => add(point, false));
  considerEndpointOnSegment(a.x2, a.y2, b, (point) => add(point, false));
  considerEndpointOnSegment(b.x1, b.y1, a, (point) => add(point, true));
  considerEndpointOnSegment(b.x2, b.y2, a, (point) => add(point, true));
}

function considerEndpointOnSegment(
  x: number,
  y: number,
  segment: RawSegment,
  add: (point: PlanPoint) => void,
) {
  const dx = segment.x2 - segment.x1;
  const dy = segment.y2 - segment.y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return;
  }
  const t = ((x - segment.x1) * dx + (y - segment.y1) * dy) / lenSq;
  if (t <= 1e-4 || t >= 1 - 1e-4) {
    return;
  }
  const projX = segment.x1 + t * dx;
  const projY = segment.y1 + t * dy;
  if (Math.hypot(x - projX, y - projY) > VERTEX_SNAP_MM) {
    return;
  }
  add({ x: projX, y: projY });
}

function buildGraph(segments: RawSegment[]): Graph {
  const vertices: GraphVertex[] = [];

  function vertexId(x: number, y: number): number {
    for (const vertex of vertices) {
      if (Math.hypot(vertex.x - x, vertex.y - y) <= VERTEX_SNAP_MM) {
        return vertex.id;
      }
    }
    const id = vertices.length;
    vertices.push({ id, x, y, neighbors: [] });
    return id;
  }

  function link(a: number, b: number) {
    const left = vertices[a];
    const right = vertices[b];
    if (left === undefined || right === undefined || a === b) {
      return;
    }
    if (!left.neighbors.includes(b)) {
      left.neighbors.push(b);
    }
    if (!right.neighbors.includes(a)) {
      right.neighbors.push(a);
    }
  }

  for (const segment of segments) {
    const start = vertexId(segment.x1, segment.y1);
    const end = vertexId(segment.x2, segment.y2);
    link(start, end);
  }

  return { vertices };
}

function walkFaces(graph: Graph): WalkedFace[] {
  const used = new Set<string>();
  const faces: WalkedFace[] = [];
  const { vertices } = graph;

  function edgeKey(from: number, to: number): string {
    return `${from}->${to}`;
  }

  function nextOutgoing(from: number, to: number): number | null {
    const vertex = vertices[to];
    if (vertex === undefined || vertex.neighbors.length === 0) {
      return null;
    }
    const ordered = [...vertex.neighbors].sort((leftId, rightId) => {
      const left = vertices[leftId];
      const right = vertices[rightId];
      if (left === undefined || right === undefined) {
        return 0;
      }
      const leftAngle = Math.atan2(left.y - vertex.y, left.x - vertex.x);
      const rightAngle = Math.atan2(right.y - vertex.y, right.x - vertex.x);
      return leftAngle - rightAngle;
    });
    const index = ordered.indexOf(from);
    if (index < 0) {
      return null;
    }
    const nextIndex = (index - 1 + ordered.length) % ordered.length;
    return ordered[nextIndex] ?? null;
  }

  for (const vertex of vertices) {
    for (const neighbor of vertex.neighbors) {
      const startFrom = vertex.id;
      const startTo = neighbor;
      const startKey = edgeKey(startFrom, startTo);
      if (used.has(startKey)) {
        continue;
      }

      const polygon: PlanPoint[] = [];
      let from = startFrom;
      let to = startTo;
      let closed = false;
      const maxSteps = vertices.length * 4 + 4;
      for (let step = 0; step < maxSteps; step += 1) {
        const key = edgeKey(from, to);
        if (used.has(key) && step > 0) {
          break;
        }
        used.add(key);
        const origin = vertices[from];
        if (origin === undefined) {
          break;
        }
        polygon.push({ x: origin.x, y: origin.y });
        const next = nextOutgoing(from, to);
        if (next === null) {
          break;
        }
        from = to;
        to = next;
        if (from === startFrom && to === startTo) {
          closed = true;
          break;
        }
      }

      if (!closed || polygon.length < 3) {
        continue;
      }
      const simplified = simplifyPolygon(polygon);
      if (simplified.length < 3) {
        continue;
      }
      faces.push({
        polygon: simplified,
        area: signedArea(simplified),
      });
    }
  }

  return faces;
}

function simplifyPolygon(polygon: PlanPoint[]): PlanPoint[] {
  const cleaned: PlanPoint[] = [];
  for (const point of polygon) {
    const prev = cleaned[cleaned.length - 1];
    if (
      prev !== undefined &&
      Math.hypot(prev.x - point.x, prev.y - point.y) <= VERTEX_SNAP_MM
    ) {
      continue;
    }
    cleaned.push(point);
  }
  if (cleaned.length >= 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (
      first !== undefined &&
      last !== undefined &&
      Math.hypot(first.x - last.x, first.y - last.y) <= VERTEX_SNAP_MM
    ) {
      cleaned.pop();
    }
  }
  return cleaned;
}

function signedArea(polygon: readonly PlanPoint[]): number {
  let area = 0;
  const n = polygon.length;
  for (let index = 0; index < n; index += 1) {
    const a = polygon[index];
    const b = polygon[(index + 1) % n];
    if (a === undefined || b === undefined) {
      continue;
    }
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}
