"use client";

import * as React from "react";

import { PlanGrid } from "@/components/plans/plan-grid";
import { PlanLinesLayer } from "@/components/plans/plan-lines-layer";
import { PlanObjectsLayer } from "@/components/plans/plan-objects-layer";
import { PlanRoomsLayer } from "@/components/plans/plan-rooms-layer";
import type { PlanToolId } from "@/components/plans/plan-toolbar";
import type { FloorCovering } from "@/lib/floor-coverings";
import {
  canSetObjectHeight,
  catalogItem,
  createPlanObject,
  findObjectAtPoint,
  findObjectIdsInRect,
  FREE_ROTATION_HANDLE_SNAP_DEG,
  isOpeningKind,
  objectHeightMm,
  resizeObjectFromHandle,
  rotationDegFromCenterToPoint,
  setObjectRotation,
  sitsOnWallFace,
  snapOpeningToWall,
  wallFacingFromPoint,
  wallFixtureFaceCenter,
  wallSnapKeepsCatalogSize,
  withStackedApplianceElevation,
  type PlanObjectResizeHandle,
} from "@/lib/plan-catalog";
import {
  DEFAULT_GRID_MM,
  MIN_LINE_LENGTH_MM,
  collectLineEndpoints,
  findLineAtPoint,
  findLineIdsInRect,
  isLineLocked,
  isObjectLocked,
  lineLengthMm,
  screenToWorld,
  snapRadiusMm,
  snapWorldPoint,
  translateObject,
  translateShape,
  updateLineEndpoint,
  zoomAtPoint,
  type PlanCatalogKind,
  type PlanDrawingDocument,
  type PlanFacing,
  type PlanHand,
  type PlanLine,
  type PlanObject,
  type PlanViewState,
} from "@/lib/plan-drawing";
import {
  createPlanRoom,
  faceContainingPoint,
  findRoomAtPoint,
  pointInPolygon,
  resolveRooms,
} from "@/lib/plan-rooms";
import { snapFreeObjectToWalls, wallLineWithJoins } from "@/lib/plan-snap";
import { cn } from "cn";

const WHEEL_ZOOM_FACTOR = 1.12;

function isDrawTool(tool: PlanToolId): boolean {
  return tool === "wall";
}

type PlanCanvasProps = {
  view: PlanViewState;
  onViewChange: (view: PlanViewState) => void;
  activeTool: PlanToolId;
  placeKind: PlanCatalogKind | null;
  previewRotationDeg: number;
  previewFacing: PlanFacing;
  previewHand: PlanHand;
  drawing: PlanDrawingDocument;
  selectedIds: readonly string[];
  onDrawingChange: (drawing: PlanDrawingDocument) => void;
  onSelectedIdsChange: (ids: string[]) => void;
  onPreviewRotationDegChange: (rotationDeg: number) => void;
  rightAngle: boolean;
  wallThicknessMm: number;
  coverings?: readonly FloorCovering[];
  onObjectPlaced?: (kind: PlanCatalogKind) => void;
  className?: string;
};

type EndpointDrag = {
  pointerId: number;
  lineId: string;
  endpoint: "start" | "end";
};

type ShapeDrag = {
  pointerId: number;
  lineOrigins: PlanLine[];
  objectOrigins: PlanObject[];
  anchorKind: "line" | "object";
  anchorLine: PlanLine | null;
  anchorObject: PlanObject | null;
  grabX: number;
  grabY: number;
};

type MarqueeDrag = {
  pointerId: number;
  x1: number;
  y1: number;
  baseIds: string[];
};

type ObjectRotateDrag = {
  pointerId: number;
  objectId: string;
};

type ObjectResizeDrag = {
  pointerId: number;
  objectId: string;
  handle: PlanObjectResizeHandle;
};

export function PlanCanvas({
  view,
  onViewChange,
  activeTool,
  placeKind,
  previewRotationDeg,
  previewFacing,
  previewHand,
  drawing,
  selectedIds,
  onDrawingChange,
  onSelectedIdsChange,
  onPreviewRotationDegChange,
  rightAngle,
  wallThicknessMm,
  coverings = [],
  onObjectPlaced,
  className,
}: PlanCanvasProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const [size, setSize] = React.useState({ width: 0, height: 0 });
  const [previewLine, setPreviewLine] = React.useState<PlanLine | null>(null);

  const panRef = React.useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);

  const lineAnchorRef = React.useRef<{ x: number; y: number } | null>(null);
  const linePointerRef = React.useRef<{
    pointerId: number;
    moved: boolean;
  } | null>(null);

  const endpointDragRef = React.useRef<EndpointDrag | null>(null);
  const objectRotateDragRef = React.useRef<ObjectRotateDrag | null>(null);
  const objectResizeDragRef = React.useRef<ObjectResizeDrag | null>(null);
  const shapeDragRef = React.useRef<ShapeDrag | null>(null);
  const marqueeRef = React.useRef<MarqueeDrag | null>(null);
  const [marquee, setMarquee] = React.useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [isMovingShape, setIsMovingShape] = React.useState(false);
  const [placeCursor, setPlaceCursor] = React.useState<{
    x: number;
    y: number;
  } | null>(null);
  const [hoveredSocket, setHoveredSocket] = React.useState<{
    heightMm: number;
    screenX: number;
    screenY: number;
  } | null>(null);
  const [roomHint, setRoomHint] = React.useState<string | null>(null);

  const drawingRef = React.useRef(drawing);
  drawingRef.current = drawing;
  const viewRef = React.useRef(view);
  viewRef.current = view;
  const activeToolRef = React.useRef(activeTool);
  activeToolRef.current = activeTool;
  const thicknessRef = React.useRef(wallThicknessMm);
  thicknessRef.current = wallThicknessMm;
  const selectedIdsRef = React.useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const placeKindRef = React.useRef(placeKind);
  placeKindRef.current = placeKind;
  const previewRotationRef = React.useRef(previewRotationDeg);
  previewRotationRef.current = previewRotationDeg;
  const previewFacingRef = React.useRef(previewFacing);
  previewFacingRef.current = previewFacing;
  const previewHandRef = React.useRef(previewHand);
  previewHandRef.current = previewHand;
  const rightAngleRef = React.useRef(rightAngle);
  rightAngleRef.current = rightAngle;
  const pointerClientRef = React.useRef<{
    x: number;
    y: number;
    ctrl: boolean;
  } | null>(null);

  React.useEffect(() => {
    if (!isDrawTool(activeTool)) {
      lineAnchorRef.current = null;
      linePointerRef.current = null;
      setPreviewLine(null);
    }
  }, [activeTool]);

  React.useEffect(() => {
    if (placeKind === null) {
      setPlaceCursor(null);
    }
  }, [placeKind]);

  React.useEffect(() => {
    if (activeTool !== "room") {
      setRoomHint(null);
    }
  }, [activeTool]);

  React.useEffect(() => {
    const element = containerRef.current;
    if (element === null) {
      return;
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry === undefined) {
        return;
      }
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  const refreshPreviewRef = React.useRef<
    (orthogonal: boolean, joinShapes?: boolean) => void
  >(() => {});
  refreshPreviewRef.current = (orthogonal: boolean, joinShapes = true) => {
    if (!isDrawTool(activeToolRef.current)) {
      return;
    }
    const anchor = lineAnchorRef.current;
    const pointer = pointerClientRef.current;
    if (
      anchor === null ||
      pointer === null ||
      linePointerRef.current === null
    ) {
      return;
    }
    const end = snappedPoint(pointer.x, pointer.y, {
      anchor,
      orthogonal,
      joinShapes,
    });
    if (end === null) {
      return;
    }
    setPreviewLine(previewFrom(anchor.x, anchor.y, end.x, end.y));
  };

  React.useEffect(() => {
    function onControl(event: KeyboardEvent) {
      if (event.key !== "Control") {
        return;
      }
      refreshPreviewRef.current(rightAngleRef.current, true);
    }
    window.addEventListener("keydown", onControl);
    window.addEventListener("keyup", onControl);
    return () => {
      window.removeEventListener("keydown", onControl);
      window.removeEventListener("keyup", onControl);
    };
  }, []);

  React.useEffect(() => {
    refreshPreviewRef.current(rightAngle, true);
  }, [rightAngle]);

  React.useEffect(() => {
    const container = containerRef.current;
    if (container === null) {
      return;
    }
    function onWheel(event: WheelEvent) {
      const target = containerRef.current;
      if (target === null) {
        return;
      }
      event.preventDefault();
      const rect = target.getBoundingClientRect();
      const screenX = event.clientX - rect.left;
      const screenY = event.clientY - rect.top;
      const factor =
        event.deltaY < 0 ? WHEEL_ZOOM_FACTOR : 1 / WHEEL_ZOOM_FACTOR;
      onViewChange(zoomAtPoint(viewRef.current, screenX, screenY, factor));
    }
    container.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      container.removeEventListener("wheel", onWheel);
    };
  }, [onViewChange]);

  function getSvgRect(): DOMRect | null {
    return svgRef.current?.getBoundingClientRect() ?? null;
  }

  function worldPoint(
    clientX: number,
    clientY: number,
  ): { x: number; y: number } | null {
    const rect = getSvgRect();
    if (rect === null) {
      return null;
    }
    return screenToWorld(clientX, clientY, rect, viewRef.current);
  }

  function snappedPoint(
    clientX: number,
    clientY: number,
    options: {
      anchor?: { x: number; y: number } | null;
      orthogonal?: boolean;
      joinShapes?: boolean;
      exceptLineId?: string;
    } = {},
  ): { x: number; y: number } | null {
    const world = worldPoint(clientX, clientY);
    if (world === null) {
      return null;
    }
    const currentDrawing = drawingRef.current;
    const currentView = viewRef.current;
    const shift = options.orthogonal ?? false;
    const endpoints = collectLineEndpoints(
      currentDrawing.lines,
      options.exceptLineId,
    );
    return snapWorldPoint(world.x, world.y, {
      gridMm: currentDrawing.gridMm,
      scale: currentView.scale,
      endpoints,
      anchor: options.anchor ?? null,
      orthogonal: shift,
      joinShapes: options.joinShapes ?? false,
      joinLines: currentDrawing.lines,
      exceptLineId: options.exceptLineId,
    });
  }

  function hitExtraMm(): number {
    return snapRadiusMm(viewRef.current.scale, 10);
  }

  function findHitAtPoint(worldX: number, worldY: number) {
    const extraMm = hitExtraMm();
    const currentDrawing = drawingRef.current;
    const objectHit = findObjectAtPoint(
      worldX,
      worldY,
      currentDrawing.objects,
      extraMm,
    );
    if (objectHit !== null) {
      return { kind: "object" as const, object: objectHit };
    }
    const lines = currentDrawing.lines;
    const lineHit = findLineAtPoint(worldX, worldY, lines, extraMm, (line) =>
      wallLineWithJoins(line, lines),
    );
    if (lineHit !== null) {
      return { kind: "line" as const, line: lineHit };
    }
    const resolved = resolveRooms(
      currentDrawing.rooms ?? [],
      currentDrawing.lines,
    );
    const roomHit = findRoomAtPoint(worldX, worldY, resolved);
    if (roomHit !== null) {
      return { kind: "room" as const, room: roomHit };
    }
    return null;
  }

  function catalogPreviewAt(
    worldX: number,
    worldY: number,
    kind: PlanCatalogKind,
  ): PlanObject | null {
    const item = catalogItem(kind);
    const rotationDeg = previewRotationRef.current;
    const facing = previewFacingRef.current;
    const hand = previewHandRef.current;
    const currentDrawing = drawingRef.current;
    const currentView = viewRef.current;

    if (item.placement === "wall") {
      const defaults = createPlanObject(kind, worldX, worldY);
      const snap = snapOpeningToWall({
        x: worldX,
        y: worldY,
        lines: currentDrawing.lines,
        scale:
          kind === "light-wall"
            ? Math.min(currentView.scale, 0.02)
            : currentView.scale,
        gridMm: currentDrawing.gridMm,
        rotationDeg,
        widthMm: defaults.widthMm,
      });
      const nextFacing =
        sitsOnWallFace(kind) && snap.snapped
          ? wallFacingFromPoint({
              x: worldX,
              y: worldY,
              wallX: snap.x,
              wallY: snap.y,
              rotationDeg: snap.rotationDeg,
            })
          : facing;
      const depthMm = wallSnapKeepsCatalogSize(kind)
        ? defaults.depthMm
        : snap.depthMm;
      const center =
        sitsOnWallFace(kind) && snap.snapped
          ? wallFixtureFaceCenter({
              wallX: snap.x,
              wallY: snap.y,
              rotationDeg: snap.rotationDeg,
              wallThicknessMm: snap.depthMm,
              fixtureDepthMm: depthMm,
              facing: nextFacing,
            })
          : { x: snap.x, y: snap.y };
      return {
        ...defaults,
        x: center.x,
        y: center.y,
        rotationDeg: snap.rotationDeg,
        depthMm,
        facing: nextFacing,
        hand,
      };
    }

    const snapped = snapWorldPoint(worldX, worldY, {
      gridMm: currentDrawing.gridMm,
      scale: currentView.scale,
    });
    const base = createPlanObject(kind, snapped.x, snapped.y);
    const preview = {
      ...base,
      rotationDeg,
      facing,
      hand,
    };
    const wallSnapped = snapFreeObjectToWalls(preview, currentDrawing.lines, {
      gridMm: currentDrawing.gridMm,
      scale: currentView.scale,
    });
    return withStackedApplianceElevation(wallSnapped, currentDrawing.objects);
  }

  function previewFrom(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): PlanLine {
    return {
      id: "preview",
      x1,
      y1,
      x2,
      y2,
      thicknessMm: thicknessRef.current,
    };
  }

  function addLine(x1: number, y1: number, x2: number, y2: number) {
    const candidate: PlanLine = {
      id: crypto.randomUUID(),
      x1,
      y1,
      x2,
      y2,
      thicknessMm: thicknessRef.current,
    };
    if (lineLengthMm(candidate) < MIN_LINE_LENGTH_MM) {
      return;
    }
    const current = drawingRef.current;
    onDrawingChange({
      ...current,
      lines: [...current.lines, candidate],
    });
    onSelectedIdsChange([candidate.id]);
  }

  function placeCatalogAt(worldX: number, worldY: number) {
    const kind = placeKindRef.current;
    if (kind === null) {
      return;
    }
    const preview = catalogPreviewAt(worldX, worldY, kind);
    if (preview === null) {
      return;
    }
    const placed: PlanObject = {
      ...preview,
      id: crypto.randomUUID(),
    };
    const current = drawingRef.current;
    onDrawingChange({
      ...current,
      objects: [...current.objects, placed],
    });
    onSelectedIdsChange([placed.id]);
    onObjectPlaced?.(kind);
  }

  function removeLine(lineId: string) {
    const current = drawingRef.current;
    onDrawingChange({
      ...current,
      lines: current.lines.filter((line) => line.id !== lineId),
    });
    if (selectedIdsRef.current.includes(lineId)) {
      onSelectedIdsChange(selectedIdsRef.current.filter((id) => id !== lineId));
    }
  }

  function removeObject(objectId: string) {
    const current = drawingRef.current;
    onDrawingChange({
      ...current,
      objects: current.objects.filter((object) => object.id !== objectId),
    });
    if (selectedIdsRef.current.includes(objectId)) {
      onSelectedIdsChange(
        selectedIdsRef.current.filter((id) => id !== objectId),
      );
    }
  }

  function removeRoom(roomId: string) {
    const current = drawingRef.current;
    onDrawingChange({
      ...current,
      rooms: (current.rooms ?? []).filter((room) => room.id !== roomId),
    });
    if (selectedIdsRef.current.includes(roomId)) {
      onSelectedIdsChange(selectedIdsRef.current.filter((id) => id !== roomId));
    }
  }

  function applyRoomToolAt(worldX: number, worldY: number) {
    const current = drawingRef.current;
    const face = faceContainingPoint(current.lines, worldX, worldY);
    if (face === null) {
      setRoomHint("No closed room here — walls must form a loop");
      return;
    }
    const existingRoom = (current.rooms ?? []).find((room) =>
      pointInPolygon({ x: room.seedX, y: room.seedY }, face.polygon),
    );
    if (existingRoom !== undefined) {
      setRoomHint(null);
      onSelectedIdsChange([existingRoom.id]);
      return;
    }
    const created = createPlanRoom({
      seedX: worldX,
      seedY: worldY,
      existing: current.rooms ?? [],
    });
    onDrawingChange({
      ...current,
      rooms: [...(current.rooms ?? []), created],
    });
    onSelectedIdsChange([created.id]);
    setRoomHint(null);
  }

  function toggleSelection(id: string) {
    const current = selectedIdsRef.current;
    if (current.includes(id)) {
      onSelectedIdsChange(current.filter((entry) => entry !== id));
      return;
    }
    onSelectedIdsChange([...current, id]);
  }

  function selectionInRect(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    baseIds: readonly string[],
  ): string[] {
    const lineHits = findLineIdsInRect(
      drawingRef.current.lines,
      x1,
      y1,
      x2,
      y2,
    );
    const objectHits = findObjectIdsInRect(
      drawingRef.current.objects,
      x1,
      y1,
      x2,
      y2,
    );
    const merged = [...baseIds];
    for (const id of [...lineHits, ...objectHits]) {
      if (!merged.includes(id)) {
        merged.push(id);
      }
    }
    return merged;
  }

  function applyShapeDragDelta(
    dx: number,
    dy: number,
    shapeDrag: ShapeDrag,
  ): void {
    const lineOriginById = new Map(
      shapeDrag.lineOrigins.map((line) => [line.id, line]),
    );
    const objectOriginById = new Map(
      shapeDrag.objectOrigins.map((object) => [object.id, object]),
    );
    const currentDrawing = drawingRef.current;
    const currentView = viewRef.current;

    let nextObjects = currentDrawing.objects.map((object) => {
      const origin = objectOriginById.get(object.id);
      return origin === undefined ? object : translateObject(origin, dx, dy);
    });

    if (
      shapeDrag.lineOrigins.length === 0 &&
      shapeDrag.objectOrigins.length === 1
    ) {
      const sole = shapeDrag.objectOrigins[0];
      if (sole !== undefined && isOpeningKind(sole.kind)) {
        const moved = translateObject(sole, dx, dy);
        const snap = snapOpeningToWall({
          x: moved.x,
          y: moved.y,
          lines: currentDrawing.lines,
          scale:
            sole.kind === "light-wall"
              ? Math.min(currentView.scale, 0.02)
              : currentView.scale,
          gridMm: currentDrawing.gridMm,
          rotationDeg: moved.rotationDeg,
          widthMm: moved.widthMm,
        });
        if (snap.snapped) {
          const depthMm = wallSnapKeepsCatalogSize(sole.kind)
            ? moved.depthMm
            : snap.depthMm;
          const center = sitsOnWallFace(sole.kind)
            ? wallFixtureFaceCenter({
                wallX: snap.x,
                wallY: snap.y,
                rotationDeg: snap.rotationDeg,
                wallThicknessMm: snap.depthMm,
                fixtureDepthMm: depthMm,
                facing: moved.facing,
              })
            : { x: snap.x, y: snap.y };
          nextObjects = currentDrawing.objects.map((object) =>
            object.id === sole.id
              ? {
                  ...moved,
                  x: center.x,
                  y: center.y,
                  rotationDeg: snap.rotationDeg,
                  depthMm,
                }
              : object,
          );
        } else {
          const grid = snapWorldPoint(moved.x, moved.y, {
            gridMm: currentDrawing.gridMm,
            scale: currentView.scale,
          });
          nextObjects = currentDrawing.objects.map((object) =>
            object.id === sole.id
              ? {
                  ...moved,
                  x: grid.x,
                  y: grid.y,
                  rotationDeg: moved.rotationDeg,
                }
              : object,
          );
        }
      } else if (sole !== undefined) {
        const moved = translateObject(sole, dx, dy);
        const snapped = snapFreeObjectToWalls(moved, currentDrawing.lines, {
          gridMm: currentDrawing.gridMm,
          scale: currentView.scale,
        });
        nextObjects = currentDrawing.objects.map((object) =>
          object.id === sole.id ? snapped : object,
        );
      }
    }

    const stackedObjects = nextObjects.map((object) =>
      objectOriginById.has(object.id)
        ? withStackedApplianceElevation(object, nextObjects)
        : object,
    );

    onDrawingChange({
      ...currentDrawing,
      lines: currentDrawing.lines.map((line) => {
        const origin = lineOriginById.get(line.id);
        return origin === undefined ? line : translateShape(origin, dx, dy);
      }),
      objects: stackedObjects,
    });
  }

  function completeLineAt(x2: number, y2: number) {
    const anchor = lineAnchorRef.current;
    if (anchor === null) {
      return;
    }
    addLine(anchor.x, anchor.y, x2, y2);
    lineAnchorRef.current = null;
    linePointerRef.current = null;
    setPreviewLine(null);
  }

  function parseEndpointTarget(
    target: EventTarget | null,
  ): { lineId: string; endpoint: "start" | "end" } | null {
    if (!(target instanceof Element)) {
      return null;
    }
    const circle = target.closest("circle[data-line-id][data-endpoint]");
    if (circle === null) {
      return null;
    }
    const lineId = circle.getAttribute("data-line-id");
    const endpoint = circle.getAttribute("data-endpoint");
    if (lineId === null || (endpoint !== "start" && endpoint !== "end")) {
      return null;
    }
    return { lineId, endpoint };
  }

  function parseRotateHandleTarget(target: EventTarget | null): string | null {
    if (!(target instanceof Element)) {
      return null;
    }
    const circle = target.closest("circle[data-object-id][data-rotate-handle]");
    if (circle === null) {
      return null;
    }
    return circle.getAttribute("data-object-id");
  }

  function parseResizeHandleTarget(
    target: EventTarget | null,
  ): { objectId: string; handle: PlanObjectResizeHandle } | null {
    if (!(target instanceof Element)) {
      return null;
    }
    const circle = target.closest("circle[data-object-id][data-resize-handle]");
    if (circle === null) {
      return null;
    }
    const objectId = circle.getAttribute("data-object-id");
    const handle = circle.getAttribute("data-resize-handle");
    if (objectId === null || handle === null || !isResizeHandleName(handle)) {
      return null;
    }
    return { objectId, handle };
  }

  function isResizeHandleName(value: string): value is PlanObjectResizeHandle {
    return (
      value === "nw" ||
      value === "ne" ||
      value === "sw" ||
      value === "se" ||
      value === "n" ||
      value === "s" ||
      value === "e" ||
      value === "w"
    );
  }

  function applyObjectRotationAtPointer(
    objectId: string,
    clientX: number,
    clientY: number,
    shiftKey: boolean,
  ) {
    const point = worldPoint(clientX, clientY);
    if (point === null) {
      return;
    }
    const current = drawingRef.current;
    const object = current.objects.find((entry) => entry.id === objectId);
    if (object === undefined || isObjectLocked(object)) {
      return;
    }
    const rotationDeg = rotationDegFromCenterToPoint(
      object.x,
      object.y,
      point.x,
      point.y,
      shiftKey ? { snapDeg: FREE_ROTATION_HANDLE_SNAP_DEG } : undefined,
    );
    const next = setObjectRotation(object, rotationDeg);
    if (next.rotationDeg === object.rotationDeg) {
      return;
    }
    onDrawingChange({
      ...current,
      objects: current.objects.map((entry) =>
        entry.id === objectId ? next : entry,
      ),
    });
    onPreviewRotationDegChange(next.rotationDeg);
  }

  function applyObjectResizeAtPointer(
    objectId: string,
    handle: PlanObjectResizeHandle,
    clientX: number,
    clientY: number,
    shiftKey: boolean,
  ) {
    const point = worldPoint(clientX, clientY);
    if (point === null) {
      return;
    }
    const current = drawingRef.current;
    const object = current.objects.find((entry) => entry.id === objectId);
    if (object === undefined || isObjectLocked(object)) {
      return;
    }
    if (!catalogItem(object.kind).canResize) {
      return;
    }
    let next = resizeObjectFromHandle({
      object,
      handle,
      worldX: point.x,
      worldY: point.y,
      gridMm: current.gridMm,
      keepAspect: shiftKey,
    });
    if (isOpeningKind(object.kind)) {
      next = {
        ...next,
        rotationDeg: object.rotationDeg,
        depthMm: object.depthMm,
      };
    }
    if (
      next.x === object.x &&
      next.y === object.y &&
      next.widthMm === object.widthMm &&
      next.depthMm === object.depthMm
    ) {
      return;
    }
    onDrawingChange({
      ...current,
      objects: current.objects.map((entry) =>
        entry.id === objectId ? next : entry,
      ),
    });
  }

  function startPanCapture(event: React.PointerEvent<SVGSVGElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPanX: view.panX,
      startPanY: view.panY,
    };
  }

  function handlePointerDown(event: React.PointerEvent<SVGSVGElement>) {
    setHoveredSocket(null);
    if (event.button === 1) {
      event.preventDefault();
      startPanCapture(event);
      return;
    }

    if (event.button !== 0) {
      return;
    }

    const tool = activeToolRef.current;

    if (tool === "pan" && placeKindRef.current === null) {
      startPanCapture(event);
      return;
    }

    if (placeKindRef.current !== null) {
      const point = worldPoint(event.clientX, event.clientY);
      if (point === null) {
        return;
      }
      setPlaceCursor(point);
      placeCatalogAt(point.x, point.y);
      return;
    }

    if (tool === "select") {
      const rotateObjectId = parseRotateHandleTarget(event.target);
      if (rotateObjectId !== null) {
        const targetObject = drawingRef.current.objects.find(
          (object) => object.id === rotateObjectId,
        );
        onSelectedIdsChange([rotateObjectId]);
        if (
          targetObject === undefined ||
          isObjectLocked(targetObject) ||
          catalogItem(targetObject.kind).rotationMode !== "free"
        ) {
          return;
        }
        event.currentTarget.setPointerCapture(event.pointerId);
        objectRotateDragRef.current = {
          pointerId: event.pointerId,
          objectId: rotateObjectId,
        };
        applyObjectRotationAtPointer(
          rotateObjectId,
          event.clientX,
          event.clientY,
          event.shiftKey,
        );
        return;
      }

      const resizeTarget = parseResizeHandleTarget(event.target);
      if (resizeTarget !== null) {
        const targetObject = drawingRef.current.objects.find(
          (object) => object.id === resizeTarget.objectId,
        );
        onSelectedIdsChange([resizeTarget.objectId]);
        if (
          targetObject === undefined ||
          isObjectLocked(targetObject) ||
          !catalogItem(targetObject.kind).canResize
        ) {
          return;
        }
        event.currentTarget.setPointerCapture(event.pointerId);
        objectResizeDragRef.current = {
          pointerId: event.pointerId,
          objectId: resizeTarget.objectId,
          handle: resizeTarget.handle,
        };
        applyObjectResizeAtPointer(
          resizeTarget.objectId,
          resizeTarget.handle,
          event.clientX,
          event.clientY,
          event.shiftKey,
        );
        return;
      }

      const handle = parseEndpointTarget(event.target);
      if (handle !== null && !event.shiftKey) {
        const handled = drawingRef.current.lines.find(
          (line) => line.id === handle.lineId,
        );
        onSelectedIdsChange([handle.lineId]);
        if (handled === undefined || isLineLocked(handled)) {
          return;
        }
        event.currentTarget.setPointerCapture(event.pointerId);
        endpointDragRef.current = {
          pointerId: event.pointerId,
          lineId: handle.lineId,
          endpoint: handle.endpoint,
        };
        return;
      }

      const point = worldPoint(event.clientX, event.clientY);
      if (point === null) {
        return;
      }
      const hit = findHitAtPoint(point.x, point.y);
      if (hit !== null && event.shiftKey) {
        const hitId =
          hit.kind === "object"
            ? hit.object.id
            : hit.kind === "line"
              ? hit.line.id
              : hit.room.id;
        toggleSelection(hitId);
        return;
      }
      if (hit?.kind === "object" && isObjectLocked(hit.object)) {
        onSelectedIdsChange([hit.object.id]);
        return;
      }
      if (hit?.kind === "line" && isLineLocked(hit.line)) {
        onSelectedIdsChange([hit.line.id]);
        return;
      }
      if (hit?.kind === "room") {
        onSelectedIdsChange([hit.room.id]);
        return;
      }
      if (hit !== null) {
        const hitId = hit.kind === "object" ? hit.object.id : hit.line.id;
        const alreadySelected = selectedIdsRef.current.includes(hitId);
        const movingIds = alreadySelected ? selectedIdsRef.current : [hitId];
        if (!alreadySelected) {
          onSelectedIdsChange([hitId]);
        }
        const lineOrigins = drawingRef.current.lines.filter(
          (line) => movingIds.includes(line.id) && !isLineLocked(line),
        );
        const objectOrigins = drawingRef.current.objects.filter(
          (object) => movingIds.includes(object.id) && !isObjectLocked(object),
        );
        if (hit.kind === "line") {
          const anchorLine =
            lineOrigins.find((line) => line.id === hit.line.id) ??
            lineOrigins[0] ??
            null;
          if (anchorLine !== null) {
            event.currentTarget.setPointerCapture(event.pointerId);
            shapeDragRef.current = {
              pointerId: event.pointerId,
              lineOrigins,
              objectOrigins,
              anchorKind: "line",
              anchorLine,
              anchorObject: null,
              grabX: point.x,
              grabY: point.y,
            };
          }
        } else {
          const anchorObject =
            objectOrigins.find((object) => object.id === hit.object.id) ??
            objectOrigins[0] ??
            null;
          if (anchorObject !== null) {
            event.currentTarget.setPointerCapture(event.pointerId);
            shapeDragRef.current = {
              pointerId: event.pointerId,
              lineOrigins,
              objectOrigins,
              anchorKind: "object",
              anchorLine: null,
              anchorObject,
              grabX: point.x,
              grabY: point.y,
            };
          }
        }
        return;
      }
      if (event.shiftKey) {
        event.currentTarget.setPointerCapture(event.pointerId);
        marqueeRef.current = {
          pointerId: event.pointerId,
          x1: point.x,
          y1: point.y,
          baseIds: [...selectedIdsRef.current],
        };
        setMarquee({ x1: point.x, y1: point.y, x2: point.x, y2: point.y });
        return;
      }
      onSelectedIdsChange([]);
      return;
    }

    if (isDrawTool(tool)) {
      const orthogonal = rightAngleRef.current;
      const joinShapes = true;
      const anchor = lineAnchorRef.current;

      if (anchor !== null && linePointerRef.current === null) {
        const end = snappedPoint(event.clientX, event.clientY, {
          anchor,
          orthogonal,
          joinShapes,
        });
        if (end !== null) {
          completeLineAt(end.x, end.y);
        }
        return;
      }

      const start = snappedPoint(event.clientX, event.clientY, {
        anchor: null,
        orthogonal: false,
        joinShapes,
      });
      if (start === null) {
        return;
      }

      if (anchor === null) {
        lineAnchorRef.current = start;
        linePointerRef.current = {
          pointerId: event.pointerId,
          moved: false,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        pointerClientRef.current = {
          x: event.clientX,
          y: event.clientY,
          ctrl: event.ctrlKey,
        };
        setPreviewLine(previewFrom(start.x, start.y, start.x, start.y));
      }
      return;
    }

    if (tool === "room") {
      const point = worldPoint(event.clientX, event.clientY);
      if (point === null) {
        return;
      }
      const extraMm = hitExtraMm();
      const objectHit = findObjectAtPoint(
        point.x,
        point.y,
        drawingRef.current.objects,
        extraMm,
      );
      if (objectHit !== null) {
        return;
      }
      const lineHit = findLineAtPoint(
        point.x,
        point.y,
        drawingRef.current.lines,
        extraMm,
      );
      if (lineHit !== null) {
        return;
      }
      applyRoomToolAt(point.x, point.y);
      return;
    }

    if (tool === "delete") {
      const point = worldPoint(event.clientX, event.clientY);
      if (point === null) {
        return;
      }
      const hit = findHitAtPoint(point.x, point.y);
      if (hit?.kind === "object") {
        removeObject(hit.object.id);
      } else if (hit?.kind === "line") {
        removeLine(hit.line.id);
      } else if (hit?.kind === "room") {
        removeRoom(hit.room.id);
      }
    }
  }

  function handlePointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const pan = panRef.current;
    if (pan !== null && pan.pointerId === event.pointerId) {
      const dx = event.clientX - pan.startX;
      const dy = event.clientY - pan.startY;
      onViewChange({
        ...view,
        panX: pan.startPanX + dx,
        panY: pan.startPanY + dy,
      });
      setHoveredSocket(null);
      return;
    }

    const marqueeDrag = marqueeRef.current;
    if (marqueeDrag !== null && marqueeDrag.pointerId === event.pointerId) {
      const point = worldPoint(event.clientX, event.clientY);
      if (point === null) {
        return;
      }
      setMarquee({
        x1: marqueeDrag.x1,
        y1: marqueeDrag.y1,
        x2: point.x,
        y2: point.y,
      });
      onSelectedIdsChange(
        selectionInRect(
          marqueeDrag.x1,
          marqueeDrag.y1,
          point.x,
          point.y,
          marqueeDrag.baseIds,
        ),
      );
      return;
    }

    const shapeDrag = shapeDragRef.current;
    if (shapeDrag !== null && shapeDrag.pointerId === event.pointerId) {
      const point = worldPoint(event.clientX, event.clientY);
      if (point === null) {
        return;
      }
      const movingLineIds = new Set(
        shapeDrag.lineOrigins.map((line) => line.id),
      );
      const stationaryLines = drawingRef.current.lines.filter(
        (line) => !movingLineIds.has(line.id),
      );
      let anchorX = 0;
      let anchorY = 0;
      let joinShapes = false;
      if (shapeDrag.anchorKind === "line" && shapeDrag.anchorLine !== null) {
        anchorX = shapeDrag.anchorLine.x1;
        anchorY = shapeDrag.anchorLine.y1;
        joinShapes = true;
      } else if (
        shapeDrag.anchorKind === "object" &&
        shapeDrag.anchorObject !== null
      ) {
        anchorX = shapeDrag.anchorObject.x;
        anchorY = shapeDrag.anchorObject.y;
        const soleFreeObject =
          shapeDrag.lineOrigins.length === 0 &&
          shapeDrag.objectOrigins.length === 1 &&
          !isOpeningKind(shapeDrag.anchorObject.kind);
        joinShapes =
          event.ctrlKey &&
          !isOpeningKind(shapeDrag.anchorObject.kind) &&
          !soleFreeObject;
      }
      const rawX = anchorX + (point.x - shapeDrag.grabX);
      const rawY = anchorY + (point.y - shapeDrag.grabY);
      const snapped = snapWorldPoint(rawX, rawY, {
        gridMm: drawingRef.current.gridMm,
        scale: viewRef.current.scale,
        endpoints: collectLineEndpoints(stationaryLines),
        joinShapes,
        joinLines: stationaryLines,
      });
      const dx = snapped.x - anchorX;
      const dy = snapped.y - anchorY;
      if (dx !== 0 || dy !== 0) {
        setIsMovingShape(true);
      }
      applyShapeDragDelta(dx, dy, shapeDrag);
      return;
    }

    const objectRotateDrag = objectRotateDragRef.current;
    if (
      objectRotateDrag !== null &&
      objectRotateDrag.pointerId === event.pointerId
    ) {
      applyObjectRotationAtPointer(
        objectRotateDrag.objectId,
        event.clientX,
        event.clientY,
        event.shiftKey,
      );
      return;
    }

    const objectResizeDrag = objectResizeDragRef.current;
    if (
      objectResizeDrag !== null &&
      objectResizeDrag.pointerId === event.pointerId
    ) {
      applyObjectResizeAtPointer(
        objectResizeDrag.objectId,
        objectResizeDrag.handle,
        event.clientX,
        event.clientY,
        event.shiftKey,
      );
      return;
    }

    const endpointDrag = endpointDragRef.current;
    if (endpointDrag !== null && endpointDrag.pointerId === event.pointerId) {
      const current = drawingRef.current;
      const dragged = current.lines.find(
        (line) => line.id === endpointDrag.lineId,
      );
      const anchor =
        rightAngleRef.current && dragged !== undefined
          ? endpointDrag.endpoint === "start"
            ? { x: dragged.x2, y: dragged.y2 }
            : { x: dragged.x1, y: dragged.y1 }
          : null;
      const point = snappedPoint(event.clientX, event.clientY, {
        anchor,
        orthogonal: rightAngleRef.current,
        joinShapes: true,
        exceptLineId: endpointDrag.lineId,
      });
      if (point === null) {
        return;
      }
      const nextLines = updateLineEndpoint(
        current.lines,
        endpointDrag.lineId,
        endpointDrag.endpoint,
        point.x,
        point.y,
      );
      onDrawingChange({ ...drawingRef.current, lines: nextLines });
      return;
    }

    const linePointer = linePointerRef.current;
    const anchor = lineAnchorRef.current;
    if (
      placeKindRef.current === null &&
      isDrawTool(activeToolRef.current) &&
      linePointer !== null &&
      linePointer.pointerId === event.pointerId &&
      anchor !== null
    ) {
      const end = snappedPoint(event.clientX, event.clientY, {
        anchor,
        orthogonal: rightAngleRef.current,
        joinShapes: true,
      });
      if (end === null) {
        return;
      }
      if (
        lineLengthMm({
          x1: anchor.x,
          y1: anchor.y,
          x2: end.x,
          y2: end.y,
        }) >= MIN_LINE_LENGTH_MM
      ) {
        linePointer.moved = true;
      }
      pointerClientRef.current = {
        x: event.clientX,
        y: event.clientY,
        ctrl: event.ctrlKey,
      };
      setPreviewLine(previewFrom(anchor.x, anchor.y, end.x, end.y));
    }

    if (placeKindRef.current !== null) {
      const point = worldPoint(event.clientX, event.clientY);
      if (point !== null) {
        setPlaceCursor(point);
      }
      setHoveredSocket(null);
      return;
    }

    updateHoveredSocket(event.clientX, event.clientY);
  }

  function updateHoveredSocket(clientX: number, clientY: number) {
    if (
      panRef.current !== null ||
      shapeDragRef.current !== null ||
      objectRotateDragRef.current !== null ||
      objectResizeDragRef.current !== null ||
      endpointDragRef.current !== null ||
      marqueeRef.current !== null
    ) {
      setHoveredSocket(null);
      return;
    }
    const rect = getSvgRect();
    const point = worldPoint(clientX, clientY);
    if (rect === null || point === null) {
      setHoveredSocket(null);
      return;
    }
    const hit = findObjectAtPoint(
      point.x,
      point.y,
      drawingRef.current.objects,
      hitExtraMm(),
    );
    if (hit === null || !canSetObjectHeight(hit.kind)) {
      setHoveredSocket(null);
      return;
    }
    setHoveredSocket({
      heightMm: objectHeightMm(hit),
      screenX: clientX - rect.left,
      screenY: clientY - rect.top,
    });
  }

  function handlePointerUp(event: React.PointerEvent<SVGSVGElement>) {
    const pan = panRef.current;
    if (pan !== null && pan.pointerId === event.pointerId) {
      panRef.current = null;
      event.currentTarget.releasePointerCapture(event.pointerId);
      return;
    }

    const marqueeDrag = marqueeRef.current;
    if (marqueeDrag !== null && marqueeDrag.pointerId === event.pointerId) {
      const point = worldPoint(event.clientX, event.clientY);
      const tiny =
        point === null ||
        (Math.abs(point.x - marqueeDrag.x1) < 1 &&
          Math.abs(point.y - marqueeDrag.y1) < 1);
      if (tiny) {
        onSelectedIdsChange(marqueeDrag.baseIds);
      }
      marqueeRef.current = null;
      setMarquee(null);
      event.currentTarget.releasePointerCapture(event.pointerId);
      return;
    }

    const shapeDrag = shapeDragRef.current;
    if (shapeDrag !== null && shapeDrag.pointerId === event.pointerId) {
      shapeDragRef.current = null;
      setIsMovingShape(false);
      event.currentTarget.releasePointerCapture(event.pointerId);
      return;
    }

    const endpointDrag = endpointDragRef.current;
    if (endpointDrag !== null && endpointDrag.pointerId === event.pointerId) {
      endpointDragRef.current = null;
      event.currentTarget.releasePointerCapture(event.pointerId);
      return;
    }

    const objectRotateDrag = objectRotateDragRef.current;
    if (
      objectRotateDrag !== null &&
      objectRotateDrag.pointerId === event.pointerId
    ) {
      objectRotateDragRef.current = null;
      event.currentTarget.releasePointerCapture(event.pointerId);
      return;
    }

    const objectResizeDrag = objectResizeDragRef.current;
    if (
      objectResizeDrag !== null &&
      objectResizeDrag.pointerId === event.pointerId
    ) {
      objectResizeDragRef.current = null;
      event.currentTarget.releasePointerCapture(event.pointerId);
      return;
    }

    const linePointer = linePointerRef.current;
    const anchor = lineAnchorRef.current;
    if (
      linePointer !== null &&
      linePointer.pointerId === event.pointerId &&
      anchor !== null
    ) {
      event.currentTarget.releasePointerCapture(event.pointerId);
      linePointerRef.current = null;

      if (linePointer.moved) {
        const end = snappedPoint(event.clientX, event.clientY, {
          anchor,
          orthogonal: rightAngleRef.current,
          joinShapes: true,
        });
        if (end !== null) {
          completeLineAt(end.x, end.y);
        } else {
          lineAnchorRef.current = null;
          setPreviewLine(null);
        }
      }
    }
  }

  function handlePointerCancel(event: React.PointerEvent<SVGSVGElement>) {
    handlePointerUp(event);
  }

  function handlePointerLeave() {
    setHoveredSocket(null);
  }

  const gridMm = drawing.gridMm || DEFAULT_GRID_MM;

  const resolvedRooms = React.useMemo(
    () => resolveRooms(drawing.rooms ?? [], drawing.lines),
    [drawing.rooms, drawing.lines],
  );
  const selectedLines = drawing.lines.filter((line) =>
    selectedIds.includes(line.id),
  );
  const selectedObjects = drawing.objects.filter((object) =>
    selectedIds.includes(object.id),
  );
  const selectedRooms = (drawing.rooms ?? []).filter((room) =>
    selectedIds.includes(room.id),
  );
  const singleUnlockedLine =
    selectedLines.length === 1 && selectedObjects.length === 0
      ? selectedLines[0] ?? null
      : null;
  const showHandles =
    activeTool === "select" &&
    placeKind === null &&
    singleUnlockedLine !== null &&
    !isLineLocked(singleUnlockedLine);
  const rotateHandleObject =
    activeTool === "select" &&
    placeKind === null &&
    selectedLines.length === 0 &&
    selectedObjects.length === 1
      ? (() => {
          const object = selectedObjects[0]!;
          if (isObjectLocked(object)) {
            return null;
          }
          return catalogItem(object.kind).rotationMode === "free"
            ? object
            : null;
        })()
      : null;
  const resizeHandleObject =
    activeTool === "select" &&
    placeKind === null &&
    selectedLines.length === 0 &&
    selectedObjects.length === 1
      ? (() => {
          const object = selectedObjects[0]!;
          if (isObjectLocked(object)) {
            return null;
          }
          return catalogItem(object.kind).canResize ? object : null;
        })()
      : null;
  const selectedLocked =
    selectedIds.length > 0 &&
    (selectedLines.length > 0 || selectedObjects.length > 0) &&
    selectedLines.every((line) => isLineLocked(line)) &&
    selectedObjects.every((object) => isObjectLocked(object));
  const placeCatalog = placeKind !== null ? catalogItem(placeKind) : null;
  const showPlaceFlipHint =
    placeCatalog !== null &&
    (placeCatalog.flipMode === "opening" ||
      placeCatalog.flipMode === "mirror" ||
      placeCatalog.flipMode === "facing");
  const showSelectRotateHint = selectedObjects.some(
    (object) => catalogItem(object.kind).canRotate,
  );
  const showSelectOpeningFlipHint = selectedObjects.some(
    (object) => catalogItem(object.kind).flipMode === "opening",
  );
  const showSelectFacingFlipHint = selectedObjects.some(
    (object) => catalogItem(object.kind).flipMode === "facing",
  );
  const showSelectStairsMirrorHint = selectedObjects.some(
    (object) => catalogItem(object.kind).flipMode === "mirror",
  );
  const previewObject =
    placeKind !== null && placeCursor !== null
      ? catalogPreviewAt(placeCursor.x, placeCursor.y, placeKind)
      : null;

  const cursorClass = isMovingShape
    ? "cursor-grabbing"
    : placeKind !== null
      ? "cursor-crosshair"
      : activeTool === "pan"
        ? "cursor-grab active:cursor-grabbing"
        : isDrawTool(activeTool) || activeTool === "room"
          ? "cursor-crosshair"
          : activeTool === "delete"
            ? "cursor-pointer"
            : activeTool === "select"
              ? "cursor-default"
              : "cursor-default";

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative min-h-[min(70vh,640px)] w-full overflow-hidden rounded-md border bg-muted/30",
        cursorClass,
        className,
      )}
    >
      <svg
        ref={svgRef}
        className="absolute inset-0 h-full w-full touch-none select-none"
        width={size.width}
        height={size.height}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerLeave}
        role="img"
        aria-label="Floor plan drawing canvas"
      >
        <rect
          className="fill-transparent"
          x={0}
          y={0}
          width={size.width}
          height={size.height}
          pointerEvents="all"
        />
        <g
          transform={`translate(${view.panX} ${view.panY}) scale(${view.scale})`}
        >
          <PlanGrid width={size.width} height={size.height} view={view} />
          <PlanRoomsLayer
            rooms={resolvedRooms}
            coverings={coverings}
            selectedRoomIds={selectedIds}
          />
          <PlanLinesLayer
            lines={drawing.lines}
            selectedLineIds={selectedIds}
            previewLine={previewLine}
            showHandles={showHandles}
            planScale={view.scale}
            lifting={isMovingShape}
          />
          <PlanObjectsLayer
            objects={drawing.objects}
            selectedIds={selectedIds}
            previewObject={previewObject}
            rotateHandleObject={rotateHandleObject}
            resizeHandleObject={resizeHandleObject}
            planScale={view.scale}
            lifting={isMovingShape}
          />
          {marquee !== null ? (
            <rect
              x={Math.min(marquee.x1, marquee.x2)}
              y={Math.min(marquee.y1, marquee.y2)}
              width={Math.abs(marquee.x2 - marquee.x1)}
              height={Math.abs(marquee.y2 - marquee.y1)}
              className="fill-primary/15 stroke-primary"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </g>
      </svg>
      {hoveredSocket !== null ? (
        <div
          className="pointer-events-none absolute z-20 rounded-md border bg-background px-2 py-1 text-xs text-foreground shadow-sm"
          style={{
            left: hoveredSocket.screenX + 14,
            top: hoveredSocket.screenY - 10,
          }}
        >
          Height {hoveredSocket.heightMm} mm
        </div>
      ) : null}
      <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex flex-wrap items-end justify-between gap-2">
        <div className="rounded-md border bg-background/90 px-2 py-1 text-xs text-muted-foreground shadow-sm">
          {placeKind !== null ? (
            <span>
              Click to place · Esc cancels · R rotates
              {showPlaceFlipHint
                ? placeCatalog?.flipMode === "facing"
                  ? " · F flips wall side"
                  : " · F flips"
                : ""}
              {" · Move near a wall to snap"}
            </span>
          ) : isDrawTool(activeTool) ? (
            <span>
              {rightAngle
                ? "Right angle is on"
                : "Turn on Right angle for a right angle"}
              {" · "}Walls snap to other walls
              {` · thickness ${wallThicknessMm} mm`}
            </span>
          ) : activeTool === "room" ? (
            <span
              className={roomHint !== null ? "text-destructive" : undefined}
            >
              {roomHint ?? "Click inside a closed wall loop to add a room"}
            </span>
          ) : activeTool === "select" &&
            selectedRooms.length > 0 &&
            selectedLines.length === 0 &&
            selectedObjects.length === 0 ? (
            <span>Shift-click adds or removes</span>
          ) : activeTool === "select" &&
            (selectedLines.length > 0 || selectedObjects.length > 0) ? (
            <span>
              {selectedLocked
                ? "Locked · unlock to move or resize"
                : "Shift-click adds or removes · Shift-drag selects several · Drag to move"}
              {showSelectRotateHint ? " · R rotates" : ""}
              {showSelectStairsMirrorHint ? " · F mirrors" : ""}
              {showSelectOpeningFlipHint ? " · F flips" : ""}
              {showSelectFacingFlipHint ? " · F flips wall side" : ""}
            </span>
          ) : activeTool === "select" ? (
            <span>Shift-click or Shift-drag to select several shapes</span>
          ) : activeTool === "delete" ? (
            <span>Click a shape or room to remove it</span>
          ) : (
            <span className="text-muted-foreground/80">
              Draw walls and place home items
            </span>
          )}
        </div>
        <div className="rounded-md border bg-background/90 px-2 py-1 text-xs text-muted-foreground tabular-nums shadow-sm">
          1 px ≈ {Math.round(1 / view.scale)} mm · grid {gridMm} mm ·
          middle-drag pans
        </div>
      </div>
    </div>
  );
}
