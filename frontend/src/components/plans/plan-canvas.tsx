"use client";

import * as React from "react";

import { PlanGrid } from "@/components/plans/plan-grid";
import { PlanLinesLayer } from "@/components/plans/plan-lines-layer";
import type { PlanToolId } from "@/components/plans/plan-toolbar";
import {
  DEFAULT_GRID_MM,
  MIN_LINE_LENGTH_MM,
  collectLineEndpoints,
  findLineAtPoint,
  findLineIdsInRect,
  isLineLocked,
  lineLengthMm,
  screenToWorld,
  shapeKind,
  snapRadiusMm,
  snapWorldPoint,
  translateShape,
  translateShapeStart,
  updateLineEndpoint,
  zoomAtPoint,
  type PlanDrawingDocument,
  type PlanLine,
  type PlanShapeKind,
  type PlanViewState,
} from "@/lib/plan-drawing";
import { cn } from "cn";

const WHEEL_ZOOM_FACTOR = 1.12;

function drawKind(tool: PlanToolId): PlanShapeKind | null {
  if (
    tool === "wall" ||
    tool === "line" ||
    tool === "rectangle" ||
    tool === "ellipse"
  ) {
    return tool;
  }
  return null;
}

type PlanCanvasProps = {
  view: PlanViewState;
  onViewChange: (view: PlanViewState) => void;
  activeTool: PlanToolId;
  drawing: PlanDrawingDocument;
  selectedLineIds: readonly string[];
  onDrawingChange: (drawing: PlanDrawingDocument) => void;
  onSelectedLineIdsChange: (lineIds: string[]) => void;
  rightAngle: boolean;
  wallThicknessMm: number;
  className?: string;
};

type EndpointDrag = {
  pointerId: number;
  lineId: string;
  endpoint: "start" | "end";
};

type ShapeDrag = {
  pointerId: number;
  origins: PlanLine[];
  anchor: PlanLine;
  grabX: number;
  grabY: number;
};

type MarqueeDrag = {
  pointerId: number;
  x1: number;
  y1: number;
  baseIds: string[];
};

export function PlanCanvas({
  view,
  onViewChange,
  activeTool,
  drawing,
  selectedLineIds,
  onDrawingChange,
  onSelectedLineIdsChange,
  rightAngle,
  wallThicknessMm,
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
  const shapeDragRef = React.useRef<ShapeDrag | null>(null);
  const marqueeRef = React.useRef<MarqueeDrag | null>(null);
  const [marquee, setMarquee] = React.useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [isMovingShape, setIsMovingShape] = React.useState(false);

  const drawingRef = React.useRef(drawing);
  drawingRef.current = drawing;
  const viewRef = React.useRef(view);
  viewRef.current = view;
  const activeToolRef = React.useRef(activeTool);
  activeToolRef.current = activeTool;
  const thicknessRef = React.useRef(wallThicknessMm);
  thicknessRef.current = wallThicknessMm;
  const selectedIdsRef = React.useRef(selectedLineIds);
  selectedIdsRef.current = selectedLineIds;
  const rightAngleRef = React.useRef(rightAngle);
  rightAngleRef.current = rightAngle;
  const pointerClientRef = React.useRef<{
    x: number;
    y: number;
    ctrl: boolean;
  } | null>(null);

  React.useEffect(() => {
    if (activeTool !== "line") {
      lineAnchorRef.current = null;
      linePointerRef.current = null;
      setPreviewLine(null);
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
  refreshPreviewRef.current = (orthogonal: boolean, joinShapes = false) => {
    if (drawKind(activeToolRef.current) === null) {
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
      refreshPreviewRef.current(rightAngleRef.current, event.ctrlKey);
    }
    window.addEventListener("keydown", onControl);
    window.addEventListener("keyup", onControl);
    return () => {
      window.removeEventListener("keydown", onControl);
      window.removeEventListener("keyup", onControl);
    };
  }, []);

  React.useEffect(() => {
    refreshPreviewRef.current(
      rightAngle,
      pointerClientRef.current?.ctrl ?? false,
    );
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
    const kind = drawKind(activeToolRef.current);
    const shift = options.orthogonal ?? false;
    const square = shift && (kind === "rectangle" || kind === "ellipse");
    const endpoints = collectLineEndpoints(
      currentDrawing.lines,
      options.exceptLineId,
    );
    return snapWorldPoint(world.x, world.y, {
      gridMm: currentDrawing.gridMm,
      scale: currentView.scale,
      endpoints,
      anchor: options.anchor ?? null,
      orthogonal: shift && !square,
      square,
      joinShapes: options.joinShapes ?? false,
      joinLines: currentDrawing.lines,
      exceptLineId: options.exceptLineId,
    });
  }

  function previewFrom(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): PlanLine {
    const kind = drawKind(activeToolRef.current) ?? "wall";
    return {
      id: "preview",
      kind,
      x1,
      y1,
      x2,
      y2,
      thicknessMm: kind === "wall" ? thicknessRef.current : 0,
    };
  }

  function addLine(x1: number, y1: number, x2: number, y2: number) {
    const kind = drawKind(activeToolRef.current) ?? "wall";
    const candidate: PlanLine = {
      id: crypto.randomUUID(),
      kind,
      x1,
      y1,
      x2,
      y2,
      thicknessMm: kind === "wall" ? thicknessRef.current : 0,
    };
    if (lineLengthMm(candidate) < MIN_LINE_LENGTH_MM) {
      return;
    }
    const current = drawingRef.current;
    onDrawingChange({
      ...current,
      lines: [...current.lines, candidate],
    });
    onSelectedLineIdsChange([candidate.id]);
  }

  function removeLine(lineId: string) {
    const current = drawingRef.current;
    onDrawingChange({
      ...current,
      lines: current.lines.filter((line) => line.id !== lineId),
    });
    if (selectedIdsRef.current.includes(lineId)) {
      onSelectedLineIdsChange(
        selectedIdsRef.current.filter((id) => id !== lineId),
      );
    }
  }

  function toggleSelection(lineId: string) {
    const current = selectedIdsRef.current;
    if (current.includes(lineId)) {
      onSelectedLineIdsChange(current.filter((id) => id !== lineId));
      return;
    }
    onSelectedLineIdsChange([...current, lineId]);
  }

  function selectionInRect(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    baseIds: readonly string[],
  ): string[] {
    const hits = findLineIdsInRect(drawingRef.current.lines, x1, y1, x2, y2);
    const merged = [...baseIds];
    for (const id of hits) {
      if (!merged.includes(id)) {
        merged.push(id);
      }
    }
    return merged;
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

  function handlePointerDown(event: React.PointerEvent<SVGSVGElement>) {
    if (event.button !== 0) {
      return;
    }

    const tool = activeToolRef.current;

    if (tool === "pan") {
      event.currentTarget.setPointerCapture(event.pointerId);
      panRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startPanX: view.panX,
        startPanY: view.panY,
      };
      return;
    }

    if (tool === "select") {
      const handle = parseEndpointTarget(event.target);
      if (handle !== null && !event.shiftKey) {
        const handled = drawingRef.current.lines.find(
          (line) => line.id === handle.lineId,
        );
        onSelectedLineIdsChange([handle.lineId]);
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
      const hit = findLineAtPoint(
        point.x,
        point.y,
        drawingRef.current.lines,
        snapRadiusMm(viewRef.current.scale, 10),
      );
      if (hit !== null && event.shiftKey) {
        toggleSelection(hit.id);
        return;
      }
      if (hit !== null && isLineLocked(hit)) {
        onSelectedLineIdsChange([hit.id]);
        return;
      }
      if (hit !== null) {
        const alreadySelected = selectedIdsRef.current.includes(hit.id);
        const movingIds = alreadySelected ? selectedIdsRef.current : [hit.id];
        if (!alreadySelected) {
          onSelectedLineIdsChange([hit.id]);
        }
        const origins = drawingRef.current.lines.filter(
          (line) => movingIds.includes(line.id) && !isLineLocked(line),
        );
        const anchor = origins.find((line) => line.id === hit.id) ?? origins[0];
        if (anchor !== undefined) {
          event.currentTarget.setPointerCapture(event.pointerId);
          shapeDragRef.current = {
            pointerId: event.pointerId,
            origins,
            anchor,
            grabX: point.x,
            grabY: point.y,
          };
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
      onSelectedLineIdsChange([]);
      return;
    }

    if (drawKind(tool) !== null) {
      const orthogonal = rightAngleRef.current;
      const joinShapes = event.ctrlKey;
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

    if (tool === "delete") {
      const point = worldPoint(event.clientX, event.clientY);
      if (point === null) {
        return;
      }
      const hit = findLineAtPoint(
        point.x,
        point.y,
        drawingRef.current.lines,
        snapRadiusMm(viewRef.current.scale, 10),
      );
      if (hit !== null) {
        removeLine(hit.id);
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
      onSelectedLineIdsChange(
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
      const movingIds = new Set(shapeDrag.origins.map((line) => line.id));
      const stationary = drawingRef.current.lines.filter(
        (line) => !movingIds.has(line.id),
      );
      const rawX = shapeDrag.anchor.x1 + (point.x - shapeDrag.grabX);
      const rawY = shapeDrag.anchor.y1 + (point.y - shapeDrag.grabY);
      const snapped = snapWorldPoint(rawX, rawY, {
        gridMm: drawingRef.current.gridMm,
        scale: viewRef.current.scale,
        endpoints: collectLineEndpoints(stationary),
        joinShapes: event.ctrlKey,
        joinLines: stationary,
      });
      const dx = snapped.x - shapeDrag.anchor.x1;
      const dy = snapped.y - shapeDrag.anchor.y1;
      if (dx !== 0 || dy !== 0) {
        setIsMovingShape(true);
      }
      const originById = new Map(
        shapeDrag.origins.map((line) => [line.id, line]),
      );
      onDrawingChange({
        ...drawingRef.current,
        lines: drawingRef.current.lines.map((line) => {
          const origin = originById.get(line.id);
          return origin === undefined ? line : translateShape(origin, dx, dy);
        }),
      });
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
        joinShapes: event.ctrlKey,
        exceptLineId: endpointDrag.lineId,
      });
      if (point === null) {
        return;
      }
      const nextLines = current.lines.map((line) => {
        if (line.id !== endpointDrag.lineId) {
          return line;
        }
        const kind = shapeKind(line);
        if (
          endpointDrag.endpoint === "start" &&
          (kind === "rectangle" || kind === "ellipse")
        ) {
          return translateShapeStart(line, point.x, point.y);
        }
        return (
          updateLineEndpoint(
            [line],
            line.id,
            endpointDrag.endpoint,
            point.x,
            point.y,
          )[0] ?? line
        );
      });
      onDrawingChange({ ...drawingRef.current, lines: nextLines });
      return;
    }

    const linePointer = linePointerRef.current;
    const anchor = lineAnchorRef.current;
    if (
      drawKind(activeToolRef.current) !== null &&
      linePointer !== null &&
      linePointer.pointerId === event.pointerId &&
      anchor !== null
    ) {
      const end = snappedPoint(event.clientX, event.clientY, {
        anchor,
        orthogonal: rightAngleRef.current,
        joinShapes: event.ctrlKey,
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
        onSelectedLineIdsChange(marqueeDrag.baseIds);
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
          joinShapes: event.ctrlKey,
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

  const showHandles = activeTool === "select";
  const gridMm = drawing.gridMm || DEFAULT_GRID_MM;

  const selectedLines = drawing.lines.filter((line) =>
    selectedLineIds.includes(line.id),
  );
  const selectedLocked =
    selectedLines.length > 0 && selectedLines.every(isLineLocked);

  const cursorClass = isMovingShape
    ? "cursor-grabbing"
    : activeTool === "pan"
      ? "cursor-grab active:cursor-grabbing"
      : drawKind(activeTool) !== null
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
          <PlanLinesLayer
            lines={drawing.lines}
            selectedLineIds={selectedLineIds}
            previewLine={previewLine}
            showHandles={showHandles}
            planScale={view.scale}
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
      <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex flex-wrap items-end justify-between gap-2">
        <div className="rounded-md border bg-background/90 px-2 py-1 text-xs text-muted-foreground shadow-sm">
          {drawKind(activeTool) !== null ? (
            <span>
              {rightAngle
                ? activeTool === "ellipse"
                  ? "Right angle is on · circles"
                  : activeTool === "rectangle"
                    ? "Right angle is on · squares"
                    : "Right angle is on"
                : "Turn on Right angle for a right angle"}
              {" · "}Ctrl snaps to other shapes
              {activeTool === "wall"
                ? ` · thickness ${wallThicknessMm} mm`
                : ""}
            </span>
          ) : activeTool === "select" && selectedLines.length > 0 ? (
            <span>
              {selectedLocked
                ? "Locked · unlock to move or resize"
                : "Shift-click adds or removes · Shift-drag selects several · Drag to move"}
            </span>
          ) : activeTool === "select" ? (
            <span>Shift-click or Shift-drag to select several shapes</span>
          ) : activeTool === "delete" ? (
            <span>Click a shape to remove it</span>
          ) : (
            <span className="text-muted-foreground/80">
              Draw walls, lines, rectangles, and ellipses
            </span>
          )}
        </div>
        <div className="rounded-md border bg-background/90 px-2 py-1 text-xs text-muted-foreground tabular-nums shadow-sm">
          1 px ≈ {Math.round(1 / view.scale)} mm · grid {gridMm} mm
        </div>
      </div>
    </div>
  );
}
