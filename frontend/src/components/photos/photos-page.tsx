"use client";

import * as React from "react";
import { CameraIcon, PlusIcon } from "lucide-react";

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
import { apiGet, ApiError } from "@/lib/api";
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

  React.useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setFetchError(null);
      setDataError(null);

      try {
        const [photoData, scheduleData] = await Promise.all([
          listPhotos(),
          apiGet<unknown>("/schedule"),
        ]);
        if (cancelled) {
          return;
        }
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
        if (cancelled) {
          return;
        }
        if (error instanceof ApiError) {
          setFetchError(error.message);
        } else {
          setFetchError("Request failed.");
        }
        setPhotos([]);
        setPhases([]);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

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

  const handlePhotoDeleted = React.useCallback(
    (photoId: number) => {
      setDeleteError(null);
      const nextPhotos = photos.filter((item) => item.id !== photoId);
      const nextVisible = filterPhotos(nextPhotos, filters);
      setPhotos(nextPhotos);
      if (!lightboxOpen) {
        return;
      }
      if (nextVisible.length === 0) {
        setLightboxOpen(false);
        return;
      }
      setLightboxIndex((current) => Math.min(current, nextVisible.length - 1));
    },
    [filters, lightboxOpen, photos],
  );

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Photos</h1>
          <p className="text-sm text-muted-foreground">
            Construction site photos filed by phase, trade, and place.
            {showCatalog ? (
              <>
                {" "}
                Showing {visiblePhotos.length} of {photos.length} photo
                {photos.length === 1 ? "" : "s"}.
              </>
            ) : null}
          </p>
        </div>
        {showCatalog ? (
          <Button type="button" className="shrink-0" onClick={openAddPhotos}>
            <PlusIcon />
            Add photos
          </Button>
        ) : null}
      </div>

      {showCatalog ? (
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
          <AlertDescription>{fetchError}</AlertDescription>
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
          <PhotoGrid photos={visiblePhotos} onPhotoActivate={openLightboxAt} />
        )
      ) : null}

      <PhotoLightbox
        photos={visiblePhotos}
        open={lightboxOpen}
        index={lightboxIndex}
        onClose={() => setLightboxOpen(false)}
        onEdit={openEditPhoto}
        onDeleted={handlePhotoDeleted}
        onDeleteError={setDeleteError}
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
