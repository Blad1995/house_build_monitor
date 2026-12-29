"use client";

import { XIcon } from "lucide-react";
import dynamic from "next/dynamic";
import * as React from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { PlanDrawingDocument } from "@/lib/plan-drawing";

const Plan3dViewport = dynamic(
  () =>
    import("@/components/plans/plan-3d-viewport").then(
      (mod) => mod.Plan3dViewport,
    ),
  {
    ssr: false,
    loading: () => (
      <p className="p-6 text-sm text-muted-foreground">Loading 3D view…</p>
    ),
  },
);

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

type Plan3dOverlayProps = {
  drawing: PlanDrawingDocument;
  onClose: () => void;
};

export function Plan3dOverlay({ drawing, onClose }: Plan3dOverlayProps) {
  const [webglError, setWebglError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!detectWebGL()) {
      setWebglError(
        "WebGL is not available in this browser. The 3D view cannot start.",
      );
    }
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="3D floor view"
      className="fixed inset-0 z-50 flex flex-col bg-background"
    >
      <div className="flex items-center justify-between border-b px-4 py-2">
        <p className="text-sm font-medium">3D view</p>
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
        {webglError !== null ? (
          <div className="flex h-full items-center justify-center p-6">
            <Alert variant="destructive" className="max-w-md">
              <AlertTitle>3D view unavailable</AlertTitle>
              <AlertDescription>{webglError}</AlertDescription>
            </Alert>
          </div>
        ) : (
          <Plan3dViewport drawing={drawing} onWebGLError={setWebglError} />
        )}
      </div>
    </div>
  );
}
