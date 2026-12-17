"use client";

import * as React from "react";

import {
  ellipseSizeMm,
  formatLengthMm,
  lineLengthMm,
  rectangleCorners,
  rectangleSizeMm,
  isLineLocked,
  shapeKind,
  wallPointsAttribute,
  type PlanLine,
} from "@/lib/plan-drawing";
import { cn } from "cn";

const SCREEN_STROKE_PX = 2;
const HANDLE_RADIUS_PX = 6;
const LABEL_FONT_PX = 11;
const LABEL_PAD_X = 6;
const LABEL_PAD_Y = 3;
const LABEL_OFFSET_PX = 12;

type PlanLinesLayerProps = {
  lines: readonly PlanLine[];
  selectedLineIds: readonly string[];
  previewLine: PlanLine | null;
  showHandles: boolean;
  planScale: number;
};

function lineMidpoint(line: Pick<PlanLine, "x1" | "y1" | "x2" | "y2">) {
  return {
    x: (line.x1 + line.x2) / 2,
    y: (line.y1 + line.y2) / 2,
  };
}

function lineAngleDegrees(line: Pick<PlanLine, "x1" | "y1" | "x2" | "y2">) {
  const angle =
    Math.atan2(line.y2 - line.y1, line.x2 - line.x1) * (180 / Math.PI);
  if (angle > 90 || angle < -90) {
    return angle + 180;
  }
  return angle;
}

function PlanLineSegment({
  line,
  selected,
  dashed,
}: {
  line: PlanLine;
  selected: boolean;
  dashed?: boolean;
}) {
  const locked = isLineLocked(line);
  const strokeClass = cn(
    dashed
      ? "fill-primary/15 stroke-primary/70"
      : selected
        ? locked
          ? "fill-muted-foreground/25 stroke-muted-foreground"
          : "fill-primary/35 stroke-primary"
        : locked
          ? "fill-muted-foreground/15 stroke-muted-foreground/80"
          : "fill-foreground/20 stroke-foreground/80",
  );
  const kind = shapeKind(line);

  if (kind === "line") {
    return (
      <line
        x1={line.x1}
        y1={line.y1}
        x2={line.x2}
        y2={line.y2}
        className={cn(
          "fill-none",
          dashed
            ? "stroke-primary/70"
            : selected
              ? locked
                ? "stroke-muted-foreground"
                : "stroke-primary"
              : locked
                ? "stroke-muted-foreground/80"
                : "stroke-foreground/85",
        )}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    );
  }

  if (kind === "ellipse") {
    return (
      <ellipse
        cx={line.x1}
        cy={line.y1}
        rx={Math.abs(line.x2 - line.x1)}
        ry={Math.abs(line.y2 - line.y1)}
        className={strokeClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    );
  }

  const points =
    kind === "rectangle"
      ? rectangleCorners(line)
          .map((corner) => `${corner.x},${corner.y}`)
          .join(" ")
      : wallPointsAttribute(line);

  return (
    <polygon
      points={points}
      className={strokeClass}
      strokeWidth={SCREEN_STROKE_PX}
      strokeDasharray={dashed ? "6 4" : undefined}
      strokeLinejoin="miter"
      vectorEffect="non-scaling-stroke"
    />
  );
}

function LengthLabel({
  line,
  planScale,
}: {
  line: PlanLine;
  planScale: number;
}) {
  const kindForLabel = shapeKind(line);
  const mid =
    kindForLabel === "ellipse"
      ? { x: line.x1, y: line.y1 }
      : lineMidpoint(line);
  const lengthMm = lineLengthMm(line);
  if (lengthMm < 1) {
    return null;
  }
  const kind = shapeKind(line);
  const label =
    kind === "rectangle"
      ? `${formatLengthMm(rectangleSizeMm(line).widthMm)} × ${formatLengthMm(
          rectangleSizeMm(line).heightMm,
        )}`
      : kind === "ellipse"
        ? `${formatLengthMm(ellipseSizeMm(line).widthMm)} × ${formatLengthMm(
            ellipseSizeMm(line).heightMm,
          )}`
        : formatLengthMm(lengthMm);
  const angle =
    kind === "rectangle" || kind === "ellipse" ? 0 : lineAngleDegrees(line);
  const inv = planScale > 0 ? 1 / planScale : 1;
  const textWidth = label.length * (LABEL_FONT_PX * 0.58) + LABEL_PAD_X * 2;
  const boxHeight = LABEL_FONT_PX + LABEL_PAD_Y * 2;

  return (
    <g transform={`translate(${mid.x} ${mid.y}) rotate(${angle})`}>
      <g transform={`scale(${inv})`}>
        <g
          className="pointer-events-none"
          transform={`translate(0 ${-LABEL_OFFSET_PX})`}
        >
          <rect
            x={-textWidth / 2}
            y={-boxHeight / 2}
            width={textWidth}
            height={boxHeight}
            rx={3}
            className="fill-background/92 stroke-border/70"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={LABEL_FONT_PX}
            className="fill-foreground font-medium tabular-nums"
          >
            {label}
          </text>
        </g>
      </g>
    </g>
  );
}

function EndpointHandle({
  cx,
  cy,
  lineId,
  endpoint,
  planScale,
}: {
  cx: number;
  cy: number;
  lineId: string;
  endpoint: "start" | "end";
  planScale: number;
}) {
  const inv = planScale > 0 ? 1 / planScale : 1;
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <g transform={`scale(${inv})`}>
        <circle
          cx={0}
          cy={0}
          r={HANDLE_RADIUS_PX}
          className="fill-primary stroke-background"
          strokeWidth={SCREEN_STROKE_PX}
          data-line-id={lineId}
          data-endpoint={endpoint}
          style={{ cursor: "pointer" }}
        />
      </g>
    </g>
  );
}

export function PlanLinesLayer({
  lines,
  selectedLineIds,
  previewLine,
  showHandles,
  planScale,
}: PlanLinesLayerProps) {
  const selectedIds = new Set(selectedLineIds);
  const handleLineId = selectedLineIds.length === 1 ? selectedLineIds[0] : null;
  return (
    <g data-slot="plan-lines">
      {lines.map((line) => (
        <g key={line.id} data-line-id={line.id}>
          <PlanLineSegment line={line} selected={selectedIds.has(line.id)} />
          <LengthLabel line={line} planScale={planScale} />
        </g>
      ))}
      {previewLine !== null ? (
        <g aria-hidden="true">
          <PlanLineSegment line={previewLine} selected={false} dashed />
          <LengthLabel line={previewLine} planScale={planScale} />
        </g>
      ) : null}
      {showHandles && handleLineId !== null
        ? (() => {
            const selected = lines.find((line) => line.id === handleLineId);
            if (selected === undefined || isLineLocked(selected)) {
              return null;
            }
            return (
              <>
                <EndpointHandle
                  cx={selected.x1}
                  cy={selected.y1}
                  lineId={selected.id}
                  endpoint="start"
                  planScale={planScale}
                />
                <EndpointHandle
                  cx={selected.x2}
                  cy={selected.y2}
                  lineId={selected.id}
                  endpoint="end"
                  planScale={planScale}
                />
              </>
            );
          })()
        : null}
    </g>
  );
}
