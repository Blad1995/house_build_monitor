"use client";

import * as React from "react";

import { PlanCanvas } from "@/components/plans/plan-canvas";
import { PlanToolbar, type PlanToolId } from "@/components/plans/plan-toolbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TooltipProvider } from "@/components/ui/tooltip";
import { HOUSE } from "@/content/house";
import {
  canSetObjectHeight,
  catalogItem,
  flipObjectFacing,
  flipObjectHand,
  objectHeightMm,
  rotateObjectBy,
  setObjectHeight,
  setObjectSize,
  snapOpeningToWall,
  wallFixtureFaceCenter,
} from "@/lib/plan-catalog";
import { ApiError } from "@/lib/api";
import {
  fetchPlanDrawings,
  fetchPlanExportPdf,
  savePlanDrawing,
} from "@/lib/plans";
import {
  createEmptyDrawing,
  DEFAULT_PLAN_VIEW,
  DEFAULT_WALL_THICKNESS_MM,
  WALL_THICKNESS_OPTIONS_MM,
  MAX_SOCKET_HEIGHT_MM,
  MIN_OBJECT_SIZE_MM,
  MIN_SOCKET_HEIGHT_MM,
  ensureDrawingForFloor,
  isLineLocked,
  isObjectLocked,
  lineLengthMm,
  normalizeRotationDeg,
  setLineLength,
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

function drawingPersistenceKey(drawing: PlanDrawingDocument): string {
  return JSON.stringify({
    gridMm: drawing.gridMm,
    lines: drawing.lines,
    objects: drawing.objects,
  });
}

function mergeLoadedDrawings(
  loaded: Record<string, PlanDrawingDocument>,
): Record<string, PlanDrawingDocument> {
  return Object.fromEntries(
    HOUSE.floors.map((floor) => [
      floor.id,
      loaded[floor.id] ?? createEmptyDrawing(floor.id),
    ]),
  );
}

function initialSavedSignaturesByFloor(): Record<string, string> {
  return Object.fromEntries(
    HOUSE.floors.map((floor) => [
      floor.id,
      drawingPersistenceKey(createEmptyDrawing(floor.id)),
    ]),
  );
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
  const [plansLoadState, setPlansLoadState] = React.useState<
    "loading" | "ready" | "error"
  >("loading");
  const [plansLoadError, setPlansLoadError] = React.useState<string | null>(
    null,
  );
  const [savedSignaturesByFloor, setSavedSignaturesByFloor] = React.useState(
    initialSavedSignaturesByFloor,
  );
  const [savePending, setSavePending] = React.useState(false);
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [floorIdsWithSavedDrawing, setFloorIdsWithSavedDrawing] =
    React.useState<ReadonlySet<string>>(() => new Set());
  const [exportPending, setExportPending] = React.useState(false);
  const [exportError, setExportError] = React.useState<string | null>(null);

  const loadPlans = React.useCallback(async () => {
    setPlansLoadState("loading");
    setPlansLoadError(null);
    try {
      const loaded = await fetchPlanDrawings();
      const merged = mergeLoadedDrawings(loaded);
      setFloorIdsWithSavedDrawing(new Set(Object.keys(loaded)));
      setDrawingsByFloor(merged);
      setSavedSignaturesByFloor(
        Object.fromEntries(
          HOUSE.floors.map((floor) => [
            floor.id,
            drawingPersistenceKey(merged[floor.id]),
          ]),
        ),
      );
      setPlansLoadState("ready");
    } catch (error) {
      setPlansLoadState("error");
      setPlansLoadError(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Failed to load saved plans",
      );
    }
  }, []);

  React.useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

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
  const placeCatalog = placeKind !== null ? catalogItem(placeKind) : null;
  const canRotateSelection =
    (placeCatalog !== null && placeCatalog.canRotate) ||
    selectedObjects.some(
      (object) => !isObjectLocked(object) && catalogItem(object.kind).canRotate,
    );
  const canFlipSelection =
    (placeCatalog !== null && placeCatalog.flipMode === "opening") ||
    selectedObjects.some(
      (object) =>
        !isObjectLocked(object) &&
        catalogItem(object.kind).flipMode === "opening",
    );
  const canMirrorSelection =
    (placeCatalog !== null && placeCatalog.flipMode === "mirror") ||
    selectedObjects.some(
      (object) =>
        !isObjectLocked(object) &&
        catalogItem(object.kind).flipMode === "mirror",
    );
  const canFacingFlipSelection =
    (placeCatalog !== null && placeCatalog.flipMode === "facing") ||
    selectedObjects.some(
      (object) =>
        !isObjectLocked(object) &&
        catalogItem(object.kind).flipMode === "facing",
    );
  const canCycleFlip =
    (placeCatalog !== null &&
      (placeCatalog.flipMode === "opening" ||
        placeCatalog.flipMode === "mirror" ||
        placeCatalog.flipMode === "facing")) ||
    canFlipSelection ||
    canMirrorSelection ||
    canFacingFlipSelection;

  const isDirty =
    plansLoadState === "ready" &&
    drawingPersistenceKey(drawing) !== savedSignaturesByFloor[floorId];

  function handleFloorChange(nextFloorId: string) {
    if (nextFloorId === floorId) {
      return;
    }
    if (plansLoadState === "ready") {
      const currentDrawing = ensureDrawingForFloor(
        floorId,
        drawingsByFloor[floorId],
      );
      const floorDirty =
        drawingPersistenceKey(currentDrawing) !==
        savedSignaturesByFloor[floorId];
      if (
        floorDirty &&
        !window.confirm(
          "You have unsaved changes on this floor. Switch without saving?",
        )
      ) {
        return;
      }
    }
    setFloorId(nextFloorId);
  }

  const hasSavedDrawingOnServer = floorIdsWithSavedDrawing.has(floorId);
  const canExportPdf =
    plansLoadState === "ready" && hasSavedDrawingOnServer && !exportPending;

  async function handleExportPdf() {
    setExportError(null);
    setExportPending(true);
    try {
      const blob = await fetchPlanExportPdf(floorId);
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = `plan-${floorId}.pdf`;
        link.rel = "noopener";
        link.click();
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      setExportError(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Export failed",
      );
    } finally {
      setExportPending(false);
    }
  }

  async function handleSavePlan() {
    setSaveMessage(null);
    setSaveError(null);
    setSavePending(true);
    try {
      const toSave = ensureDrawingForFloor(floorId, drawingsByFloor[floorId]);
      await savePlanDrawing(floorId, toSave);
      const signature = drawingPersistenceKey(toSave);
      setSavedSignaturesByFloor((current) => ({
        ...current,
        [floorId]: signature,
      }));
      setFloorIdsWithSavedDrawing((current) => new Set([...current, floorId]));
      setSaveMessage("Plan saved");
    } catch (error) {
      setSaveError(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Save failed",
      );
    } finally {
      setSavePending(false);
    }
  }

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
    if (selectedLine === null) {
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
    if (placeKind !== null) {
      if (!catalogItem(placeKind).canRotate) {
        return;
      }
      setPreviewRotationDeg((rotationDeg) =>
        normalizeRotationDeg(rotationDeg + 90),
      );
      return;
    }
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
  }, [canRotateSelection, floorId, placeKind, selectedIds]);

  const cyclePlaceOpeningPreview = React.useCallback(() => {
    const nextPose = nextOpeningPose(previewFacing, previewHand);
    setPreviewFacing(nextPose.facing);
    setPreviewHand(nextPose.hand);
  }, [previewFacing, previewHand]);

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
          catalogItem(object.kind).flipMode !== "opening"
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

  const flipFacingSelected = React.useCallback(() => {
    if (!canFacingFlipSelection) {
      return;
    }
    const selectedIdSet = new Set(selectedIds);
    let previewFacingNext: PlanFacing | null = null;
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      const objects = current.objects.map((object) => {
        if (
          !selectedIdSet.has(object.id) ||
          isObjectLocked(object) ||
          catalogItem(object.kind).flipMode !== "facing"
        ) {
          return object;
        }
        const next = flipObjectFacing(object);
        if (next.facing !== object.facing) {
          previewFacingNext = next.facing;
        }
        if (next.kind !== "light-wall") {
          return next;
        }
        const snap = snapOpeningToWall({
          x: next.x,
          y: next.y,
          lines: current.lines,
          scale: 0.02,
          gridMm: current.gridMm,
          rotationDeg: next.rotationDeg,
          widthMm: next.widthMm,
        });
        if (!snap.snapped) {
          return next;
        }
        const center = wallFixtureFaceCenter({
          wallX: snap.x,
          wallY: snap.y,
          rotationDeg: snap.rotationDeg,
          wallThicknessMm: snap.depthMm,
          fixtureDepthMm: next.depthMm,
          facing: next.facing,
        });
        return {
          ...next,
          x: center.x,
          y: center.y,
          rotationDeg: snap.rotationDeg,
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
  }, [canFacingFlipSelection, floorId, selectedIds]);

  const flipMirrorSelected = React.useCallback(() => {
    if (!canMirrorSelection) {
      return;
    }
    const selectedIdSet = new Set(selectedIds);
    let previewHandNext: PlanHand | null = null;
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      const objects = current.objects.map((object) => {
        if (
          !selectedIdSet.has(object.id) ||
          isObjectLocked(object) ||
          catalogItem(object.kind).flipMode !== "mirror"
        ) {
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
  }, [canMirrorSelection, floorId, selectedIds]);

  const cycleFlipSelection = React.useCallback(() => {
    if (placeKind !== null) {
      const flipMode = catalogItem(placeKind).flipMode;
      if (flipMode === "opening") {
        cyclePlaceOpeningPreview();
      } else if (flipMode === "mirror") {
        setPreviewHand((hand) => (hand === "left" ? "right" : "left"));
      } else if (flipMode === "facing") {
        setPreviewFacing((facing) => (facing === 1 ? -1 : 1));
      }
      return;
    }
    if (!canCycleFlip) {
      return;
    }
    if (canFlipSelection) {
      cycleSelectedOpeningPose();
    } else if (canMirrorSelection) {
      flipMirrorSelected();
    } else if (canFacingFlipSelection) {
      flipFacingSelected();
    }
  }, [
    canCycleFlip,
    canFacingFlipSelection,
    canFlipSelection,
    canMirrorSelection,
    cyclePlaceOpeningPreview,
    cycleSelectedOpeningPose,
    flipFacingSelected,
    flipMirrorSelected,
    placeKind,
  ]);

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
      if (key === "f" && canCycleFlip) {
        event.preventDefault();
        cycleFlipSelection();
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
    canCycleFlip,
    canRotateSelection,
    cycleFlipSelection,
    deleteSelected,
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
            selectedIdSet.has(line.id) && !isLineLocked(line)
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

  function replaceSelectedObject(next: PlanObject) {
    if (isObjectLocked(next) || selectedLocked) {
      return;
    }
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      return {
        ...drawings,
        [floorId]: {
          ...current,
          objects: current.objects.map((object) =>
            object.id === next.id ? next : object,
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
      selected !== undefined
        ? { x: selected.x2, y: selected.y2 }
        : { x: 0, y: 0 };
    const wall: PlanLine = {
      id: crypto.randomUUID(),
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
  }

  function onObjectPlaced(kind: PlanCatalogKind) {
    if (catalogItem(kind).selectAfterPlace) {
      setPlaceKind(null);
      setActiveTool("select");
    }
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
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Plans</h1>
          <p className="text-sm text-muted-foreground">
            Interior layout playground in millimetres. Architectural PDFs stay
            on the House page.
          </p>
          {plansLoadError !== null ? (
            <p className="text-sm text-destructive">{plansLoadError}</p>
          ) : null}
          {saveMessage !== null ? (
            <p className="text-sm text-muted-foreground">{saveMessage}</p>
          ) : null}
          {saveError !== null ? (
            <p className="text-sm text-destructive">{saveError}</p>
          ) : null}
          {exportError !== null ? (
            <p className="text-sm text-destructive">{exportError}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={!canExportPdf}
            onClick={() => void handleExportPdf()}
          >
            {exportPending ? "Exporting…" : "Export PDF"}
          </Button>
          <Button
            type="button"
            disabled={
              plansLoadState !== "ready" || savePending || !isDirty
            }
            onClick={() => void handleSavePlan()}
          >
            {savePending ? "Saving…" : "Save"}
          </Button>
        </div>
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
              onFloorChange={handleFloorChange}
              onZoomIn={() => zoomFromToolbar(1.2)}
              onZoomOut={() => zoomFromToolbar(1 / 1.2)}
              onResetView={resetView}
              hasSelection={selectedIds.length > 0}
              selectedLocked={selectedLocked}
              onToggleLock={toggleSelectedLock}
              rightAngle={rightAngle}
              onRightAngleChange={setRightAngle}
              placeKind={placeKind}
              onPlaceKindChange={setPlaceKind}
              canRotateSelection={canRotateSelection}
              canCycleFlip={canCycleFlip}
              onRotateSelection={rotateSelectedObjects}
              onCycleFlip={cycleFlipSelection}
            />
            <PlanSizeFields
              selectedLine={selectedLine}
              selectedObject={selectedObject}
              mixedSelection={mixedSelection}
              locked={selectedLocked}
              gridMm={drawing.gridMm}
              wallThicknessMm={wallThicknessMm}
              onWallThicknessChange={onWallThicknessChange}
              onReplaceSelected={replaceSelected}
              onReplaceSelectedObject={replaceSelectedObject}
              onAddWall={addWallByLength}
            />
          </CardHeader>
          <CardContent className="pt-4">
            {plansLoadState === "loading" ? (
              <p className="text-sm text-muted-foreground">Loading saved plan…</p>
            ) : null}
            {plansLoadState === "error" ? (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-muted-foreground">
                  Saved plans could not be loaded. Retry or fix the connection and
                  refresh.
                </p>
                <Button type="button" variant="outline" onClick={() => void loadPlans()}>
                  Retry load
                </Button>
              </div>
            ) : null}
            {plansLoadState === "ready" ? (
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
              onPreviewRotationDegChange={setPreviewRotationDeg}
              rightAngle={rightAngle}
              wallThicknessMm={wallThicknessMm}
              onObjectPlaced={onObjectPlaced}
            />
            ) : null}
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

function commitObjectSizeMm(raw: string, apply: (value: number) => void) {
  const value = Number(raw);
  if (Number.isFinite(value) && value >= MIN_OBJECT_SIZE_MM) {
    apply(value);
  }
}

function PlanSizeFields({
  selectedLine,
  selectedObject,
  mixedSelection,
  locked,
  gridMm,
  wallThicknessMm,
  onWallThicknessChange,
  onReplaceSelected,
  onReplaceSelectedObject,
  onAddWall,
}: {
  selectedLine: PlanLine | null;
  selectedObject: PlanObject | null;
  mixedSelection: boolean;
  locked: boolean;
  gridMm: number;
  wallThicknessMm: number;
  onWallThicknessChange: (thicknessMm: number) => void;
  onReplaceSelected: (line: PlanLine) => void;
  onReplaceSelectedObject: (object: PlanObject) => void;
  onAddWall: (lengthMm: number) => void;
}) {
  const lengthMm =
    selectedLine !== null ? Math.round(lineLengthMm(selectedLine)) : null;

  const [lengthDraft, setLengthDraft] = React.useState("1000");
  const [objectWidthDraft, setObjectWidthDraft] = React.useState("");
  const [objectDepthDraft, setObjectDepthDraft] = React.useState("");
  const [objectHeightDraft, setObjectHeightDraft] = React.useState("");

  const objectCanResize =
    selectedObject !== null && catalogItem(selectedObject.kind).canResize;
  const objectCanResizeDepth =
    selectedObject !== null && catalogItem(selectedObject.kind).canResizeDepth;
  const objectCanSetHeight =
    selectedObject !== null && canSetObjectHeight(selectedObject.kind);

  React.useEffect(() => {
    if (lengthMm !== null) {
      setLengthDraft(String(lengthMm));
    }
  }, [selectedLine?.id, lengthMm]);

  React.useEffect(() => {
    if (selectedObject !== null) {
      setObjectWidthDraft(String(Math.round(selectedObject.widthMm)));
      setObjectDepthDraft(String(Math.round(selectedObject.depthMm)));
      setObjectHeightDraft(String(objectHeightMm(selectedObject)));
    }
  }, [selectedObject]);

  if (mixedSelection) {
    return null;
  }

  if (selectedObject !== null) {
    const commitWidth = () => {
      commitObjectSizeMm(objectWidthDraft, (widthMm) => {
        const depthMm = objectCanResizeDepth
          ? Number(objectDepthDraft)
          : selectedObject.depthMm;
        if (
          objectCanResizeDepth &&
          (!Number.isFinite(depthMm) || depthMm < MIN_OBJECT_SIZE_MM)
        ) {
          return;
        }
        onReplaceSelectedObject(
          setObjectSize(selectedObject, widthMm, depthMm, gridMm),
        );
      });
    };
    const commitDepth = () => {
      commitObjectSizeMm(objectDepthDraft, (depthMm) => {
        const widthMm = Number(objectWidthDraft);
        if (!Number.isFinite(widthMm) || widthMm < MIN_OBJECT_SIZE_MM) {
          return;
        }
        onReplaceSelectedObject(
          setObjectSize(selectedObject, widthMm, depthMm, gridMm),
        );
      });
    };
    const commitHeight = () => {
      const heightMm = Number(objectHeightDraft);
      if (
        !Number.isFinite(heightMm) ||
        heightMm < MIN_SOCKET_HEIGHT_MM ||
        heightMm > MAX_SOCKET_HEIGHT_MM
      ) {
        setObjectHeightDraft(String(objectHeightMm(selectedObject)));
        return;
      }
      onReplaceSelectedObject(setObjectHeight(selectedObject, heightMm));
    };
    return (
      <div className="flex flex-wrap items-center gap-2">
        {objectCanResize ? (
          <>
            <span className="text-xs text-muted-foreground">Size</span>
            <Input
              type="number"
              min={MIN_OBJECT_SIZE_MM}
              aria-label="Width in millimetres"
              className="h-7 w-24"
              disabled={locked}
              value={objectWidthDraft}
              onChange={(event) => setObjectWidthDraft(event.target.value)}
              onBlur={commitWidth}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.currentTarget.blur();
                }
              }}
            />
            <span className="text-xs text-muted-foreground">×</span>
            <Input
              type="number"
              min={MIN_OBJECT_SIZE_MM}
              aria-label="Depth in millimetres"
              className="h-7 w-24"
              disabled={locked || !objectCanResizeDepth}
              value={objectDepthDraft}
              onChange={(event) => setObjectDepthDraft(event.target.value)}
              onBlur={commitDepth}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.currentTarget.blur();
                }
              }}
            />
            <span className="text-xs text-muted-foreground">mm</span>
          </>
        ) : null}
        {objectCanSetHeight ? (
          <>
            <span className="text-xs text-muted-foreground">Height</span>
            <Input
              type="number"
              min={MIN_SOCKET_HEIGHT_MM}
              max={MAX_SOCKET_HEIGHT_MM}
              aria-label="Height above the floor in millimetres"
              className="h-7 w-24"
              disabled={locked}
              value={objectHeightDraft}
              onChange={(event) => setObjectHeightDraft(event.target.value)}
              onBlur={commitHeight}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.currentTarget.blur();
                }
              }}
            />
            <span className="text-xs text-muted-foreground">mm above floor</span>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground">Length</span>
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
      {selectedLine !== null ? (
        <>
          <span className="text-xs text-muted-foreground">Thickness</span>
          <ToggleGroup
            variant="outline"
            size="sm"
            value={[String(wallThicknessMm)]}
            onValueChange={(values) => {
              const next = values.at(-1);
              if (next === undefined) {
                return;
              }
              const thicknessMm = Number(next);
              if (Number.isFinite(thicknessMm)) {
                onWallThicknessChange(thicknessMm);
              }
            }}
            aria-label="Wall thickness"
          >
            {WALL_THICKNESS_OPTIONS_MM.map((thicknessMm) => (
              <ToggleGroupItem
                key={thicknessMm}
                value={String(thicknessMm)}
                aria-label={`${thicknessMm} millimetres`}
              >
                {thicknessMm}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Input
            type="number"
            inputMode="decimal"
            min={1}
            step={1}
            aria-label="Custom wall thickness in millimetres"
            className="h-7 w-20"
            placeholder="Custom"
            value={
              WALL_THICKNESS_OPTIONS_MM.some(
                (option) => option === wallThicknessMm,
              )
                ? ""
                : String(wallThicknessMm)
            }
            onChange={(event) => {
              const thicknessMm = Number(event.target.value);
              if (Number.isFinite(thicknessMm) && thicknessMm > 0) {
                onWallThicknessChange(thicknessMm);
              }
            }}
          />
        </>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => commitNumber(lengthDraft, onAddWall)}
      >
        Add wall
      </Button>
    </div>
  );
}
