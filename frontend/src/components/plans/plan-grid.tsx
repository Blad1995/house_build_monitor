"use client";

import * as React from "react";

import {
  DEFAULT_GRID_MM,
  GRID_MAJOR_EVERY,
  visibleWorldBounds,
  type PlanViewState,
} from "@/lib/plan-drawing";

type PlanGridProps = {
  width: number;
  height: number;
  view: PlanViewState;
  gridMm?: number;
};

export function PlanGrid({
  width,
  height,
  view,
  gridMm = DEFAULT_GRID_MM,
}: PlanGridProps) {
  const lines = React.useMemo(() => {
    if (width <= 0 || height <= 0) {
      return null;
    }
    const bounds = visibleWorldBounds(width, height, view);
    const vertical: React.ReactNode[] = [];
    const horizontal: React.ReactNode[] = [];

    const isMajor = (coord: number) => {
      const cells = Math.round(coord / gridMm);
      return (
        ((cells % GRID_MAJOR_EVERY) + GRID_MAJOR_EVERY) % GRID_MAJOR_EVERY === 0
      );
    };

    const startX = Math.floor(bounds.left / gridMm) * gridMm;
    const endX = Math.ceil(bounds.right / gridMm) * gridMm;
    for (let x = startX; x <= endX; x += gridMm) {
      const major = isMajor(x);
      vertical.push(
        <line
          key={`v-${x}`}
          x1={x}
          y1={bounds.top}
          x2={x}
          y2={bounds.bottom}
          className={major ? "stroke-border/80" : "stroke-border/35"}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />,
      );
    }

    const startY = Math.floor(bounds.top / gridMm) * gridMm;
    const endY = Math.ceil(bounds.bottom / gridMm) * gridMm;
    for (let y = startY; y <= endY; y += gridMm) {
      const major = isMajor(y);
      horizontal.push(
        <line
          key={`h-${y}`}
          x1={bounds.left}
          y1={y}
          x2={bounds.right}
          y2={y}
          className={major ? "stroke-border/80" : "stroke-border/35"}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />,
      );
    }

    return (
      <>
        {vertical}
        {horizontal}
      </>
    );
  }, [width, height, view, gridMm]);

  return <g aria-hidden="true">{lines}</g>;
}
