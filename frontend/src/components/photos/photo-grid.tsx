"use client";

import * as React from "react";

import type { Photo } from "@/lib/photos";

function photoPlaceLabel(place: string | null): string {
  return place ?? "No place";
}

function photoPhaseLabel(photo: Photo): string {
  return photo.phase_name ?? "No phase";
}

function photoTradeLabel(photo: Photo): string {
  return photo.trade_name ?? "No trade";
}

type PhotoCardProps = {
  photo: Photo;
  onActivate: () => void;
};

function PhotoCard({ photo, onActivate }: PhotoCardProps) {
  const [imageBroken, setImageBroken] = React.useState(false);

  return (
    <button
      type="button"
      onClick={onActivate}
      className="group flex h-full flex-col overflow-hidden rounded-lg border bg-card text-left ring-offset-background transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <div className="flex aspect-[4/3] w-full items-center justify-center bg-muted">
        {!imageBroken ? (
          <img
            src={`/api/photos/${photo.id}/display`}
            alt={photo.name}
            loading="lazy"
            className="h-full w-full object-contain"
            onError={() => setImageBroken(true)}
          />
        ) : null}
      </div>
      <div className="flex flex-col gap-1 p-3">
        <span className="line-clamp-2 text-sm font-medium leading-snug">
          {photo.name}
        </span>
        <span className="text-xs text-muted-foreground">
          {photoPlaceLabel(photo.place)}
        </span>
        <span className="text-xs text-muted-foreground">
          {photoPhaseLabel(photo)}
          <span aria-hidden="true"> · </span>
          {photoTradeLabel(photo)}
        </span>
      </div>
    </button>
  );
}

type PhotoGridProps = {
  photos: Photo[];
  onPhotoActivate: (index: number) => void;
};

export function PhotoGrid({ photos, onPhotoActivate }: PhotoGridProps) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
      {photos.map((photo, index) => (
        <PhotoCard
          key={photo.id}
          photo={photo}
          onActivate={() => onPhotoActivate(index)}
        />
      ))}
    </div>
  );
}
