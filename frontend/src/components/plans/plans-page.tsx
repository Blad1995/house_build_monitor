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
  catalogItem,
  flipObjectFacing,
  flipObjectHand,
  rotateObjectBy,
} from "@/lib/plan-catalog";
import {
  createEmptyDrawing,
  DEFAULT_PLAN_VIEW,
  DEFAULT_WALL_THICKNESS_MM,
  ellipseSizeMm,
  ensureDrawingForFloor,
  isLineLocked,
  isObjectLocked,
  lineLengthMm,
  rectangleSizeMm,
  setEllipseSize,
  setLineLength,
  setRectangleSize,
  shapeKind,
  zoomAtPoint,
  type PlanCatalogKind,
  type PlanDrawingDocument,
  type PlanFacing,
  type PlanHand,
  type PlanLine,
  type PlanObject,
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
  const [placeKind, setPlaceKind] = React.useState<PlanCatalogKind | null>(
    null,
  );
  const [previewRotationDeg, setPreviewRotationDeg] = React.useState(0);
  const [previewFacing, setPreviewFacing] = React.useState<PlanFacing>(1);
  const [previewHand, setPreviewHand] = React.useState<PlanHand>("left");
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
  const selectedIds = React.useMemo(
    () => selectedByFloor[floorId] ?? [],
    [selectedByFloor, floorId],
  );
  const selectedLines = drawing.lines.filter((line) =>
    selectedIds.includes(line.id),
  );
  const selectedObjects = drawing.objects.filter((object) =>
    selectedIds.includes(object.id),
  );
  const selectedLine =
    selectedLines.length === 1 && selectedObjects.length === 0
      ? selectedLines[0] ?? null
      : null;
  const selectedObject =
    selectedObjects.length === 1 && selectedLines.length === 0
      ? selectedObjects[0] ?? null
      : null;
  const mixedSelection =
    selectedIds.length > 1 ||
    (selectedLines.length > 0 && selectedObjects.length > 0);
  const selectedLocked =
    selectedIds.length > 0 &&
    selectedLines.every((line) => isLineLocked(line)) &&
    selectedObjects.every((object) => isObjectLocked(object));
  const canRotateSelection = selectedObjects.some(
    (object) => !isObjectLocked(object) && catalogItem(object.kind).canRotate,
  );
  const canFlipSelection = selectedObjects.some(
    (object) => !isObjectLocked(object) && catalogItem(object.kind).canFlip,
  );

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

  function setSelectedForFloor(ids: string[]) {
    setSelectedByFloor((current) => ({
      ...current,
      [floorId]: ids,
    }));
  }

  function onActiveToolChange(tool: PlanToolId) {
    setPlaceKind(null);
    setActiveTool(tool);
  }

  React.useEffect(() => {
    if (selectedLine === null || shapeKind(selectedLine) !== "wall") {
      return;
    }
    setWallThicknessMm(selectedLine.thicknessMm);
  }, [selectedLine]);

  const toggleSelectedLock = React.useCallback(() => {
    if (selectedIds.length === 0) {
      return;
    }
    const lockAll = !selectedLocked;
    const selectedIdSet = new Set(selectedIds);
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      return {
        ...drawings,
        [floorId]: {
          ...current,
          lines: current.lines.map((line) =>
            selectedIdSet.has(line.id) ? { ...line, locked: lockAll } : line,
          ),
          objects: current.objects.map((object) =>
            selectedIdSet.has(object.id)
              ? { ...object, locked: lockAll }
              : object,
          ),
        },
      };
    });
  }, [floorId, selectedIds, selectedLocked]);

  const deleteSelected = React.useCallback(() => {
    if (selectedIds.length === 0) {
      return;
    }
    const selectedIdSet = new Set(selectedIds);
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      return {
        ...drawings,
        [floorId]: {
          ...current,
          lines: current.lines.filter((line) => !selectedIdSet.has(line.id)),
          objects: current.objects.filter(
            (object) => !selectedIdSet.has(object.id),
          ),
        },
      };
    });
    setSelectedByFloor((current) => ({ ...current, [floorId]: [] }));
  }, [floorId, selectedIds]);

  const rotateSelectedObjects = React.useCallback(() => {
    if (!canRotateSelection) {
      return;
    }
    const selectedIdSet = new Set(selectedIds);
    let previewRotation: number | null = null;
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      const objects = current.objects.map((object) => {
        if (!selectedIdSet.has(object.id) || isObjectLocked(object)) {
          return object;
        }
        const next = rotateObjectBy(object, 90);
        if (next.rotationDeg !== object.rotationDeg) {
          previewRotation = next.rotationDeg;
        }
        return next;
      });
      return {
        ...drawings,
        [floorId]: { ...current, objects },
      };
    });
    if (previewRotation !== null) {
      setPreviewRotationDeg(previewRotation);
    }
  }, [canRotateSelection, floorId, selectedIds]);

  const flipSelectedFacing = React.useCallback(() => {
    if (!canFlipSelection) {
      return;
    }
    const selectedIdSet = new Set(selectedIds);
    let previewFacingNext: PlanFacing | null = null;
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      const objects = current.objects.map((object) => {
        if (!selectedIdSet.has(object.id) || isObjectLocked(object)) {
          return object;
        }
        const next = flipObjectFacing(object);
        if (next.facing !== object.facing) {
          previewFacingNext = next.facing;
        }
        return next;
      });
      return {
        ...drawings,
        [floorId]: { ...current, objects },
      };
    });
    if (previewFacingNext !== null) {
      setPreviewFacing(previewFacingNext);
    }
  }, [canFlipSelection, floorId, selectedIds]);

  const flipSelectedHand = React.useCallback(() => {
    if (!canFlipSelection) {
      return;
    }
    const selectedIdSet = new Set(selectedIds);
    let previewHandNext: PlanHand | null = null;
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      const objects = current.objects.map((object) => {
        if (!selectedIdSet.has(object.id) || isObjectLocked(object)) {
          return object;
        }
        const next = flipObjectHand(object);
        if (next.hand !== object.hand) {
          previewHandNext = next.hand;
        }
        return next;
      });
      return {
        ...drawings,
        [floorId]: { ...current, objects },
      };
    });
    if (previewHandNext !== null) {
      setPreviewHand(previewHandNext);
    }
  }, [canFlipSelection, floorId, selectedIds]);

  const cycleSelectedOpeningPose = React.useCallback(() => {
    if (!canFlipSelection) {
      return;
    }
    const selectedIdSet = new Set(selectedIds);
    let previewFacingNext: PlanFacing | null = null;
    let previewHandNext: PlanHand | null = null;
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      const objects = current.objects.map((object) => {
        if (
          !selectedIdSet.has(object.id) ||
          isObjectLocked(object) ||
          !catalogItem(object.kind).canFlip
        ) {
          return object;
        }
        const nextPose = nextOpeningPose(object.facing, object.hand);
        previewFacingNext = nextPose.facing;
        previewHandNext = nextPose.hand;
        return {
          ...object,
          facing: nextPose.facing,
          hand: nextPose.hand,
        };
      });
      return {
        ...drawings,
        [floorId]: { ...current, objects },
      };
    });
    if (previewFacingNext !== null) {
      setPreviewFacing(previewFacingNext);
    }
    if (previewHandNext !== null) {
      setPreviewHand(previewHandNext);
    }
  }, [canFlipSelection, floorId, selectedIds]);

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
      if (key === "escape" && placeKind !== null) {
        event.preventDefault();
        setPlaceKind(null);
        setActiveTool("select");
        return;
      }
      if (key === "w") {
        event.preventDefault();
        setPlaceKind(null);
        setActiveTool("wall");
        return;
      }
      if (key === "s") {
        event.preventDefault();
        setPlaceKind(null);
        setActiveTool("select");
        return;
      }
      if (key === "p") {
        event.preventDefault();
        setPlaceKind(null);
        setActiveTool("pan");
        return;
      }
      if (key === "r" && canRotateSelection) {
        event.preventDefault();
        rotateSelectedObjects();
        return;
      }
      if (key === "f" && canFlipSelection) {
        event.preventDefault();
        cycleSelectedOpeningPose();
        return;
      }

      if (event.key !== "Delete" && event.key !== "Backspace") {
        return;
      }
      if (selectedIds.length === 0) {
        return;
      }
      event.preventDefault();
      deleteSelected();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [
    canFlipSelection,
    canRotateSelection,
    cycleSelectedOpeningPose,
    deleteSelected,
    placeKind,
    rotateSelectedObjects,
    selectedIds.length,
  ]);

  function onWallThicknessChange(thicknessMm: number) {
    setWallThicknessMm(thicknessMm);
    if (selectedIds.length === 0) {
      return;
    }
    const selectedIdSet = new Set(selectedIds);
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      return {
        ...drawings,
        [floorId]: {
          ...current,
          lines: current.lines.map((line) =>
            selectedIdSet.has(line.id) &&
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
    setPlaceKind(null);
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
              onActiveToolChange={onActiveToolChange}
              floorId={floorId}
              onFloorChange={setFloorId}
              onZoomIn={() => zoomFromToolbar(1.2)}
              onZoomOut={() => zoomFromToolbar(1 / 1.2)}
              onResetView={resetView}
              hasSelection={selectedIds.length > 0}
              selectedLocked={selectedLocked}
              onToggleLock={toggleSelectedLock}
              rightAngle={rightAngle}
              onRightAngleChange={setRightAngle}
              wallThicknessMm={wallThicknessMm}
              onWallThicknessChange={onWallThicknessChange}
              placeKind={placeKind}
              onPlaceKindChange={setPlaceKind}
              canRotateSelection={canRotateSelection}
              canFlipSelection={canFlipSelection}
              onRotateSelection={rotateSelectedObjects}
              onFlipFacing={flipSelectedFacing}
              onFlipHand={flipSelectedHand}
            />
            <PlanSizeFields
              selectedLine={selectedLine}
              selectedObject={selectedObject}
              mixedSelection={mixedSelection}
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
              placeKind={placeKind}
              previewRotationDeg={previewRotationDeg}
              previewFacing={previewFacing}
              previewHand={previewHand}
              drawing={drawing}
              selectedIds={selectedIds}
              onDrawingChange={setDrawingForFloor}
              onSelectedIdsChange={setSelectedForFloor}
              rightAngle={rightAngle}
              wallThicknessMm={wallThicknessMm}
            />
          </CardContent>
        </Card>
      </TooltipProvider>
    </div>
  );
}

function nextOpeningPose(
  facing: PlanFacing,
  hand: PlanHand,
): { facing: PlanFacing; hand: PlanHand } {
  if (facing === 1 && hand === "left") {
    return { facing: 1, hand: "right" };
  }
  if (facing === 1 && hand === "right") {
    return { facing: -1, hand: "left" };
  }
  if (facing === -1 && hand === "left") {
    return { facing: -1, hand: "right" };
  }
  return { facing: 1, hand: "left" };
}

function commitNumber(raw: string, apply: (value: number) => void) {
  const value = Number(raw);
  if (Number.isFinite(value) && value > 0) {
    apply(value);
  }
}

function PlanSizeFields({
  selectedLine,
  selectedObject,
  mixedSelection,
  locked,
  onReplaceSelected,
  onAddWall,
}: {
  selectedLine: PlanLine | null;
  selectedObject: PlanObject | null;
  mixedSelection: boolean;
  locked: boolean;
  onReplaceSelected: (line: PlanLine) => void;
  onAddWall: (lengthMm: number) => void;
}) {
  const kind = selectedLine === null ? null : shapeKind(selectedLine);
  const lengthMm =
    selectedLine !== null && (kind === "wall" || kind === "line")
      ? Math.round(lineLengthMm(selectedLine))
      : null;
  const box =
    selectedLine !== null && kind === "rectangle"
      ? rectangleSizeMm(selectedLine)
      : selectedLine !== null && kind === "ellipse"
        ? ellipseSizeMm(selectedLine)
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
  }, [selectedLine?.id, lengthMm, box?.widthMm, box?.heightMm]);

  if (mixedSelection) {
    return null;
  }

  if (selectedObject !== null) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Size</span>
        <Input
          type="number"
          min={1}
          aria-label="Width in millimetres"
          className="h-7 w-24"
          disabled
          value={String(Math.round(selectedObject.widthMm))}
          readOnly
        />
        <span className="text-xs text-muted-foreground">×</span>
        <Input
          type="number"
          min={1}
          aria-label="Depth in millimetres"
          className="h-7 w-24"
          disabled
          value={String(Math.round(selectedObject.depthMm))}
          readOnly
        />
        <span className="text-xs text-muted-foreground">mm</span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground">
        {kind === "rectangle" || kind === "ellipse" ? "Size" : "Length"}
      </span>
      {box !== null && selectedLine !== null ? (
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
                    ? setEllipseSize(selectedLine, widthMm, heightMm)
                    : setRectangleSize(selectedLine, widthMm, heightMm),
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
                    ? setEllipseSize(selectedLine, widthMm, heightMm)
                    : setRectangleSize(selectedLine, widthMm, heightMm),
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
            disabled={locked && selectedLine !== null && lengthMm !== null}
            value={lengthDraft}
            onChange={(event) => setLengthDraft(event.target.value)}
            onBlur={() => {
              if (selectedLine === null || lengthMm === null) {
                return;
              }
              commitNumber(lengthDraft, (nextLength) => {
                onReplaceSelected(setLineLength(selectedLine, nextLength));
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
