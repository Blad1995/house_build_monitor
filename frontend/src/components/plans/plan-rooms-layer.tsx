"use client";

import * as React from "react";

import {
  coveringImageUrl,
  type FloorCovering,
} from "@/lib/floor-coverings";
import type { ResolvedPlanRoom } from "@/lib/plan-rooms";

const SCREEN_STROKE_PX = 2;

type PlanRoomsLayerProps = {
  rooms: readonly ResolvedPlanRoom[];
  coverings: readonly FloorCovering[];
  selectedRoomIds: readonly string[];
};

function polygonPoints(polygon: readonly { x: number; y: number }[]): string {
  return polygon.map((point) => `${point.x},${point.y}`).join(" ");
}

export function PlanRoomsLayer({
  rooms,
  coverings,
  selectedRoomIds,
}: PlanRoomsLayerProps) {
  const coveringById = React.useMemo(() => {
    const map = new Map<number, FloorCovering>();
    for (const covering of coverings) {
      map.set(covering.id, covering);
    }
    return map;
  }, [coverings]);

  const usedCoveringIds = React.useMemo(() => {
    const ids = new Set<number>();
    for (const room of rooms) {
      if (room.coveringId !== null && coveringById.has(room.coveringId)) {
        ids.add(room.coveringId);
      }
    }
    return [...ids];
  }, [coveringById, rooms]);

  return (
    <g pointerEvents="none" aria-hidden="true">
      <defs>
        {usedCoveringIds.map((id) => {
          const covering = coveringById.get(id);
          if (covering === undefined) {
            return null;
          }
          return (
            <pattern
              key={id}
              id={`plan-floor-covering-${id}`}
              patternUnits="userSpaceOnUse"
              width={covering.tileWidthMm}
              height={covering.tileHeightMm}
            >
              <image
                href={coveringImageUrl(id)}
                width={covering.tileWidthMm}
                height={covering.tileHeightMm}
                preserveAspectRatio="none"
              />
            </pattern>
          );
        })}
      </defs>
      {rooms.map((room) => {
        if (room.polygon === null) {
          return null;
        }
        const selected = selectedRoomIds.includes(room.id);
        const covering =
          room.coveringId !== null
            ? coveringById.get(room.coveringId)
            : undefined;
        const fill =
          covering !== undefined
            ? `url(#plan-floor-covering-${covering.id})`
            : undefined;
        return (
          <polygon
            key={room.id}
            points={polygonPoints(room.polygon)}
            fill={fill}
            className={
              covering === undefined
                ? selected
                  ? "fill-muted-foreground/20 stroke-primary"
                  : "fill-muted-foreground/12 stroke-muted-foreground/30"
                : selected
                  ? "stroke-primary"
                  : "stroke-muted-foreground/25"
            }
            strokeWidth={SCREEN_STROKE_PX}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </g>
  );
}
