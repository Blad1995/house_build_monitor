"use client";

import * as React from "react";

import { Plan3dOverlay } from "@/components/plans/plan-3d-overlay";
import { PlanCanvas } from "@/components/plans/plan-canvas";
import { PlanToolbar, type PlanToolId } from "@/components/plans/plan-toolbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  sitsOnWallFace,
  snapOpeningToWall,
  wallFixtureFaceCenter,
  wallSnapKeepsCatalogSize,
} from "@/lib/plan-catalog";
import { ApiError } from "@/lib/api";
import {
  fetchFloorCoverings,
  patchFloorCovering,
  uploadFloorCovering,
  type FloorCovering,
} from "@/lib/floor-coverings";
import { fetchPlanDrawings, savePlanDrawing } from "@/lib/plans";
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
  type PlanRoom,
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
    rooms: drawing.rooms ?? [],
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
  const [plan3dOpen, setPlan3dOpen] = React.useState(false);
  const [coverings, setCoverings] = React.useState<FloorCovering[]>([]);

  const loadPlans = React.useCallback(async () => {
    setPlansLoadState("loading");
    setPlansLoadError(null);
    try {
      const loaded = await fetchPlanDrawings();
      const merged = mergeLoadedDrawings(loaded);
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

  const loadCoverings = React.useCallback(async () => {
    try {
      const loaded = await fetchFloorCoverings();
      setCoverings(loaded);
    } catch {
      setCoverings([]);
    }
  }, []);

  React.useEffect(() => {
    void loadCoverings();
  }, [loadCoverings]);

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
  const selectedRooms = (drawing.rooms ?? []).filter((room) =>
    selectedIds.includes(room.id),
  );
  const selectedLine =
    selectedLines.length === 1 &&
    selectedObjects.length === 0 &&
    selectedRooms.length === 0
      ? selectedLines[0] ?? null
      : null;
  const selectedObject =
    selectedObjects.length === 1 &&
    selectedLines.length === 0 &&
    selectedRooms.length === 0
      ? selectedObjects[0] ?? null
      : null;
  const selectedRoom =
    selectedRooms.length === 1 &&
    selectedLines.length === 0 &&
    selectedObjects.length === 0
      ? selectedRooms[0] ?? null
      : null;
  const mixedSelection =
    selectedIds.length > 1 ||
    (selectedLines.length > 0 && selectedObjects.length > 0) ||
    (selectedLines.length > 0 && selectedRooms.length > 0) ||
    (selectedObjects.length > 0 && selectedRooms.length > 0);
  const selectedLocked =
    selectedIds.length > 0 &&
    (selectedLines.length > 0 || selectedObjects.length > 0) &&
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
          rooms: (current.rooms ?? []).filter(
            (room) => !selectedIdSet.has(room.id),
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
        if (!sitsOnWallFace(next.kind)) {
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
        const depthMm = wallSnapKeepsCatalogSize(next.kind)
          ? next.depthMm
          : snap.depthMm;
        const center = wallFixtureFaceCenter({
          wallX: snap.x,
          wallY: snap.y,
          rotationDeg: snap.rotationDeg,
          wallThicknessMm: snap.depthMm,
          fixtureDepthMm: depthMm,
          facing: next.facing,
        });
        return {
          ...next,
          x: center.x,
          y: center.y,
          rotationDeg: snap.rotationDeg,
          depthMm,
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
      if (plan3dOpen) {
        if (key === "escape") {
          event.preventDefault();
          setPlan3dOpen(false);
        }
        return;
      }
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
      if (key === "o") {
        event.preventDefault();
        setPlaceKind(null);
        setActiveTool("room");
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
    plan3dOpen,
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

  function replaceSelectedRoom(next: PlanRoom) {
    setDrawingsByFloor((drawings) => {
      const current = ensureDrawingForFloor(floorId, drawings[floorId]);
      return {
        ...drawings,
        [floorId]: {
          ...current,
          rooms: (current.rooms ?? []).map((room) =>
            room.id === next.id ? next : room,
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
    <>
      <div className="flex flex-col gap-6 md:p-2">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Plans</h1>
            {plansLoadState === "loading" ? (
              <p className="text-sm text-muted-foreground">
                Loading saved layouts…
              </p>
            ) : plansLoadState === "error" ? (
              <p className="text-sm text-muted-foreground">
                Floor plans in millimetres.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {HOUSE.floors.length} floor
                {HOUSE.floors.length === 1 ? "" : "s"} · saved layout per floor.
              </p>
            )}
            {plansLoadError !== null ? (
              <p className="text-sm text-destructive">{plansLoadError}</p>
            ) : null}
            {saveMessage !== null ? (
              <p className="text-sm text-muted-foreground">{saveMessage}</p>
            ) : null}
            {saveError !== null ? (
              <p className="text-sm text-destructive">{saveError}</p>
            ) : null}
          </div>
          <Button
            type="button"
            disabled={plansLoadState !== "ready" || savePending || !isDirty}
            onClick={() => void handleSavePlan()}
          >
            {savePending ? "Saving…" : "Save"}
          </Button>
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
                onOpen3d={() => setPlan3dOpen(true)}
              />
              {selectedRoom === null ? (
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
              ) : null}
              <PlanRoomFields
                selectedRoom={selectedRoom}
                rooms={drawing.rooms ?? []}
                coverings={coverings}
                showRoomList={activeTool === "room"}
                onReplaceRoom={replaceSelectedRoom}
                onSelectRoom={(roomId) => setSelectedForFloor([roomId])}
                onCoveringsChange={setCoverings}
              />
            </CardHeader>
            <CardContent className="pt-4">
              {plansLoadState === "loading" ? (
                <p className="text-sm text-muted-foreground">
                  Loading saved plan…
                </p>
              ) : null}
              {plansLoadState === "error" ? (
                <div className="flex flex-col gap-3">
                  <p className="text-sm text-muted-foreground">
                    Saved plans could not be loaded. Retry or fix the connection
                    and refresh.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void loadPlans()}
                  >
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
                  coverings={coverings}
                  onObjectPlaced={onObjectPlaced}
                />
              ) : null}
            </CardContent>
          </Card>
        </TooltipProvider>
      </div>
      {plan3dOpen ? (
        <Plan3dOverlay
          drawing={drawing}
          coverings={coverings}
          onClose={() => setPlan3dOpen(false)}
        />
      ) : null}
    </>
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
            <span className="text-xs text-muted-foreground">
              mm above floor
            </span>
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

const COVERING_NONE = "none";
const MIN_TILE_MM = 10;
const MAX_TILE_MM = 10_000;

function PlanRoomFields({
  selectedRoom,
  rooms,
  coverings,
  showRoomList,
  onReplaceRoom,
  onSelectRoom,
  onCoveringsChange,
}: {
  selectedRoom: PlanRoom | null;
  rooms: readonly PlanRoom[];
  coverings: readonly FloorCovering[];
  showRoomList: boolean;
  onReplaceRoom: (room: PlanRoom) => void;
  onSelectRoom: (roomId: string) => void;
  onCoveringsChange: (coverings: FloorCovering[]) => void;
}) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [nameDraft, setNameDraft] = React.useState("");
  const [tileWidthDraft, setTileWidthDraft] = React.useState("");
  const [tileHeightDraft, setTileHeightDraft] = React.useState("");
  const [uploadPending, setUploadPending] = React.useState(false);
  const [coveringError, setCoveringError] = React.useState<string | null>(null);

  const assignedCovering =
    selectedRoom !== null && selectedRoom.coveringId !== null
      ? (coverings.find((covering) => covering.id === selectedRoom.coveringId) ??
        null)
      : null;

  const coveringSelectItems = React.useMemo(() => {
    const items: Record<string, string> = { [COVERING_NONE]: "None" };
    for (const covering of coverings) {
      items[String(covering.id)] = covering.name;
    }
    return items;
  }, [coverings]);

  React.useEffect(() => {
    if (selectedRoom !== null) {
      setNameDraft(selectedRoom.name);
    }
  }, [selectedRoom]);

  React.useEffect(() => {
    if (assignedCovering !== null) {
      setTileWidthDraft(String(assignedCovering.tileWidthMm));
      setTileHeightDraft(String(assignedCovering.tileHeightMm));
    }
    // Only resync when the covering identity changes. A PATCH of one tile
    // dimension must not reset the other field's in-progress draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- assignedCovering?.id
  }, [assignedCovering?.id]);

  if (selectedRoom === null && !showRoomList) {
    return null;
  }

  function commitName() {
    if (selectedRoom === null) {
      return;
    }
    const name = nameDraft.trim();
    if (name === "") {
      setNameDraft(selectedRoom.name);
      return;
    }
    if (name !== selectedRoom.name) {
      onReplaceRoom({ ...selectedRoom, name });
    }
  }

  async function commitTileDimension(
    field: "width" | "height",
    raw: string,
  ) {
    if (assignedCovering === null) {
      return;
    }
    const value = Number(raw);
    const currentMm =
      field === "width"
        ? assignedCovering.tileWidthMm
        : assignedCovering.tileHeightMm;
    const restore = () => {
      if (field === "width") {
        setTileWidthDraft(String(assignedCovering.tileWidthMm));
      } else {
        setTileHeightDraft(String(assignedCovering.tileHeightMm));
      }
    };
    if (
      !Number.isFinite(value) ||
      value < MIN_TILE_MM ||
      value > MAX_TILE_MM
    ) {
      restore();
      return;
    }
    const rounded = Math.round(value);
    if (rounded === currentMm) {
      if (field === "width") {
        setTileWidthDraft(String(currentMm));
      } else {
        setTileHeightDraft(String(currentMm));
      }
      return;
    }
    setCoveringError(null);
    try {
      const updated = await patchFloorCovering(
        assignedCovering.id,
        field === "width"
          ? { tile_width_mm: rounded }
          : { tile_height_mm: rounded },
      );
      onCoveringsChange(
        coverings.map((covering) =>
          covering.id === updated.id ? updated : covering,
        ),
      );
      if (field === "width") {
        setTileWidthDraft(String(updated.tileWidthMm));
      } else {
        setTileHeightDraft(String(updated.tileHeightMm));
      }
    } catch (error) {
      setCoveringError(
        error instanceof ApiError ? error.message : "Could not update tile size",
      );
      restore();
    }
  }

  async function handleUpload(file: File) {
    if (selectedRoom === null) {
      return;
    }
    setUploadPending(true);
    setCoveringError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const created = await uploadFloorCovering(formData);
      onCoveringsChange([created, ...coverings]);
      onReplaceRoom({ ...selectedRoom, coveringId: created.id });
    } catch (error) {
      setCoveringError(
        error instanceof ApiError ? error.message : "Upload failed",
      );
    } finally {
      setUploadPending(false);
      if (fileInputRef.current !== null) {
        fileInputRef.current.value = "";
      }
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {selectedRoom !== null ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Name</span>
          <Input
            aria-label="Room name"
            className="h-7 w-36"
            value={nameDraft}
            onChange={(event) => setNameDraft(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              }
            }}
          />
          <span className="text-xs text-muted-foreground">Covering</span>
          <Select
            value={
              selectedRoom.coveringId === null
                ? COVERING_NONE
                : String(selectedRoom.coveringId)
            }
            items={coveringSelectItems}
            onValueChange={(value) => {
              if (value === null) {
                return;
              }
              if (value === COVERING_NONE) {
                onReplaceRoom({ ...selectedRoom, coveringId: null });
                return;
              }
              const coveringId = Number(value);
              if (Number.isFinite(coveringId)) {
                onReplaceRoom({ ...selectedRoom, coveringId });
              }
            }}
          >
            <SelectTrigger
              size="sm"
              className="h-7 min-w-36"
              aria-label="Floor covering"
            >
              <SelectValue placeholder="None" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={COVERING_NONE}>None</SelectItem>
              {coverings.map((covering) => (
                <SelectItem key={covering.id} value={String(covering.id)}>
                  {covering.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {assignedCovering !== null ? (
            <>
              <span className="text-xs text-muted-foreground">Tile</span>
              <Input
                type="number"
                min={MIN_TILE_MM}
                max={MAX_TILE_MM}
                aria-label="Tile width in millimetres"
                className="h-7 w-20"
                value={tileWidthDraft}
                onChange={(event) => setTileWidthDraft(event.target.value)}
                onBlur={() => {
                  void commitTileDimension("width", tileWidthDraft);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
              />
              <span className="text-xs text-muted-foreground">×</span>
              <Input
                type="number"
                min={MIN_TILE_MM}
                max={MAX_TILE_MM}
                aria-label="Tile height in millimetres"
                className="h-7 w-20"
                value={tileHeightDraft}
                onChange={(event) => setTileHeightDraft(event.target.value)}
                onBlur={() => {
                  void commitTileDimension("height", tileHeightDraft);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
              />
              <span className="text-xs text-muted-foreground">mm</span>
            </>
          ) : null}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file !== undefined) {
                void handleUpload(file);
              }
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={uploadPending}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploadPending ? "Uploading…" : "Upload image"}
          </Button>
          {selectedRoom.coveringId !== null ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                onReplaceRoom({ ...selectedRoom, coveringId: null })
              }
            >
              Clear covering
            </Button>
          ) : null}
        </div>
      ) : null}
      {coveringError !== null ? (
        <p className="text-xs text-destructive">{coveringError}</p>
      ) : null}
      {showRoomList ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Rooms</span>
          {rooms.length === 0 ? (
            <span className="text-xs text-muted-foreground">
              None on this floor
            </span>
          ) : (
            rooms.map((room) => (
              <Button
                key={room.id}
                type="button"
                size="sm"
                variant={
                  selectedRoom?.id === room.id ? "default" : "outline"
                }
                className="h-7"
                onClick={() => onSelectRoom(room.id)}
              >
                {room.name}
              </Button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
