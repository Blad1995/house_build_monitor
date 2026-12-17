"use client";

import * as React from "react";
import { FileUpIcon, Loader2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  deleteStoredFloorPlan,
  localPlanPdfAvailable,
  readStoredFloorPlan,
  writeStoredFloorPlan,
  type StoredFloorPlan,
} from "@/lib/floor-plan-storage";

const LOCAL_PLAN_DIR = "frontend/public/house";

type FloorPlanSlotProps = {
  floorId: string;
  localSrc: string;
  alt: string;
  suggestedFile: string;
  title: string;
};

type PlanSource =
  | { kind: "browser"; objectUrl: string; filename: string }
  | { kind: "local"; url: string };

export function FloorPlanSlot({
  floorId,
  localSrc,
  alt,
  suggestedFile,
  title,
}: FloorPlanSlotProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [stored, setStored] = React.useState<StoredFloorPlan | null>(null);
  const [localAvailable, setLocalAvailable] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [uploading, setUploading] = React.useState(false);
  const [removing, setRemoving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [objectUrl, setObjectUrl] = React.useState<string | null>(null);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [record, localOk] = await Promise.all([
        readStoredFloorPlan(floorId),
        localPlanPdfAvailable(localSrc),
      ]);
      setStored(record);
      setLocalAvailable(localOk);
    } catch {
      setError("Could not read floor plans saved in this browser.");
      setStored(null);
      setLocalAvailable(await localPlanPdfAvailable(localSrc));
    } finally {
      setLoading(false);
    }
  }, [floorId, localSrc]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  React.useEffect(() => {
    if (stored === null) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(stored.blob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [stored]);

  const planSource: PlanSource | null = React.useMemo(() => {
    if (objectUrl !== null && stored !== null) {
      return {
        kind: "browser",
        objectUrl,
        filename: stored.filename,
      };
    }
    if (localAvailable) {
      return { kind: "local", url: localSrc };
    }
    return null;
  }, [objectUrl, stored, localAvailable, localSrc]);

  async function onFileChosen(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file === undefined) {
      return;
    }
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Choose a PDF file.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const saved = await writeStoredFloorPlan(floorId, file);
      setStored(saved);
      setLocalAvailable(false);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not save the PDF.";
      setError(message);
    } finally {
      setUploading(false);
    }
  }

  async function onRemovePdf() {
    setRemoving(true);
    setError(null);
    try {
      await deleteStoredFloorPlan(floorId);
      setStored(null);
      setLocalAvailable(await localPlanPdfAvailable(localSrc));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not remove the PDF.";
      setError(message);
    } finally {
      setRemoving(false);
    }
  }

  const actionsBusy = uploading || removing;

  if (loading) {
    return (
      <div className="flex min-h-48 items-center justify-center rounded-lg border bg-muted/20">
        <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {error !== null ? (
        <Alert variant="destructive">
          <AlertTitle>Floor plan</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {planSource !== null ? (
        <>
          <div className="h-[min(72vh,42rem)] w-full overflow-hidden rounded-lg border bg-muted/20">
            <object
              data={
                planSource.kind === "browser"
                  ? planSource.objectUrl
                  : planSource.url
              }
              type="application/pdf"
              aria-label={alt}
              className="block h-full w-full"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-muted-foreground">
              {planSource.kind === "browser" ? (
                <>
                  {planSource.filename} · saved in this browser (not on the
                  server)
                </>
              ) : (
                <>Dev copy in {LOCAL_PLAN_DIR}/ (gitignored)</>
              )}
            </p>
            {stored !== null ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={actionsBusy}
                onClick={() => inputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2Icon className="size-4 animate-spin" />
                ) : (
                  "Replace PDF"
                )}
              </Button>
            ) : null}
            {stored !== null ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={actionsBusy}
                onClick={() => void onRemovePdf()}
              >
                {removing ? (
                  <Loader2Icon className="size-4 animate-spin" />
                ) : (
                  "Remove PDF"
                )}
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <Empty className="min-h-48 border border-dashed bg-muted/30">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileUpIcon />
            </EmptyMedia>
            <EmptyTitle>Add floor plan PDF</EmptyTitle>
            <EmptyDescription>
              {title}: use Upload to keep the PDF in this browser (works on a
              deployed site too), or for local dev copy{" "}
              <span className="font-mono text-xs">{suggestedFile}</span> into{" "}
              <span className="font-mono text-xs">{LOCAL_PLAN_DIR}/</span>.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? (
                <>
                  <Loader2Icon className="size-4 animate-spin" />
                  Saving…
                </>
              ) : (
                "Upload PDF"
              )}
            </Button>
          </EmptyContent>
        </Empty>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(event) => void onFileChosen(event)}
      />
    </div>
  );
}
