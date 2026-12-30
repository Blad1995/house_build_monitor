"use client";

import { XIcon } from "lucide-react";
import * as React from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { FloorCovering } from "@/lib/floor-coverings";
import { PLAN_3D_COLORS, type Plan3dDisplayMode } from "@/lib/plan-3d-scene";
import type { PlanDrawingDocument } from "@/lib/plan-drawing";

function detectWebGL(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const context =
      canvas.getContext("webgl2") ??
      canvas.getContext("webgl") ??
      canvas.getContext("experimental-webgl");
    return context !== null;
  } catch {
    return false;
  }
}

type Plan3dViewportComponent = React.ComponentType<{
  drawing: PlanDrawingDocument;
  mode: Plan3dDisplayMode;
  groundColor: string;
  coverings?: readonly FloorCovering[];
  onWebGLError?: (message: string) => void;
}>;

const VIEWPORT_IMPORT_FAILED_MESSAGE =
  "Failed to load the 3D view. Try refreshing the page.";

type Plan3dOverlayProps = {
  drawing: PlanDrawingDocument;
  coverings?: readonly FloorCovering[];
  onClose: () => void;
};

export function Plan3dOverlay({
  drawing,
  coverings = [],
  onClose,
}: Plan3dOverlayProps) {
  const [mode, setMode] = React.useState<Plan3dDisplayMode>("filled");
  const [groundColor, setGroundColor] = React.useState<string>(
    PLAN_3D_COLORS.groundFill,
  );
  const [overlayError, setOverlayError] = React.useState<string | null>(null);
  const [viewportLoading, setViewportLoading] = React.useState(true);
  const [Plan3dViewport, setPlan3dViewport] =
    React.useState<Plan3dViewportComponent | null>(null);

  const reportOverlayError = React.useCallback((message: string) => {
    console.error("plan3d:", message);
    setOverlayError(message);
  }, []);

  React.useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  React.useEffect(() => {
    if (!detectWebGL()) {
      reportOverlayError(
        "WebGL is not available in this browser. The 3D view cannot start.",
      );
      setViewportLoading(false);
      return;
    }

    let cancelled = false;
    setViewportLoading(true);

    void import("@/components/plans/plan-3d-viewport")
      .then((mod) => {
        if (cancelled) {
          return;
        }
        setPlan3dViewport(() => mod.Plan3dViewport);
        setViewportLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }
        console.error("plan3d:", error);
        reportOverlayError(VIEWPORT_IMPORT_FAILED_MESSAGE);
        setViewportLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reportOverlayError]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="3D floor view"
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-background"
    >
      <div className="flex items-center justify-between border-b px-4 py-2">
        <div className="flex items-center gap-3">
          <p className="text-sm font-medium">3D view</p>
          <ToggleGroup
            variant="outline"
            size="sm"
            value={[mode]}
            onValueChange={(values) => {
              const next = values.at(-1);
              if (next === "wireframe" || next === "filled") setMode(next);
            }}
            aria-label="3D display mode"
          >
            <ToggleGroupItem value="wireframe">Wireframe</ToggleGroupItem>
            <ToggleGroupItem value="filled">Filled</ToggleGroupItem>
          </ToggleGroup>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <span className="text-muted-foreground">Floor</span>
            <input
              type="color"
              value={groundColor}
              onChange={(event) => setGroundColor(event.target.value)}
              className="size-8 cursor-pointer rounded border border-input bg-background p-0.5"
              aria-label="Floor color"
            />
          </label>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          aria-label="Close 3D view"
        >
          <XIcon />
          Close
        </Button>
      </div>
      <div className="relative min-h-0 flex-1">
        {overlayError !== null ? (
          <div className="flex h-full items-center justify-center p-6">
            <Alert variant="destructive" className="max-w-md">
              <AlertTitle>3D view unavailable</AlertTitle>
              <AlertDescription>{overlayError}</AlertDescription>
            </Alert>
          </div>
        ) : viewportLoading || Plan3dViewport === null ? (
          <p className="p-6 text-sm text-muted-foreground">Loading 3D view…</p>
        ) : (
          <Plan3dViewport
            drawing={drawing}
            mode={mode}
            groundColor={groundColor}
            coverings={coverings}
            onWebGLError={reportOverlayError}
          />
        )}
      </div>
    </div>
  );
}
