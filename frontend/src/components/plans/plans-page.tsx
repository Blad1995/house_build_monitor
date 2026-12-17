"use client";

import * as React from "react";

import { PlanCanvas } from "@/components/plans/plan-canvas";
import { PlanToolbar, type PlanToolId } from "@/components/plans/plan-toolbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TooltipProvider } from "@/components/ui/tooltip";
import { HOUSE } from "@/content/house";
import {
  createEmptyDrawing,
  DEFAULT_PLAN_VIEW,
  DEFAULT_WALL_THICKNESS_MM,
  ellipseSizeMm,
  ensureDrawingForFloor,
  isLineLocked,
  lineLengthMm,
  rectangleSizeMm,
  setEllipseSize,
  setLineLength,
  setRectangleSize,
  shapeKind,
  zoomAtPoint,
  type PlanDrawingDocument,
  type PlanLine,
  type PlanViewState,
} from "@/lib/plan-drawing";

function initialViewsByFloor(): Record<string, PlanViewState> {
  return Object.fromEntries(
    HOUSE.floors.map((floor) => [floor.id, { ...DEFAULT_PLAN_VIEW }]),
  );
}

function initialDrawingsByFloor(): Record<string, PlanDrawingDocument> {
  return Object.fromEntries(
    HOUSE.floors.map((floor) => [floor.id, createEmptyDrawing(floor.id)]),
  );
}

function initialSelectionByFloor(): Record<string, string[]> {
  return Object.fromEntries(HOUSE.floors.map((floor) => [floor.id, []]));
}

export function PlansPage() {
  const defaultFloorId = HOUSE.floors[0]?.id ?? "ground";
  const [floorId, setFloorId] = React.useState(defaultFloorId);
  const [activeTool, setActiveTool] = React.useState<PlanToolId>("pan");
  const [viewsByFloor, setViewsByFloor] =
    React.useState<Record<string, PlanViewState>>(initialViewsByFloor);
  const [drawingsByFloor, setDrawingsByFloor] = React.useState(
    initialDrawingsByFloor,
  );
  const [selectedByFloor, setSelectedByFloor] = React.useState(
    initialSelectionByFloor,
  );
  const [wallThicknessMm, setWallThicknessMm] = React.useState(
    DEFAULT_WALL_THICKNESS_MM,
  );
  const [rightAngle, setRightAngle] = React.useState(false);

  const view = viewsByFloor[floorId] ?? DEFAULT_PLAN_VIEW;
  const drawing = ensureDrawingForFloor(floorId, drawingsByFloor[floorId]);
  const selectedLineIds = selectedByFloor[floorId] ?? [];
  const selectedLines = drawing.lines.filter((line) =>
    selectedLineIds.includes(line.id),
  );
  const selectedLine =
    selectedLines.length === 1 ? selectedLines[0] ?? null : null;
  const selectedLocked =
    selectedLines.length > 0 &&
    selectedLines.every((line) => isLineLocked(line));

  function setViewForFloor(next: PlanViewState) {
    setViewsByFloor((current) => ({
      ...current,
      [floorId]: next,
    }));
  }

  function setDrawingForFloor(next: PlanDrawingDocument) {
    setDrawingsByFloor((current) => ({
      ...current,
      [floorId]: next,
    }));
  }

  function setSelectedForFloor(lineIds: string[]) {
    setSelectedByFloor((current) => ({
      ...current,
      [floorId]: lineIds,
    }));
  }

  React.useEffect(() => {
    if (selectedLine === null || shapeKind(selectedLine) !== "wall") {
      return;
    }
    setWallThicknessMm(selectedLine.thicknessMm);
  }, [selectedLine]);

  const toggleSelectedLock = React.useCallback(() => {
    if (selectedLineIds.length === 0) {
      return;
    }
    const lockAll = !selectedLines.every((line) => isLineLocked(line));
    const selectedIds = new Set(selectedLineIds);
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      return {
        ...drawings,
        [floorId]: {
          ...current,
          lines: current.lines.map((line) =>
            selectedIds.has(line.id) ? { ...line, locked: lockAll } : line,
          ),
        },
      };
    });
  }, [floorId, selectedLineIds, selectedLines]);

  const deleteSelectedLine = React.useCallback(() => {
    if (selectedLineIds.length === 0) {
      return;
    }
    const selectedIds = new Set(selectedLineIds);
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      return {
        ...drawings,
        [floorId]: {
          ...current,
          lines: current.lines.filter((line) => !selectedIds.has(line.id)),
        },
      };
    });
    setSelectedByFloor((current) => ({ ...current, [floorId]: [] }));
  }, [floorId, selectedLineIds]);

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA")
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "w") {
        event.preventDefault();
        setActiveTool("wall");
        return;
      }
      if (key === "s") {
        event.preventDefault();
        setActiveTool("select");
        return;
      }
      if (key === "p") {
        event.preventDefault();
        setActiveTool("pan");
        return;
      }

      if (event.key !== "Delete" && event.key !== "Backspace") {
        return;
      }
      if (selectedLineIds.length === 0) {
        return;
      }
      event.preventDefault();
      deleteSelectedLine();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [deleteSelectedLine, selectedLineIds.length]);

  function onWallThicknessChange(thicknessMm: number) {
    setWallThicknessMm(thicknessMm);
    if (selectedLineIds.length === 0) {
      return;
    }
    const selectedIds = new Set(selectedLineIds);
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      return {
        ...drawings,
        [floorId]: {
          ...current,
          lines: current.lines.map((line) =>
            selectedIds.has(line.id) &&
            !isLineLocked(line) &&
            shapeKind(line) === "wall"
              ? { ...line, thicknessMm }
              : line,
          ),
        },
      };
    });
  }

  function replaceSelected(next: PlanLine) {
    if (isLineLocked(next) || selectedLocked) {
      return;
    }
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      return {
        ...drawings,
        [floorId]: {
          ...current,
          lines: current.lines.map((line) =>
            line.id === next.id ? next : line,
          ),
        },
      };
    });
  }

  function addWallByLength(lengthMm: number) {
    if (!Number.isFinite(lengthMm) || lengthMm <= 0) {
      return;
    }
    const selected = selectedLine ?? undefined;
    const origin =
      selected !== undefined &&
      (shapeKind(selected) === "wall" || shapeKind(selected) === "line")
        ? { x: selected.x2, y: selected.y2 }
        : { x: 0, y: 0 };
    const wall: PlanLine = {
      id: crypto.randomUUID(),
      kind: "wall",
      x1: origin.x,
      y1: origin.y,
      x2: origin.x + lengthMm,
      y2: origin.y,
      thicknessMm: wallThicknessMm,
    };
    setDrawingForFloor({
      ...drawing,
      lines: [...drawing.lines, wall],
    });
    setSelectedForFloor([wall.id]);
    setActiveTool("select");
  }

  function zoomFromToolbar(factor: number) {
    setViewForFloor(zoomAtPoint(view, 400, 320, factor));
  }

  function resetView() {
    setViewForFloor({ ...DEFAULT_PLAN_VIEW });
  }

  const activeFloor =
    HOUSE.floors.find((floor) => floor.id === floorId) ?? HOUSE.floors[0];

  return (
    <div className="flex flex-col gap-6 md:p-2">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Plans</h1>
        <p className="text-sm text-muted-foreground">
          Interior layout playground in millimetres. Architectural PDFs stay on
          the House page.
        </p>
      </div>

      <TooltipProvider>
        <Card>
          <CardHeader className="gap-4 border-b pb-4">
            <CardTitle className="text-base font-medium">
              {activeFloor?.name ?? "Floor plan"}
            </CardTitle>
            <PlanToolbar
              activeTool={activeTool}
              onActiveToolChange={setActiveTool}
              floorId={floorId}
              onFloorChange={setFloorId}
              onZoomIn={() => zoomFromToolbar(1.2)}
              onZoomOut={() => zoomFromToolbar(1 / 1.2)}
              onResetView={resetView}
              hasSelection={selectedLineIds.length > 0}
              selectedLocked={selectedLocked}
              onToggleLock={toggleSelectedLock}
              rightAngle={rightAngle}
              onRightAngleChange={setRightAngle}
              wallThicknessMm={wallThicknessMm}
              onWallThicknessChange={onWallThicknessChange}
            />
            <PlanSizeFields
              selected={selectedLine}
              locked={selectedLocked}
              onReplaceSelected={replaceSelected}
              onAddWall={addWallByLength}
            />
          </CardHeader>
          <CardContent className="pt-4">
            <PlanCanvas
              view={view}
              onViewChange={setViewForFloor}
              activeTool={activeTool}
              drawing={drawing}
              selectedLineIds={selectedLineIds}
              onDrawingChange={setDrawingForFloor}
              onSelectedLineIdsChange={setSelectedForFloor}
              rightAngle={rightAngle}
              wallThicknessMm={wallThicknessMm}
            />
          </CardContent>
        </Card>
      </TooltipProvider>
    </div>
  );
}

function commitNumber(raw: string, apply: (value: number) => void) {
  const value = Number(raw);
  if (Number.isFinite(value) && value > 0) {
    apply(value);
  }
}

function PlanSizeFields({
  selected,
  locked,
  onReplaceSelected,
  onAddWall,
}: {
  selected: PlanLine | null;
  locked: boolean;
  onReplaceSelected: (line: PlanLine) => void;
  onAddWall: (lengthMm: number) => void;
}) {
  const kind = selected === null ? null : shapeKind(selected);
  const lengthMm =
    selected !== null && (kind === "wall" || kind === "line")
      ? Math.round(lineLengthMm(selected))
      : null;
  const box =
    selected !== null && kind === "rectangle"
      ? rectangleSizeMm(selected)
      : selected !== null && kind === "ellipse"
        ? ellipseSizeMm(selected)
        : null;

  const [lengthDraft, setLengthDraft] = React.useState("1000");
  const [widthDraft, setWidthDraft] = React.useState("");
  const [heightDraft, setHeightDraft] = React.useState("");

  React.useEffect(() => {
    if (lengthMm !== null) {
      setLengthDraft(String(lengthMm));
    }
    if (box !== null) {
      setWidthDraft(String(Math.round(box.widthMm)));
      setHeightDraft(String(Math.round(box.heightMm)));
    }
  }, [selected?.id, lengthMm, box?.widthMm, box?.heightMm]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground">
        {kind === "rectangle" || kind === "ellipse" ? "Size" : "Length"}
      </span>
      {box !== null && selected !== null ? (
        <>
          <Input
            type="number"
            min={1}
            aria-label="Width in millimetres"
            className="h-7 w-24"
            disabled={locked}
            value={widthDraft}
            onChange={(event) => setWidthDraft(event.target.value)}
            onBlur={() =>
              commitNumber(widthDraft, (widthMm) => {
                const heightMm = Number(heightDraft);
                if (!Number.isFinite(heightMm) || heightMm <= 0) {
                  return;
                }
                onReplaceSelected(
                  kind === "ellipse"
                    ? setEllipseSize(selected, widthMm, heightMm)
                    : setRectangleSize(selected, widthMm, heightMm),
                );
              })
            }
          />
          <span className="text-xs text-muted-foreground">×</span>
          <Input
            type="number"
            min={1}
            aria-label="Height in millimetres"
            className="h-7 w-24"
            disabled={locked}
            value={heightDraft}
            onChange={(event) => setHeightDraft(event.target.value)}
            onBlur={() =>
              commitNumber(heightDraft, (heightMm) => {
                const widthMm = Number(widthDraft);
                if (!Number.isFinite(widthMm) || widthMm <= 0) {
                  return;
                }
                onReplaceSelected(
                  kind === "ellipse"
                    ? setEllipseSize(selected, widthMm, heightMm)
                    : setRectangleSize(selected, widthMm, heightMm),
                );
              })
            }
          />
          <span className="text-xs text-muted-foreground">mm</span>
        </>
      ) : (
        <>
          <Input
            type="number"
            min={1}
            aria-label="Length in millimetres"
            className="h-7 w-24"
            disabled={locked && selected !== null && lengthMm !== null}
            value={lengthDraft}
            onChange={(event) => setLengthDraft(event.target.value)}
            onBlur={() => {
              if (selected === null || lengthMm === null) {
                return;
              }
              commitNumber(lengthDraft, (nextLength) => {
                onReplaceSelected(setLineLength(selected, nextLength));
              });
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              }
            }}
          />
          <span className="text-xs text-muted-foreground">mm</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => commitNumber(lengthDraft, onAddWall)}
          >
            Add wall
          </Button>
        </>
      )}
    </div>
  );
}
