import assert from "node:assert/strict";
import { test } from "node:test";

import {
  snapRadiusMm,
  wallCorners,
  type PlanLine,
  type PlanObject,
} from "./plan-drawing";
import { snapFreeObjectToWalls, wallLineWithJoins } from "./plan-snap";

function wall(
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): PlanLine {
  return { id, x1, y1, x2, y2, thicknessMm: 220 };
}

function cupboard(id: string, x: number, y: number): PlanObject {
  return {
    id,
    kind: "cupboard",
    x,
    y,
    widthMm: 600,
    depthMm: 600,
    rotationDeg: 0,
    facing: 1,
    hand: "left",
  };
}

function pointInConvexPolygon(
  px: number,
  py: number,
  corners: { x: number; y: number }[],
): boolean {
  let sign = 0;
  const count = corners.length;
  for (let index = 0; index < count; index += 1) {
    const start = corners[index];
    const end = corners[(index + 1) % count];
    if (start === undefined || end === undefined) {
      continue;
    }
    const cross =
      (end.x - start.x) * (py - start.y) - (end.y - start.y) * (px - start.x);
    if (Math.abs(cross) <= 1e-6) {
      continue;
    }
    const nextSign = Math.sign(cross);
    if (sign !== 0 && nextSign !== sign) {
      return false;
    }
    sign = nextSign;
  }
  return true;
}

function assertClose(actual: number, expected: number, label: string) {
  assert.ok(
    Math.abs(actual - expected) < 1e-6,
    `${label}: expected ${expected}, got ${actual}`,
  );
}

test("L-corner two 220 mm walls: outer notch fills, isolated wall unchanged", () => {
  const horizontal = wall("h", 0, 0, 4000, 0);
  const vertical = wall("v", 0, 0, 0, 4000);
  const joinedH = wallLineWithJoins(horizontal, [horizontal, vertical]);
  const joinedV = wallLineWithJoins(vertical, [horizontal, vertical]);

  assertClose(joinedH.x1, -110, "joined H x1");
  assertClose(joinedH.y1, 0, "joined H y1");
  assertClose(joinedH.x2, 4000, "joined H x2");
  assertClose(joinedH.y2, 0, "joined H y2");
  assertClose(joinedV.x1, 0, "joined V x1");
  assertClose(joinedV.y1, -110, "joined V y1");
  assertClose(joinedV.x2, 0, "joined V x2");
  assertClose(joinedV.y2, 4000, "joined V y2");
  assert.equal(joinedH.id, "h");
  assert.equal(joinedH.thicknessMm, 220);
  assert.equal(joinedV.id, "v");

  const outer = { x: -110, y: -110 };
  const inner = { x: 110, y: 110 };
  const coversOuter =
    pointInConvexPolygon(outer.x, outer.y, wallCorners(joinedH)) ||
    pointInConvexPolygon(outer.x, outer.y, wallCorners(joinedV));
  const coversInner =
    pointInConvexPolygon(inner.x, inner.y, wallCorners(joinedH)) ||
    pointInConvexPolygon(inner.x, inner.y, wallCorners(joinedV));
  assert.equal(coversOuter, true);
  assert.equal(coversInner, true);

  const isolated = wall("alone", 0, 0, 4000, 0);
  const unchanged = wallLineWithJoins(isolated, [isolated]);
  assert.equal(unchanged.x1, 0);
  assert.equal(unchanged.y1, 0);
  assert.equal(unchanged.x2, 4000);
  assert.equal(unchanged.y2, 0);
});

test("T-stem into south wall extends to far face y=-110", () => {
  const south = wall("south", 0, 0, 4000, 0);
  const stem = wall("stem", 2000, 0, 2000, 1800);
  const joined = wallLineWithJoins(stem, [south, stem]);
  assertClose(joined.x1, 2000, "stem x1");
  assertClose(joined.y1, -110, "stem y1 far face");
  assertClose(joined.x2, 2000, "stem x2");
  assertClose(joined.y2, 1800, "stem y2");
});

test("T-stem starting on near face extends through to y=-110", () => {
  const south = wall("south", 0, 0, 4000, 0);
  const stem = wall("stem", 2000, 110, 2000, 1800);
  const joined = wallLineWithJoins(stem, [south, stem]);
  assertClose(joined.x1, 2000, "stem x1");
  assertClose(joined.y1, -110, "stem y1 far face");
  assertClose(joined.x2, 2000, "stem x2");
  assertClose(joined.y2, 1800, "stem y2");
});

test("600×600 cupboard snaps flush to a 220 mm south wall", () => {
  const south = wall("south", 0, 0, 4000, 0);
  const options = { gridMm: 100, scale: 0.06 };

  const near = snapFreeObjectToWalls(cupboard("a", 900, 400), [south], options);
  assertClose(near.x, 900, "near x");
  assertClose(near.y, 410, "near y flush");
  assert.equal(near.widthMm, 600);
  assert.equal(near.depthMm, 600);
  assert.equal(near.kind, "cupboard");

  const farther = snapFreeObjectToWalls(
    cupboard("b", 2500, 500),
    [south],
    options,
  );
  assertClose(farther.x, 2500, "farther x");
  assertClose(farther.y, 410, "farther y flush");

  const overlapping = snapFreeObjectToWalls(
    cupboard("c", 900, 200),
    [south],
    options,
  );
  assertClose(overlapping.x, 900, "overlap x");
  assertClose(overlapping.y, 410, "overlap y pushed out");

  const distant = snapFreeObjectToWalls(
    cupboard("d", 900, 2000),
    [south],
    options,
  );
  assertClose(distant.x, 900, "distant x");
  assertClose(distant.y, 2000, "distant y stays grid-snapped");
});

test("cupboard in a corner snaps flush to both 220 mm walls", () => {
  const south = wall("south", 0, 0, 4000, 0);
  const west = wall("west", 0, 0, 0, 4000);
  const snapped = snapFreeObjectToWalls(
    cupboard("corner", 400, 400),
    [south, west],
    { gridMm: 100, scale: 0.06 },
  );
  assertClose(snapped.x, 410, "corner x");
  assertClose(snapped.y, 410, "corner y");
});

test("snapRadiusMm has a 150 mm zoom-in floor", () => {
  assert.ok(snapRadiusMm(1, 12) >= 150);
  assertClose(snapRadiusMm(1, 12), 150, "zoomed-in floor");
  assert.ok(Math.abs(snapRadiusMm(0.06, 12) - 200) < 0.01);
});
