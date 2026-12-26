"use client";

import * as React from "react";
import { CameraIcon, PlusIcon } from "lucide-react";

import {
  emptyBulkFileDraft,
  PhotoBulkFileBar,
  type BulkFileDraft,
} from "@/components/photos/photo-bulk-file-bar";
import { PhotoFilterBar } from "@/components/photos/photo-filter-bar";
import { PhotoFormSheet } from "@/components/photos/photo-form-sheet";
import { PhotoGrid } from "@/components/photos/photo-grid";
import { PhotoLightbox } from "@/components/photos/photo-lightbox";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  apiDelete,
  apiGet,
  apiSend,
  ApiError,
  formatApiError,
} from "@/lib/api";
import { NAME_FILTER_DEBOUNCE_MS } from "@/lib/invoice-filters";
import {
  distinctPlaces,
  EMPTY_PHOTO_FILTERS,
  filterPhotos,
  hasActivePhotoFilter,
  type PhotoFilters,
} from "@/lib/photo-view";
import { isPhotoList, listPhotos, type Photo } from "@/lib/photos";
import type { SchedulePhase } from "@/lib/schedule";

const INVALID_PHOTOS_MESSAGE =
  "Photos list response was not a list of photo rows.";
const INVALID_SCHEDULE_MESSAGE =
  "Schedule response did not include a phases list.";
const PENDING_DELETE_MS = 5000;

type PendingDelete = {
  photo: Photo;
  listIndex: number;
  timerId: number;
  deleteCommitted: boolean;
};

function bulkPatchBody(photo: Photo, draft: BulkFileDraft) {
  const trimmedPlace = draft.place.trim();
  return {
    name: photo.name,
    description: photo.description,
    place: trimmedPlace === "" ? null : trimmedPlace,
    phase_id: draft.phaseId,
    trade_id: draft.phaseId === null ? null : draft.tradeId,
  };
}

function insertPhotoAtIndex(
  photos: Photo[],
  photo: Photo,
  index: number,
): Photo[] {
  const next = [...photos];
  const safeIndex = Math.min(Math.max(index, 0), next.length);
  next.splice(safeIndex, 0, photo);
  return next;
}

function PhotosPageSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64" />
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="aspect-[4/3] w-full rounded-lg" />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function isSchedulePhases(data: unknown): data is { phases: SchedulePhase[] } {
  if (typeof data !== "object" || data === null) {
    return false;
  }
  const record = data as Record<string, unknown>;
  return Array.isArray(record.phases);
}

export function PhotosPage() {
  const [photos, setPhotos] = React.useState<Photo[]>([]);
  const [phases, setPhases] = React.useState<SchedulePhase[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const [dataError, setDataError] = React.useState<string | null>(null);

  const [filters, setFilters] =
    React.useState<PhotoFilters>(EMPTY_PHOTO_FILTERS);
  const [textDraft, setTextDraft] = React.useState("");
  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const [lightboxIndex, setLightboxIndex] = React.useState(0);
  const [addSheetOpen, setAddSheetOpen] = React.useState(false);
  const [editingPhoto, setEditingPhoto] = React.useState<Photo | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [selectedIds, setSelectedIds] = React.useState<Set<number>>(
    () => new Set(),
  );
  const [bulkDraft, setBulkDraft] =
    React.useState<BulkFileDraft>(emptyBulkFileDraft);
  const [bulkApplying, setBulkApplying] = React.useState(false);
  const [pendingDeletes, setPendingDeletes] = React.useState<PendingDelete[]>(
    [],
  );
  const pendingDeletesRef = React.useRef(pendingDeletes);
  pendingDeletesRef.current = pendingDeletes;

  React.useEffect(() => {
    const handle = window.setTimeout(() => {
      setFilters((prev) =>
        prev.text === textDraft ? prev : { ...prev, text: textDraft },
      );
    }, NAME_FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [textDraft]);

  const filterActive = hasActivePhotoFilter(filters, textDraft);

  const resetFilters = React.useCallback(() => {
    setTextDraft("");
    setFilters(EMPTY_PHOTO_FILTERS);
  }, []);

  const reloadPhotos = React.useCallback(async () => {
    const photoData = await listPhotos();
    if (!isPhotoList(photoData)) {
      setDataError(INVALID_PHOTOS_MESSAGE);
      setPhotos([]);
      return;
    }
    setDataError(null);
    setPhotos(photoData);
  }, []);

  const loadPage = React.useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    setDataError(null);

    try {
      const [photoData, scheduleData] = await Promise.all([
        listPhotos(),
        apiGet<unknown>("/schedule"),
      ]);
      if (!isPhotoList(photoData)) {
        setDataError(INVALID_PHOTOS_MESSAGE);
        setPhotos([]);
        setPhases([]);
        return;
      }
      if (!isSchedulePhases(scheduleData)) {
        setDataError(INVALID_SCHEDULE_MESSAGE);
        setPhotos([]);
        setPhases([]);
        return;
      }
      setPhotos(photoData);
      setPhases(scheduleData.phases);
    } catch (error) {
      setFetchError(formatApiError(error));
      setPhotos([]);
      setPhases([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const visiblePhotos = React.useMemo(
    () => filterPhotos(photos, filters),
    [photos, filters],
  );

  React.useEffect(() => {
    if (lightboxOpen && visiblePhotos.length === 0) {
      setLightboxOpen(false);
    }
  }, [lightboxOpen, visiblePhotos.length]);

  const openLightboxAt = React.useCallback((index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  }, []);

  const showCatalog = !loading && !fetchError && !dataError;

  const placeSuggestions = React.useMemo(
    () => distinctPlaces(photos),
    [photos],
  );

  function openAddPhotos() {
    setSaveError(null);
    setAddSheetOpen(true);
  }

  function openEditPhoto(photo: Photo) {
    setSaveError(null);
    setEditingPhoto(photo);
  }

  function handleEditSuccess(saved: Photo) {
    setPhotos((current) =>
      current.map((item) => (item.id === saved.id ? saved : item)),
    );
    setSaveError(null);
  }

  const adjustLightboxAfterPhotoRemoval = React.useCallback(
    (nextPhotos: Photo[]) => {
      if (!lightboxOpen) {
        return;
      }
      const nextVisible = filterPhotos(nextPhotos, filters);
      if (nextVisible.length === 0) {
        setLightboxOpen(false);
        return;
      }
      setLightboxIndex((current) => Math.min(current, nextVisible.length - 1));
    },
    [filters, lightboxOpen],
  );

  const finalizePendingDelete = React.useCallback(async (photoId: number) => {
    const entry = pendingDeletesRef.current.find(
      (item) => item.photo.id === photoId,
    );
    if (entry === undefined || entry.deleteCommitted) {
      return;
    }
    entry.deleteCommitted = true;

    try {
      await apiDelete(`/photos/${photoId}`);
      setPendingDeletes((current) =>
        current.filter((item) => item.photo.id !== photoId),
      );
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : "Request failed.";
      setPhotos((current) =>
        insertPhotoAtIndex(current, entry.photo, entry.listIndex),
      );
      setPendingDeletes((current) =>
        current.filter((item) => item.photo.id !== photoId),
      );
      setDeleteError(message);
    }
  }, []);

  const flushPendingDeletesWithKeepalive = React.useCallback(() => {
    const pending = pendingDeletesRef.current;
    if (pending.length === 0) {
      return;
    }
    for (const entry of pending) {
      if (entry.deleteCommitted) {
        continue;
      }
      entry.deleteCommitted = true;
      window.clearTimeout(entry.timerId);
      void fetch(`/api/photos/${entry.photo.id}`, {
        method: "DELETE",
        keepalive: true,
      });
    }
    setPendingDeletes([]);
  }, []);

  React.useEffect(() => {
    window.addEventListener("pagehide", flushPendingDeletesWithKeepalive);
    return () => {
      window.removeEventListener("pagehide", flushPendingDeletesWithKeepalive);
      flushPendingDeletesWithKeepalive();
    };
  }, [flushPendingDeletesWithKeepalive]);

  const handleDeleteConfirmed = React.useCallback(
    (photo: Photo) => {
      setDeleteError(null);
      const listIndex = photos.findIndex((item) => item.id === photo.id);
      if (listIndex === -1) {
        return;
      }
      const nextPhotos = photos.filter((item) => item.id !== photo.id);
      setPhotos(nextPhotos);
      setLightboxOpen(false);
      adjustLightboxAfterPhotoRemoval(nextPhotos);
      const photoId = photo.id;
      const timerId = window.setTimeout(() => {
        void finalizePendingDelete(photoId);
      }, PENDING_DELETE_MS);
      setPendingDeletes((current) => [
        ...current,
        { photo, listIndex, timerId, deleteCommitted: false },
      ]);
      setSelectedIds((current) => {
        if (!current.has(photoId)) {
          return current;
        }
        const next = new Set(current);
        next.delete(photoId);
        return next;
      });
    },
    [adjustLightboxAfterPhotoRemoval, finalizePendingDelete, photos],
  );

  function undoLatestPendingDelete() {
    const current = pendingDeletesRef.current;
    if (current.length === 0) {
      return;
    }
    const entry = current[current.length - 1];
    if (entry === undefined || entry.deleteCommitted) {
      return;
    }
    entry.deleteCommitted = true;
    window.clearTimeout(entry.timerId);
    setPendingDeletes(current.slice(0, -1));
    setPhotos((items) =>
      insertPhotoAtIndex(items, entry.photo, entry.listIndex),
    );
  }

  function togglePhotoSelected(photoId: number, selected: boolean) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (selected) {
        next.add(photoId);
      } else {
        next.delete(photoId);
      }
      return next;
    });
  }

  function clearPhotoSelection() {
    setSelectedIds(new Set());
    setBulkDraft(emptyBulkFileDraft());
  }

  async function applyBulkFile() {
    if (selectedIds.size === 0 || bulkApplying) {
      return;
    }
    setSaveError(null);
    setBulkApplying(true);
    try {
      const selectedPhotos = photos.filter((photo) =>
        selectedIds.has(photo.id),
      );
      for (const photo of selectedPhotos) {
        try {
          const saved = await apiSend<Photo>(
            "PATCH",
            `/photos/${photo.id}`,
            bulkPatchBody(photo, bulkDraft),
          );
          setPhotos((current) =>
            current.map((item) => (item.id === saved.id ? saved : item)),
          );
        } catch (error) {
          const message =
            error instanceof ApiError ? error.message : "Request failed.";
          setSaveError(`${photo.name}: ${message}`);
          return;
        }
      }
      clearPhotoSelection();
    } finally {
      setBulkApplying(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Photos</h1>
          {loading ? (
            <Skeleton className="h-4 w-48 max-w-full" />
          ) : fetchError !== null || dataError !== null ? (
            <p className="text-sm text-muted-foreground">Site photos.</p>
          ) : !showCatalog ? (
            <p className="text-sm text-muted-foreground">Site photos.</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Showing {visiblePhotos.length} of {photos.length} photo
              {photos.length === 1 ? "" : "s"}
              {photos.length > 0 ? ", newest filed first." : "."}
            </p>
          )}
        </div>
        {showCatalog ? (
          <Button type="button" className="shrink-0" onClick={openAddPhotos}>
            <PlusIcon />
            Add photos
          </Button>
        ) : null}
      </div>

      {showCatalog && photos.length > 0 ? (
        <PhotoFilterBar
          photos={photos}
          phases={phases}
          filters={filters}
          textDraft={textDraft}
          filterActive={filterActive}
          onTextDraftChange={setTextDraft}
          onFiltersChange={setFilters}
          onReset={resetFilters}
        />
      ) : null}

      {fetchError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load photos</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>{fetchError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loadPage();
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {dataError ? (
        <Alert variant="destructive">
          <AlertTitle>Invalid photo data</AlertTitle>
          <AlertDescription>{dataError}</AlertDescription>
        </Alert>
      ) : null}

      {saveError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not save photos</AlertTitle>
          <AlertDescription>{saveError}</AlertDescription>
        </Alert>
      ) : null}

      {pendingDeletes.length > 0 ? (
        <div
          className="fixed bottom-6 left-1/2 flex -translate-x-1/2 flex-wrap items-center gap-3 rounded-lg border bg-background px-4 py-3 text-sm text-foreground shadow-lg"
          style={{ zIndex: 10000 }}
          role="status"
        >
          <span>Deleted</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={undoLatestPendingDelete}
          >
            Undo
          </Button>
        </div>
      ) : null}

      {deleteError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not delete photo</AlertTitle>
          <AlertDescription>{deleteError}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <PhotosPageSkeleton />
      ) : showCatalog ? (
        photos.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CameraIcon />
              </EmptyMedia>
              <EmptyTitle>No photos yet</EmptyTitle>
              <EmptyDescription>
                Upload construction photos to file them by phase, trade, and
                place.
              </EmptyDescription>
            </EmptyHeader>
            <Button type="button" onClick={openAddPhotos}>
              <PlusIcon />
              Add photos
            </Button>
          </Empty>
        ) : visiblePhotos.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CameraIcon />
              </EmptyMedia>
              <EmptyTitle>No photos match these filters</EmptyTitle>
              <EmptyDescription>
                Try clearing or changing the filters above.
              </EmptyDescription>
            </EmptyHeader>
            <Button type="button" variant="outline" onClick={resetFilters}>
              Clear filters
            </Button>
          </Empty>
        ) : (
          <>
            {selectedIds.size > 0 ? (
              <PhotoBulkFileBar
                selectedCount={selectedIds.size}
                phases={phases}
                placeSuggestions={placeSuggestions}
                draft={bulkDraft}
                applying={bulkApplying}
                onDraftChange={setBulkDraft}
                onApply={() => void applyBulkFile()}
                onClearSelection={clearPhotoSelection}
              />
            ) : null}
            <PhotoGrid
              photos={visiblePhotos}
              selectedIds={selectedIds}
              onPhotoActivate={openLightboxAt}
              onPhotoSelectedChange={togglePhotoSelected}
            />
          </>
        )
      ) : null}

      <PhotoLightbox
        photos={visiblePhotos}
        open={lightboxOpen}
        index={lightboxIndex}
        onClose={() => setLightboxOpen(false)}
        onEdit={openEditPhoto}
        onDeleteConfirmed={handleDeleteConfirmed}
      />

      <PhotoFormSheet
        photo={null}
        open={addSheetOpen}
        onOpenChange={setAddSheetOpen}
        phases={phases}
        placeSuggestions={placeSuggestions}
        onEditSuccess={handleEditSuccess}
        onReloadPhotos={reloadPhotos}
        onSaveError={setSaveError}
      />

      <PhotoFormSheet
        photo={editingPhoto}
        open={editingPhoto !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditingPhoto(null);
          }
        }}
        phases={phases}
        placeSuggestions={placeSuggestions}
        onEditSuccess={handleEditSuccess}
        onReloadPhotos={reloadPhotos}
        onSaveError={setSaveError}
      />
    </div>
  );
}
