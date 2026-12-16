"use client";

import * as React from "react";

import {
  PhotoPhaseTradeCaption,
  PhotoPlaceCaption,
} from "@/components/photos/photo-caption-labels";
import { Checkbox } from "@/components/ui/checkbox";
import { photoFiledLabel } from "@/lib/photo-view";
import type { Photo } from "@/lib/photos";

type PhotoCardProps = {
  photo: Photo;
  selected: boolean;
  onActivate: () => void;
  onSelectedChange: (selected: boolean) => void;
};

function PhotoCard({
  photo,
  selected,
  onActivate,
  onSelectedChange,
}: PhotoCardProps) {
  const [imageBroken, setImageBroken] = React.useState(false);
  const selectLabel = `Select ${photo.name}`;

  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-lg border bg-card text-left ring-offset-background transition-colors hover:bg-muted/40 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
      <div
        className="absolute top-1 left-1 z-10 flex size-11 items-center justify-center"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <Checkbox
          checked={selected}
          aria-label={selectLabel}
          onCheckedChange={(checked) => onSelectedChange(checked === true)}
          className="size-5 border-background bg-background/90 shadow-sm"
        />
      </div>
      <button
        type="button"
        onClick={onActivate}
        className="flex h-full flex-col text-left focus-visible:outline-none"
      >
        <div className="flex aspect-[4/3] w-full items-center justify-center bg-muted">
          {!imageBroken ? (
            <img
              src={`/api/photos/${photo.id}/display`}
              alt={photo.name}
              loading="lazy"
              className="h-full w-full object-cover"
              onError={() => setImageBroken(true)}
            />
          ) : null}
        </div>
        <div className="flex flex-col gap-1 p-3">
          <span className="line-clamp-2 text-sm font-medium leading-snug">
            {photo.name}
          </span>
          <span className="text-xs tabular-nums text-muted-foreground">
            {photoFiledLabel(photo.created_at)}
          </span>
          <PhotoPlaceCaption place={photo.place} />
          <PhotoPhaseTradeCaption photo={photo} />
        </div>
      </button>
    </div>
  );
}

type PhotoGridProps = {
  photos: Photo[];
  selectedIds: ReadonlySet<number>;
  onPhotoActivate: (index: number) => void;
  onPhotoSelectedChange: (photoId: number, selected: boolean) => void;
};

export function PhotoGrid({
  photos,
  selectedIds,
  onPhotoActivate,
  onPhotoSelectedChange,
}: PhotoGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
      {photos.map((photo, index) => (
        <PhotoCard
          key={photo.id}
          photo={photo}
          selected={selectedIds.has(photo.id)}
          onActivate={() => onPhotoActivate(index)}
          onSelectedChange={(nextSelected) =>
            onPhotoSelectedChange(photo.id, nextSelected)
          }
        />
      ))}
    </div>
  );
}
