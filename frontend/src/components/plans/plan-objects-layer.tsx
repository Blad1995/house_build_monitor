"use client";

import * as React from "react";

import {
  catalogItem,
  isOverlayKind,
  objectDrawsDashedOverLowerStack,
  objectElevationMm,
  type PlanObjectResizeHandle,
} from "@/lib/plan-catalog";
import {
  isObjectLocked,
  type PlanCatalogKind,
  type PlanObject,
} from "@/lib/plan-drawing";
import { cn } from "cn";

const SCREEN_STROKE_PX = 2;
const HANDLE_RADIUS_PX = 6;
const ROTATE_HANDLE_OFFSET_PX = 14;
const MIN_SOCKET_SCREEN_PX = 16;

type SymbolContext = {
  object: PlanObject;
  selected: boolean;
  dashed?: boolean;
  planScale: number;
};

function strokeClasses(
  { selected, dashed }: Pick<SymbolContext, "selected" | "dashed">,
  locked: boolean,
): string {
  if (dashed) {
    return "fill-primary/15 stroke-primary/70";
  }
  if (selected) {
    return locked
      ? "fill-muted-foreground/25 stroke-muted-foreground"
      : "fill-primary/35 stroke-primary";
  }
  return locked
    ? "fill-muted-foreground/15 stroke-muted-foreground/80"
    : "fill-foreground/20 stroke-foreground/80";
}

function lineStrokeClasses(
  ctx: Pick<SymbolContext, "selected" | "dashed">,
  locked: boolean,
): string {
  if (ctx.dashed) {
    return "stroke-primary/70";
  }
  if (ctx.selected) {
    return locked ? "stroke-muted-foreground" : "stroke-primary";
  }
  return locked ? "stroke-muted-foreground/80" : "stroke-foreground/85";
}

function objectTransform(object: PlanObject): string {
  return `translate(${object.x} ${object.y}) rotate(${object.rotationDeg})`;
}

function commonProps(ctx: SymbolContext, locked: boolean) {
  return {
    className: strokeClasses(ctx, locked),
    strokeWidth: SCREEN_STROKE_PX,
    strokeDasharray: ctx.dashed ? "6 4" : undefined,
    vectorEffect: "non-scaling-stroke" as const,
  };
}

type DetailStrokeTier = "light" | "normal" | "emphasis";

const DETAIL_STROKE_MULTIPLIERS: Record<DetailStrokeTier, number> = {
  light: 0.7,
  normal: 1,
  emphasis: 1.2,
};

function detailStrokeProps(
  ctx: Pick<SymbolContext, "dashed">,
  tier: DetailStrokeTier = "normal",
) {
  return {
    strokeWidth: SCREEN_STROKE_PX * DETAIL_STROKE_MULTIPLIERS[tier],
    strokeDasharray: ctx.dashed ? "6 4" : undefined,
    vectorEffect: "non-scaling-stroke" as const,
  };
}

function symbolChair(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const seatInset = Math.min(40, object.depthMm * 0.12);
  const backH = Math.min(80, object.depthMm * 0.16);
  const props = commonProps(ctx, locked);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD + seatInset}
        width={object.widthMm}
        height={object.depthMm - seatInset}
        {...props}
      />
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={backH}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolTable(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const inset = Math.min(120, Math.min(object.widthMm, object.depthMm) * 0.08);
  const props = commonProps(ctx, locked);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <rect
        x={-halfW + inset}
        y={-halfD + inset}
        width={object.widthMm - inset * 2}
        height={object.depthMm - inset * 2}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolStairsU(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const flightW = object.widthMm / 2;
  const treadGap = Math.max(180, object.depthMm / 14);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const treads: React.ReactNode[] = [];

  const leftLeft = -halfW;
  const leftRight = -halfW + flightW;
  const rightLeft = halfW - flightW;
  const rightRight = halfW;
  const landingY = -halfD;
  const openY = halfD;

  for (let y = landingY + treadGap; y < openY - treadGap * 0.5; y += treadGap) {
    treads.push(
      <line
        key={`l-${y}`}
        x1={leftLeft}
        y1={y}
        x2={leftRight}
        y2={y}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />,
    );
    treads.push(
      <line
        key={`r-${y}`}
        x1={rightLeft}
        y1={y}
        x2={rightRight}
        y2={y}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />,
    );
  }

  const leftFlightCx = leftLeft + flightW / 2;
  const rightFlightCx = rightLeft + flightW / 2;
  const upTipY = landingY + treadGap * 1.2;
  const upBaseY = upTipY + treadGap * 1.4;
  const downTipY = openY - treadGap * 1.2;
  const downBaseY = downTipY - treadGap * 1.4;
  const arrowWing = treadGap * 0.25;
  const arrowHead = treadGap * 0.35;
  const mirrorTransform = object.hand === "right" ? "scale(-1 1)" : undefined;
  const dash = ctx.dashed ? "6 4" : undefined;
  const lineStroke = {
    className: lineClass,
    strokeWidth: SCREEN_STROKE_PX,
    strokeDasharray: dash,
    vectorEffect: "non-scaling-stroke" as const,
  };

  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <g transform={mirrorTransform}>
        <rect
          x={leftLeft}
          y={landingY}
          width={flightW}
          height={object.depthMm}
          className={props.className}
          fill="none"
          strokeWidth={SCREEN_STROKE_PX}
          strokeDasharray={dash}
          vectorEffect="non-scaling-stroke"
        />
        <rect
          x={rightLeft}
          y={landingY}
          width={flightW}
          height={object.depthMm}
          className={props.className}
          fill="none"
          strokeWidth={SCREEN_STROKE_PX}
          strokeDasharray={dash}
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={leftLeft}
          y1={landingY}
          x2={rightRight}
          y2={landingY}
          className={lineClass}
          strokeWidth={SCREEN_STROKE_PX * 1.25}
          strokeDasharray={dash}
          vectorEffect="non-scaling-stroke"
        />
        {treads}
        <path
          d={`M ${leftFlightCx} ${upBaseY} L ${leftFlightCx} ${upTipY} M ${
            leftFlightCx - arrowWing
          } ${upTipY + arrowHead} L ${leftFlightCx} ${upTipY} L ${
            leftFlightCx + arrowWing
          } ${upTipY + arrowHead}`}
          {...lineStroke}
        />
        <path
          d={`M ${rightFlightCx} ${downBaseY} L ${rightFlightCx} ${downTipY} M ${
            rightFlightCx - arrowWing
          } ${downTipY - arrowHead} L ${rightFlightCx} ${downTipY} L ${
            rightFlightCx + arrowWing
          } ${downTipY - arrowHead}`}
          {...lineStroke}
        />
      </g>
    </>
  );
}

function openingFrame(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  return (
    <rect
      x={-halfW}
      y={-halfD}
      width={object.widthMm}
      height={object.depthMm}
      {...props}
    />
  );
}

function doorSwingPaths(object: PlanObject): {
  hingeX: number;
  leaf: string;
  arc: string;
} {
  const halfW = object.widthMm / 2;
  const span = object.widthMm;
  const hingeX = object.hand === "left" ? -halfW : halfW;
  const sign = object.hand === "left" ? 1 : -1;

  const closedEndX = hingeX + sign * span;
  const openEndY = object.facing === 1 ? span : -span;
  return {
    hingeX,
    leaf: `M ${hingeX} 0 L ${hingeX} ${openEndY}`,
    arc: `M ${closedEndX} 0 A ${span} ${span} 0 0 ${
      object.facing === 1 ? (sign === 1 ? 1 : 0) : sign === 1 ? 0 : 1
    } ${hingeX} ${openEndY}`,
  };
}

function symbolDoorOpening(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const { leaf, arc } = doorSwingPaths(object);
  return (
    <>
      {openingFrame(ctx)}
      <path
        d={leaf}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={arc}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolPocketDoor(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const pocketW = object.widthMm * 0.28;
  const slabH = Math.max(object.depthMm * 0.28, 36);
  const slabW = object.widthMm * 0.62;
  const pocketX = object.hand === "left" ? -halfW : halfW - pocketW;
  const slabY = -slabH / 2;
  const slabX =
    object.hand === "left"
      ? -halfW + pocketW * 0.45
      : halfW - pocketW * 0.45 - slabW;
  return (
    <>
      {openingFrame(ctx)}
      <rect
        x={pocketX}
        y={-halfD}
        width={pocketW}
        height={object.depthMm}
        className={props.className}
        fill="currentColor"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        x={slabX}
        y={slabY}
        width={slabW}
        height={slabH}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function slidingPanels(object: PlanObject): { fixed: string; sliding: string } {
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const panelW = object.widthMm * 0.52;
  const inset = object.depthMm * 0.12;
  const yFixed =
    object.facing === 1
      ? -halfD + inset
      : halfD - inset - object.depthMm * 0.35;
  const ySlide =
    object.facing === 1
      ? halfD - inset - object.depthMm * 0.35
      : -halfD + inset;
  const slideOffset = object.widthMm * 0.22 * (object.hand === "left" ? 1 : -1);
  const x0 = -halfW;
  const fixed = `${x0} ${yFixed} ${panelW} ${object.depthMm * 0.35}`;
  const slideX =
    object.hand === "left"
      ? x0 + slideOffset
      : x0 + object.widthMm - panelW - slideOffset;
  const sliding = `${slideX} ${ySlide} ${panelW} ${object.depthMm * 0.35}`;
  return { fixed, sliding };
}

function symbolSlidingOpening(
  ctx: SymbolContext,
  kind: "door" | "window",
): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const panels = slidingPanels(object);
  const props = commonProps(ctx, locked);
  const [fx, fy, fw, fh] = panels.fixed.split(" ").map(Number);
  const [sx, sy, sw, sh] = panels.sliding.split(" ").map(Number);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const depthScale = kind === "window" ? 0.55 : 1;
  return (
    <>
      {openingFrame(ctx)}
      <rect
        x={fx}
        y={fy}
        width={fw}
        height={fh * depthScale}
        className={props.className}
        fill="currentColor"
        fillOpacity={0.08}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        x={sx}
        y={sy}
        width={sw}
        height={sh * depthScale}
        className={props.className}
        fill="currentColor"
        fillOpacity={0.14}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={sx + sw * 0.15}
        y1={sy + (sh * depthScale) / 2}
        x2={sx + sw * 0.85}
        y2={sy + (sh * depthScale) / 2}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function windowSwingTick(object: PlanObject): string {
  const halfW = object.widthMm / 2;
  const tick = Math.min(halfW * 0.35, 180);
  const hingeX = object.hand === "left" ? -halfW : halfW;
  const sign = object.hand === "left" ? 1 : -1;
  const y = object.facing === 1 ? tick * 0.35 : -tick * 0.35;
  const endX = hingeX + sign * tick;
  return `M ${hingeX} 0 L ${endX} ${y}`;
}

function symbolCouch(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const backH = Math.min(120, object.depthMm * 0.22);
  const seatRx = Math.min(halfW * 0.15, 120);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD + backH}
        width={object.widthMm}
        height={object.depthMm - backH}
        rx={seatRx}
        {...props}
      />
      <path
        d={`M ${-halfW} ${-halfD + backH} Q ${0} ${
          -halfD + backH * 0.2
        } ${halfW} ${-halfD + backH}`}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolCouchLoveseat(ctx: SymbolContext): React.ReactNode {
  return symbolCouch(ctx);
}

function symbolCouchCorner(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const arm = Math.min(object.widthMm, object.depthMm) * 0.38;
  const backH = Math.min(120, arm * 0.24);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const dash = ctx.dashed ? "6 4" : undefined;
  const pathD = [
    `M ${-halfW} ${halfD}`,
    `L ${-halfW} ${-halfD}`,
    `L ${halfW - arm} ${-halfD}`,
    `L ${halfW - arm} ${-halfD + arm}`,
    `L ${halfW} ${-halfD + arm}`,
    `L ${halfW} ${halfD}`,
    "Z",
  ].join(" ");
  return (
    <>
      <path d={pathD} {...props} />
      <path
        d={`M ${-halfW} ${-halfD + backH} L ${halfW - arm} ${-halfD + backH}`}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={`M ${-halfW + backH} ${-halfD} L ${-halfW + backH} ${-halfD + arm}`}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolCoffeeTable(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const rx = Math.min(halfW * 0.2, 80);
  const inset = Math.min(80, Math.min(object.widthMm, object.depthMm) * 0.1);
  const props = commonProps(ctx, locked);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        rx={rx}
        {...props}
      />
      <rect
        x={-halfW + inset}
        y={-halfD + inset}
        width={object.widthMm - inset * 2}
        height={object.depthMm - inset * 2}
        rx={Math.max(rx - inset * 0.5, 20)}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolTvStand(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const legInset = Math.min(120, object.widthMm * 0.08);
  const legW = Math.min(60, object.depthMm * 0.25);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <rect
        x={-halfW + legInset}
        y={halfD - legW}
        width={legW}
        height={legW}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        x={halfW - legInset - legW}
        y={halfD - legW}
        width={legW}
        height={legW}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={-halfW + legInset}
        y1={-halfD + object.depthMm * 0.35}
        x2={halfW - legInset}
        y2={-halfD + object.depthMm * 0.35}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolTvOnStand(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const standH = object.depthMm * 0.45;
  const screenH = object.depthMm - standH;
  const screenInset = object.widthMm * 0.04;
  const props = commonProps(ctx, locked);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD + screenH}
        width={object.widthMm}
        height={standH}
        {...props}
      />
      <rect
        x={-halfW + screenInset}
        y={-halfD}
        width={object.widthMm - screenInset * 2}
        height={screenH}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX * 1.1}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolTvWall(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const thinDepth = object.depthMm < 120;
  const detailStroke = thinDepth ? SCREEN_STROKE_PX * 0.75 : SCREEN_STROKE_PX;
  const dash = ctx.dashed ? "6 4" : undefined;
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <line
        x1={-halfW * 0.85}
        y1={0}
        x2={halfW * 0.85}
        y2={0}
        className={lineClass}
        strokeWidth={detailStroke * 1.1}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={`M ${-halfW * 0.15} ${halfD} L 0 ${halfD * 0.35} L ${
          halfW * 0.15
        } ${halfD}`}
        className={lineClass}
        strokeWidth={detailStroke}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolPlant(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const potH = object.depthMm * 0.28;
  const potW = object.widthMm * 0.55;
  const r = Math.min(halfW, halfD - potH) * 0.75;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  return (
    <>
      <rect
        x={-potW / 2}
        y={halfD - potH}
        width={potW}
        height={potH}
        {...props}
      />
      <circle
        cx={0}
        cy={halfD - potH - r * 0.35}
        r={r}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={0}
        cy={halfD - potH - r * 0.35}
        r={r * 0.35}
        className={lineClass}
        fill="currentColor"
        opacity={0.35}
      />
    </>
  );
}

function symbolCupboardOverhead(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const gap = Math.min(40, object.widthMm * 0.02);
  const dash = ctx.dashed ? "6 4" : undefined;
  const handleHalf = Math.min(28, object.depthMm * 0.22);
  const handleY = -halfD + object.depthMm * 0.5;
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        className={lineClass}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash ?? "6 4"}
        vectorEffect="non-scaling-stroke"
        opacity={ctx.selected ? 1 : 0.9}
      />
      <line
        x1={0}
        y1={-halfD}
        x2={0}
        y2={halfD}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.85}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={-halfW}
        y1={-halfD + object.depthMm * 0.22}
        x2={halfW}
        y2={-halfD + object.depthMm * 0.22}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.85}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
        opacity={0.85}
      />
      <line
        x1={-halfW + object.widthMm / 4 - gap}
        y1={handleY - handleHalf}
        x2={-halfW + object.widthMm / 4 + gap}
        y2={handleY + handleHalf}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
      <line
        x1={halfW - object.widthMm / 4 - gap}
        y1={handleY - handleHalf}
        x2={halfW - object.widthMm / 4 + gap}
        y2={handleY + handleHalf}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
    </>
  );
}

function symbolCupboardTall(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const dash = ctx.dashed ? "6 4" : undefined;
  const gap = Math.min(40, object.widthMm * 0.02);
  const bands = [0.22, 0.5, 0.78];
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <line
        x1={0}
        y1={-halfD}
        x2={0}
        y2={halfD}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      {bands.map((t) => (
        <line
          key={t}
          x1={-halfW}
          y1={-halfD + object.depthMm * t}
          x2={halfW}
          y2={-halfD + object.depthMm * t}
          className={lineClass}
          strokeWidth={SCREEN_STROKE_PX * 0.85}
          strokeDasharray={dash}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <line
        x1={-halfW + object.widthMm / 4 - gap}
        y1={-halfD + object.depthMm * 0.36}
        x2={-halfW + object.widthMm / 4 + gap}
        y2={-halfD + object.depthMm * 0.36}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
      <line
        x1={halfW - object.widthMm / 4 - gap}
        y1={-halfD + object.depthMm * 0.36}
        x2={halfW - object.widthMm / 4 + gap}
        y2={-halfD + object.depthMm * 0.36}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
    </>
  );
}

function symbolCupboard(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const gap = Math.min(40, object.widthMm * 0.02);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <line
        x1={0}
        y1={-halfD}
        x2={0}
        y2={halfD}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={-halfW + object.widthMm / 4 - gap}
        y1={-halfD + object.depthMm / 2}
        x2={-halfW + object.widthMm / 4 + gap}
        y2={-halfD + object.depthMm / 2}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
      <line
        x1={halfW - object.widthMm / 4 - gap}
        y1={-halfD + object.depthMm / 2}
        x2={halfW - object.widthMm / 4 + gap}
        y2={-halfD + object.depthMm / 2}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
    </>
  );
}

function symbolStoveInduction(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const span = 0.25;
  const r = Math.min(object.widthMm, object.depthMm) * span * 0.38;
  const positions = [
    { cx: -halfW * span, cy: -halfD * span },
    { cx: halfW * span, cy: -halfD * span },
    { cx: -halfW * span, cy: halfD * span },
    { cx: halfW * span, cy: halfD * span },
  ];
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      {positions.map((p, i) => (
        <circle
          key={i}
          cx={p.cx}
          cy={p.cy}
          r={r}
          className={lineClass}
          strokeWidth={SCREEN_STROKE_PX}
          strokeDasharray={ctx.dashed ? "6 4" : undefined}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </>
  );
}

function symbolFridge(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const doorW = object.widthMm / 2;
  const handleLen = Math.min(100, object.depthMm * 0.26);
  const handleInset = doorW * 0.15;
  const leftHandleX = -halfW + handleInset;
  const rightHandleX = halfW - handleInset;
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <line
        x1={0}
        y1={-halfD}
        x2={0}
        y2={halfD}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={leftHandleX}
        y1={0}
        x2={leftHandleX}
        y2={handleLen}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
      <line
        x1={rightHandleX}
        y1={0}
        x2={rightHandleX}
        y2={handleLen}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
    </>
  );
}

function symbolDishwasher(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <line
        x1={-halfW}
        y1={-halfD + object.depthMm * 0.22}
        x2={halfW}
        y2={-halfD + object.depthMm * 0.22}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 1.35}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        x={-halfW + object.widthMm * 0.08}
        y={-halfD + object.depthMm * 0.04}
        width={object.widthMm * 0.84}
        height={object.depthMm * 0.14}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.85}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={0}
        y1={-halfD + object.depthMm * 0.1}
        x2={0}
        y2={-halfD + object.depthMm * 0.2}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 1.2}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolOven(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const inset = Math.min(70, object.widthMm * 0.12);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <rect
        x={-halfW + inset}
        y={-halfD + inset}
        width={object.widthMm - inset * 2}
        height={object.depthMm - inset * 2}
        className={props.className}
        fill="none"
        {...detailStrokeProps(ctx, "light")}
        opacity={0.85}
      />
      <line
        x1={-halfW}
        y1={-halfD + object.depthMm * 0.18}
        x2={halfW}
        y2={-halfD + object.depthMm * 0.18}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolMicrowave(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const dash = ctx.dashed ? "6 4" : undefined;
  const windowW = object.widthMm * 0.58;
  const windowD = object.depthMm * 0.52;
  const panelW = object.widthMm * 0.18;
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <rect
        x={-halfW + object.widthMm * 0.08}
        y={-halfD + object.depthMm * 0.18}
        width={windowW}
        height={windowD}
        className={props.className}
        fill="none"
        {...detailStrokeProps(ctx, "light")}
      />
      <rect
        x={halfW - object.widthMm * 0.08 - panelW}
        y={-halfD + object.depthMm * 0.18}
        width={panelW}
        height={windowD}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.85}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={halfW - object.widthMm * 0.08 - panelW / 2}
        y1={-halfD + object.depthMm * 0.26}
        x2={halfW - object.widthMm * 0.08 - panelW / 2}
        y2={-halfD + object.depthMm * 0.62}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
    </>
  );
}

function symbolBed(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const pillowD = Math.min(object.depthMm * 0.22, 350);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <rect
        x={-halfW + object.widthMm * 0.12}
        y={-halfD + object.depthMm * 0.06}
        width={object.widthMm * 0.76}
        height={pillowD}
        rx={pillowD * 0.2}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={0}
        y1={-halfD + pillowD + object.depthMm * 0.1}
        x2={0}
        y2={halfD - object.depthMm * 0.08}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.9}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolBedDouble(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const pillowD = Math.min(object.depthMm * 0.2, 320);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const pillowW = object.widthMm * 0.38;
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <rect
        x={-halfW + object.widthMm * 0.08}
        y={-halfD + object.depthMm * 0.05}
        width={pillowW}
        height={pillowD}
        rx={pillowD * 0.18}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        x={halfW - object.widthMm * 0.08 - pillowW}
        y={-halfD + object.depthMm * 0.05}
        width={pillowW}
        height={pillowD}
        rx={pillowD * 0.18}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={0}
        y1={-halfD + pillowD + object.depthMm * 0.12}
        x2={0}
        y2={halfD - object.depthMm * 0.08}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.9}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolBedChild(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const pillowD = Math.min(object.depthMm * 0.24, 280);
  const rail = Math.min(50, object.widthMm * 0.08);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const dash = ctx.dashed ? "6 4" : undefined;
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <rect
        x={-halfW + object.widthMm * 0.16}
        y={-halfD + object.depthMm * 0.07}
        width={object.widthMm * 0.68}
        height={pillowD}
        rx={pillowD * 0.22}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={-halfW + rail}
        y1={-halfD + pillowD + object.depthMm * 0.12}
        x2={-halfW + rail}
        y2={halfD - object.depthMm * 0.08}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.9}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={halfW - rail}
        y1={-halfD + pillowD + object.depthMm * 0.12}
        x2={halfW - rail}
        y2={halfD - object.depthMm * 0.08}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.9}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolBunkBed(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const pillowD = Math.min(object.depthMm * 0.16, 220);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const dash = ctx.dashed ? "6 4" : undefined;
  const ladderX = halfW - object.widthMm * 0.12;
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <line
        x1={-halfW}
        y1={0}
        x2={halfW}
        y2={0}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        x={-halfW + object.widthMm * 0.14}
        y={-halfD + object.depthMm * 0.04}
        width={object.widthMm * 0.52}
        height={pillowD}
        rx={pillowD * 0.2}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        x={-halfW + object.widthMm * 0.14}
        y={object.depthMm * 0.04}
        width={object.widthMm * 0.52}
        height={pillowD}
        rx={pillowD * 0.2}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={ladderX}
        y1={-halfD + object.depthMm * 0.08}
        x2={ladderX}
        y2={halfD - object.depthMm * 0.08}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
      {[0.28, 0.5, 0.72].map((t) => (
        <line
          key={t}
          x1={ladderX - object.widthMm * 0.08}
          y1={-halfD + object.depthMm * t}
          x2={ladderX + object.widthMm * 0.08}
          y2={-halfD + object.depthMm * t}
          className={lineClass}
          strokeWidth={SCREEN_STROKE_PX * 0.85}
          strokeDasharray={dash}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </>
  );
}

function symbolTableChild(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const inset = Math.min(90, Math.min(object.widthMm, object.depthMm) * 0.16);
  const props = commonProps(ctx, locked);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        rx={Math.min(object.widthMm, object.depthMm) * 0.12}
        {...props}
      />
      <rect
        x={-halfW + inset}
        y={-halfD + inset}
        width={object.widthMm - inset * 2}
        height={object.depthMm - inset * 2}
        rx={Math.min(object.widthMm, object.depthMm) * 0.08}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolChairChild(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const seatInset = Math.min(28, object.depthMm * 0.14);
  const backH = Math.min(60, object.depthMm * 0.2);
  const props = commonProps(ctx, locked);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD + seatInset}
        width={object.widthMm}
        height={object.depthMm - seatInset}
        rx={Math.min(object.widthMm, object.depthMm) * 0.12}
        {...props}
      />
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={backH}
        rx={backH * 0.2}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolDeskChild(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const inset = Math.min(80, object.depthMm * 0.14);
  const hutchD = Math.min(90, object.depthMm * 0.22);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const dash = ctx.dashed ? "6 4" : undefined;
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <rect
        x={-halfW + inset}
        y={-halfD + hutchD + inset * 0.4}
        width={object.widthMm - inset * 2}
        height={object.depthMm - hutchD - inset * 1.2}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={-halfW}
        y1={-halfD + hutchD}
        x2={halfW}
        y2={-halfD + hutchD}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={0}
        y1={-halfD}
        x2={0}
        y2={-halfD + hutchD}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.85}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolToyChest(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const lidD = Math.min(70, object.depthMm * 0.22);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const dash = ctx.dashed ? "6 4" : undefined;
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <line
        x1={-halfW}
        y1={-halfD + lidD}
        x2={halfW}
        y2={-halfD + lidD}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={-object.widthMm * 0.12}
        y1={-halfD + lidD / 2}
        x2={object.widthMm * 0.12}
        y2={-halfD + lidD / 2}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
    </>
  );
}

function symbolNightStand(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const dash = ctx.dashed ? "6 4" : undefined;
  const doorY0 = object.depthMm * 0.08;
  const doorY1 = object.depthMm * 0.52;
  const handleLen = Math.min(36, object.widthMm * 0.14);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <line
        x1={-halfW + object.widthMm * 0.12}
        y1={-halfD + doorY0}
        x2={-halfW + object.widthMm * 0.12}
        y2={-halfD + doorY1}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={-halfW + object.widthMm * 0.12}
        y1={-halfD + (doorY0 + doorY1) / 2 - handleLen / 2}
        x2={-halfW + object.widthMm * 0.12 + handleLen}
        y2={-halfD + (doorY0 + doorY1) / 2 - handleLen / 2}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 1.15}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolWardrobe(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const gap = Math.min(40, object.widthMm * 0.02);
  const handleY = -halfD + object.depthMm / 2;
  const rodY = -halfD + object.depthMm * 0.24;
  const rodInset = object.widthMm * 0.1;
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <line
        x1={0}
        y1={-halfD}
        x2={0}
        y2={halfD}
        className={lineClass}
        {...detailStrokeProps(ctx, "normal")}
      />
      <line
        x1={-halfW + rodInset}
        y1={rodY}
        x2={halfW - rodInset}
        y2={rodY}
        className={lineClass}
        {...detailStrokeProps(ctx, "light")}
        opacity={0.9}
      />
      <line
        x1={-halfW + object.widthMm / 4 - gap}
        y1={handleY}
        x2={-halfW + object.widthMm / 4 + gap}
        y2={handleY}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
      <line
        x1={halfW - object.widthMm / 4 - gap}
        y1={handleY}
        x2={halfW - object.widthMm / 4 + gap}
        y2={handleY}
        className={lineClass}
        {...detailStrokeProps(ctx, "emphasis")}
      />
    </>
  );
}

function symbolOfficeChair(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const seatInset = Math.min(50, object.depthMm * 0.14);
  const backH = Math.min(90, object.depthMm * 0.18);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const baseR = Math.min(halfW * 0.42, 130);
  const seatW = object.widthMm * 0.7;
  const seatX = -object.widthMm * 0.35;
  return (
    <>
      <circle
        cx={0}
        cy={halfD * 0.35}
        r={baseR}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        x={seatX}
        y={-halfD + seatInset}
        width={seatW}
        height={object.depthMm * 0.55}
        rx={30}
        {...props}
      />
      <rect
        x={seatX}
        y={-halfD}
        width={seatW}
        height={backH}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolBookshelf(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const shelves = object.depthMm < 420 ? 2 : 3;
  const minStep = Math.max(90, object.depthMm * 0.18);
  const step = Math.max(object.depthMm / (shelves + 1), minStep);
  const ticks: React.ReactNode[] = [];
  for (let i = 1; i <= shelves; i += 1) {
    const y = -halfD + step * i;
    if (y >= halfD - step * 0.35) {
      continue;
    }
    ticks.push(
      <line
        key={i}
        x1={-halfW}
        y1={y}
        x2={halfW}
        y2={y}
        className={lineClass}
        {...detailStrokeProps(ctx, "light")}
        opacity={0.9}
      />,
    );
  }
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      {ticks}
    </>
  );
}

function symbolToilet(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const tankH = Math.min(object.depthMm * 0.28, 200);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const tankBottom = -halfD + tankH;
  const bowlRx = halfW * 0.82;
  const bowlZoneH = halfD - tankBottom;
  const bowlRy = bowlZoneH * 0.42;
  const bowlCy = tankBottom + bowlRy * 0.88;
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.75}
        strokeDasharray={ctx.dashed ? "6 4" : "8 5"}
        vectorEffect="non-scaling-stroke"
        opacity={0.55}
      />
      <rect
        x={-halfW + object.widthMm * 0.08}
        y={-halfD}
        width={object.widthMm * 0.84}
        height={tankH}
        {...props}
      />
      <ellipse
        cx={0}
        cy={bowlCy}
        rx={bowlRx}
        ry={bowlRy}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolSink(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const inset = Math.min(40, object.widthMm * 0.06);
  const basinInsetX = object.widthMm * 0.18;
  const basinInsetY = object.depthMm * 0.2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const dash = ctx.dashed ? "6 4" : undefined;
  const tapY = halfD - object.depthMm * 0.18;
  const drainR = Math.min(14, object.widthMm * 0.03);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        rx={inset}
        {...props}
      />
      <ellipse
        cx={0}
        cy={0}
        rx={halfW - basinInsetX}
        ry={halfD - basinInsetY}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={0}
        cy={tapY}
        r={drainR}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.9}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={0}
        y1={-halfD + object.depthMm * 0.12}
        x2={0}
        y2={tapY - drainR * 1.2}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.85}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function symbolShower(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const cornerLen = Math.min(halfW, halfD) * 0.35;
  const dash = ctx.dashed ? "6 4" : undefined;
  const lineStroke = {
    className: lineClass,
    strokeWidth: SCREEN_STROKE_PX,
    strokeDasharray: dash,
    vectorEffect: "non-scaling-stroke" as const,
  };
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <circle
        cx={0}
        cy={0}
        r={Math.min(24, object.widthMm * 0.04)}
        className={props.className}
        fill="currentColor"
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={-halfW}
        y1={-halfD}
        x2={-halfW + cornerLen}
        y2={-halfD + cornerLen}
        {...lineStroke}
      />
      <line
        x1={halfW}
        y1={-halfD}
        x2={halfW - cornerLen}
        y2={-halfD + cornerLen}
        {...lineStroke}
      />
      <path
        d={`M ${-halfW + cornerLen * 0.4} ${halfD - cornerLen * 0.25} A ${
          cornerLen * 0.65
        } ${cornerLen * 0.65} 0 0 1 ${-halfW + cornerLen} ${halfD}`}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.9}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={-halfW + object.widthMm * 0.08}
        y1={halfD - object.depthMm * 0.06}
        x2={halfW - object.widthMm * 0.08}
        y2={halfD - object.depthMm * 0.06}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.85}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
        opacity={0.9}
      />
    </>
  );
}

function symbolBathtub(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const outerRx = Math.min(halfD * 0.45, 180);
  const rimInset = Math.min(36, object.widthMm * 0.032, object.depthMm * 0.045);
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const dash = ctx.dashed ? "6 4" : undefined;
  const drainY = halfD - object.depthMm * 0.14;
  const drainR = Math.min(12, object.widthMm * 0.025);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        rx={outerRx}
        {...props}
      />
      <rect
        x={-halfW + rimInset}
        y={-halfD + rimInset}
        width={object.widthMm - rimInset * 2}
        height={object.depthMm - rimInset * 2}
        rx={Math.max(outerRx - rimInset, 20)}
        className={props.className}
        fill="none"
        {...detailStrokeProps(ctx, "light")}
      />
      <circle
        cx={0}
        cy={drainY}
        r={drainR}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX * 0.85}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function socketVisualScale(object: PlanObject, planScale: number): number {
  const minSideMm = Math.min(object.widthMm, object.depthMm);
  if (planScale <= 0 || minSideMm <= 0) {
    return 1;
  }
  const screenPx = minSideMm * planScale;
  if (screenPx >= MIN_SOCKET_SCREEN_PX) {
    return 1;
  }
  return MIN_SOCKET_SCREEN_PX / screenPx;
}

function socketPlateClasses(
  ctx: Pick<SymbolContext, "selected" | "dashed">,
  locked: boolean,
): string {
  if (ctx.dashed) {
    return "fill-amber-400/70 stroke-amber-800";
  }
  if (ctx.selected) {
    return locked
      ? "fill-amber-300/80 stroke-muted-foreground"
      : "fill-amber-300 stroke-primary";
  }
  return locked
    ? "fill-amber-200/80 stroke-muted-foreground"
    : "fill-amber-300 stroke-amber-900";
}

function socketMarkClasses(
  ctx: Pick<SymbolContext, "selected" | "dashed">,
  locked: boolean,
): string {
  if (ctx.dashed) {
    return "fill-amber-950/70 stroke-amber-950/70";
  }
  if (ctx.selected) {
    return locked
      ? "fill-muted-foreground stroke-muted-foreground"
      : "fill-primary stroke-primary";
  }
  return locked
    ? "fill-muted-foreground stroke-muted-foreground"
    : "fill-amber-950 stroke-amber-950";
}

function socketFacingTick(object: PlanObject): string {
  const tick = Math.min(object.depthMm * 0.55, 50);
  const y = object.facing === 1 ? object.depthMm / 2 : -object.depthMm / 2;
  const tipY = object.facing === 1 ? y + tick : y - tick;
  return `M 0 ${y} L 0 ${tipY}`;
}

function symbolSocketPlate(
  ctx: SymbolContext,
  outlets: 1 | 2,
  kind: "power" | "ethernet",
): React.ReactNode {
  const { object, planScale } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const scale = socketVisualScale(object, planScale);
  const plateClass = socketPlateClasses(ctx, locked);
  const markClass = socketMarkClasses(ctx, locked);
  const dash = ctx.dashed ? "6 4" : undefined;
  const outletR = Math.min(object.depthMm * 0.28, object.widthMm * 0.18);
  const pinGap = outletR * 0.38;
  const pinR = Math.max(outletR * 0.16, 4);
  const centers =
    outlets === 1 ? [0] : [-object.widthMm * 0.22, object.widthMm * 0.22];

  return (
    <g transform={`scale(${scale})`}>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        rx={Math.min(18, object.depthMm * 0.2)}
        className={plateClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      {kind === "power" ? (
        centers.map((cx) => (
          <g key={cx}>
            <circle
              cx={cx}
              cy={0}
              r={outletR}
              className={cn("fill-none", markClass)}
              strokeWidth={SCREEN_STROKE_PX}
              strokeDasharray={dash}
              vectorEffect="non-scaling-stroke"
            />
            <circle cx={cx - pinGap} cy={0} r={pinR} className={markClass} />
            <circle cx={cx + pinGap} cy={0} r={pinR} className={markClass} />
          </g>
        ))
      ) : (
        <>
          <rect
            x={-object.widthMm * 0.22}
            y={-object.depthMm * 0.22}
            width={object.widthMm * 0.44}
            height={object.depthMm * 0.38}
            className={cn("fill-none", markClass)}
            strokeWidth={SCREEN_STROKE_PX}
            strokeDasharray={dash}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={`M ${-object.widthMm * 0.1} ${object.depthMm * 0.16} L ${
              -object.widthMm * 0.1
            } ${object.depthMm * 0.28} L ${object.widthMm * 0.1} ${
              object.depthMm * 0.28
            } L ${object.widthMm * 0.1} ${object.depthMm * 0.16}`}
            className={cn("fill-none", markClass)}
            strokeWidth={SCREEN_STROKE_PX}
            strokeDasharray={dash}
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
      <path
        d={socketFacingTick(object)}
        className={cn("fill-none", markClass)}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

function symbolSocketSingle(ctx: SymbolContext): React.ReactNode {
  return symbolSocketPlate(ctx, 1, "power");
}

function symbolSocketDouble(ctx: SymbolContext): React.ReactNode {
  return symbolSocketPlate(ctx, 2, "power");
}

function symbolSocketEthernet(ctx: SymbolContext): React.ReactNode {
  return symbolSocketPlate(ctx, 1, "ethernet");
}

function symbolSwitchLight(ctx: SymbolContext): React.ReactNode {
  const { object, planScale } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const scale = socketVisualScale(object, planScale);
  const plateClass = socketPlateClasses(ctx, locked);
  const markClass = socketMarkClasses(ctx, locked);
  const dash = ctx.dashed ? "6 4" : undefined;
  const rockerW = object.widthMm * 0.42;
  const rockerH = object.depthMm * 0.52;
  return (
    <g transform={`scale(${scale})`}>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        rx={Math.min(18, object.depthMm * 0.2)}
        className={plateClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        x={-rockerW / 2}
        y={-rockerH / 2}
        width={rockerW}
        height={rockerH}
        rx={Math.min(10, rockerH * 0.2)}
        className={cn("fill-none", markClass)}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={-rockerW / 2}
        y1={0}
        x2={rockerW / 2}
        y2={0}
        className={cn("fill-none", markClass)}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={socketFacingTick(object)}
        className={cn("fill-none", markClass)}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

function lightRayLines(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  count: number,
): { x1: number; y1: number; x2: number; y2: number }[] {
  const rays: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    rays.push({
      x1: cx + Math.cos(angle) * innerR,
      y1: cy + Math.sin(angle) * innerR,
      x2: cx + Math.cos(angle) * outerR,
      y2: cy + Math.sin(angle) * outerR,
    });
  }
  return rays;
}

function symbolLightWall(ctx: SymbolContext): React.ReactNode {
  const { object, planScale } = ctx;
  const locked = isObjectLocked(object);
  const scale = socketVisualScale(object, planScale);
  const plateClass = socketPlateClasses(ctx, locked);
  const markClass = socketMarkClasses(ctx, locked);
  const dash = ctx.dashed ? "6 4" : undefined;
  const radius = Math.min(object.widthMm, object.depthMm) * 0.3;
  const facingSign = object.facing === 1 ? 1 : -1;
  const rayAngles =
    facingSign === 1
      ? [Math.PI / 2 - 0.7, Math.PI / 2, Math.PI / 2 + 0.7]
      : [-Math.PI / 2 - 0.7, -Math.PI / 2, -Math.PI / 2 + 0.7];
  return (
    <g transform={`scale(${scale})`}>
      <circle
        cx={0}
        cy={0}
        r={radius}
        className={plateClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      {rayAngles.map((angle) => (
        <line
          key={angle}
          x1={Math.cos(angle) * radius * 1.15}
          y1={Math.sin(angle) * radius * 1.15}
          x2={Math.cos(angle) * radius * 2.05}
          y2={Math.sin(angle) * radius * 2.05}
          className={cn("fill-none", markClass)}
          strokeWidth={SCREEN_STROKE_PX}
          strokeDasharray={dash}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <line
        x1={0}
        y1={-facingSign * radius}
        x2={0}
        y2={-facingSign * (radius + Math.min(object.depthMm * 0.45, 55))}
        className={cn("fill-none", markClass)}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

function symbolLightCeiling(ctx: SymbolContext): React.ReactNode {
  const { object, planScale } = ctx;
  const locked = isObjectLocked(object);
  const scale = socketVisualScale(object, planScale);
  const plateClass = socketPlateClasses(ctx, locked);
  const markClass = socketMarkClasses(ctx, locked);
  const dash = ctx.dashed ? "6 4" : undefined;
  const radius = Math.min(object.widthMm, object.depthMm) * 0.28;
  const rays = lightRayLines(0, 0, radius * 1.2, radius * 1.9, 8);
  return (
    <g transform={`scale(${scale})`}>
      <circle
        cx={0}
        cy={0}
        r={radius}
        className={plateClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={-radius * 0.55}
        y1={0}
        x2={radius * 0.55}
        y2={0}
        className={cn("fill-none", markClass)}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={0}
        y1={-radius * 0.55}
        x2={0}
        y2={radius * 0.55}
        className={cn("fill-none", markClass)}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
      />
      {rays.map((ray, index) => (
        <line
          key={index}
          x1={ray.x1}
          y1={ray.y1}
          x2={ray.x2}
          y2={ray.y2}
          className={cn("fill-none", markClass)}
          strokeWidth={SCREEN_STROKE_PX}
          strokeDasharray={dash}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
}

function symbolWindowOpening(ctx: SymbolContext): React.ReactNode {
  const { object } = ctx;
  const locked = isObjectLocked(object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const props = commonProps(ctx, locked);
  const lineClass = cn("fill-none", lineStrokeClasses(ctx, locked));
  const frameInset = Math.max(20, object.depthMm * 0.2);
  return (
    <>
      <rect
        x={-halfW}
        y={-halfD}
        width={object.widthMm}
        height={object.depthMm}
        {...props}
      />
      <rect
        x={-halfW + frameInset}
        y={-halfD + frameInset}
        width={object.widthMm - frameInset * 2}
        height={object.depthMm - frameInset * 2}
        className={props.className}
        fill="none"
        strokeWidth={SCREEN_STROKE_PX * 0.85}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={windowSwingTick(object)}
        className={lineClass}
        strokeWidth={SCREEN_STROKE_PX}
        strokeDasharray={ctx.dashed ? "6 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

const CATALOG_SYMBOLS: Record<
  PlanCatalogKind,
  (ctx: SymbolContext) => React.ReactNode
> = {
  chair: symbolChair,
  table: symbolTable,
  "office-chair": symbolOfficeChair,
  bookshelf: symbolBookshelf,
  couch: symbolCouch,
  "couch-loveseat": symbolCouchLoveseat,
  "couch-corner": symbolCouchCorner,
  "coffee-table": symbolCoffeeTable,
  "tv-stand": symbolTvStand,
  "tv-on-stand": symbolTvOnStand,
  "tv-wall": symbolTvWall,
  plant: symbolPlant,
  cupboard: symbolCupboard,
  "cupboard-overhead": symbolCupboardOverhead,
  "cupboard-tall": symbolCupboardTall,
  "stove-induction": symbolStoveInduction,
  fridge: symbolFridge,
  "fridge-60": symbolFridge,
  "fridge-90": symbolFridge,
  dishwasher: symbolDishwasher,
  oven: symbolOven,
  microwave: symbolMicrowave,
  bed: symbolBed,
  "bed-double": symbolBedDouble,
  "bed-child": symbolBedChild,
  "bunk-bed": symbolBunkBed,
  "table-child": symbolTableChild,
  "chair-child": symbolChairChild,
  "desk-child": symbolDeskChild,
  "toy-chest": symbolToyChest,
  "night-stand": symbolNightStand,
  wardrobe: symbolWardrobe,
  "stairs-u": symbolStairsU,
  toilet: symbolToilet,
  sink: symbolSink,
  shower: symbolShower,
  bathtub: symbolBathtub,
  "door-opening": symbolDoorOpening,
  "door-sliding": symbolPocketDoor,
  "window-opening": symbolWindowOpening,
  "window-sliding": (ctx) => symbolSlidingOpening(ctx, "window"),
  "socket-single": symbolSocketSingle,
  "socket-double": symbolSocketDouble,
  "socket-ethernet": symbolSocketEthernet,
  "switch-light": symbolSwitchLight,
  "light-wall": symbolLightWall,
  "light-ceiling": symbolLightCeiling,
};

const CORNER_HANDLES: PlanObjectResizeHandle[] = ["nw", "ne", "sw", "se"];

function resizeHandleLocalPosition(
  handle: PlanObjectResizeHandle,
  halfW: number,
  halfD: number,
): { x: number; y: number } {
  switch (handle) {
    case "nw":
      return { x: -halfW, y: -halfD };
    case "ne":
      return { x: halfW, y: -halfD };
    case "sw":
      return { x: -halfW, y: halfD };
    case "se":
      return { x: halfW, y: halfD };
    case "n":
      return { x: 0, y: -halfD };
    case "s":
      return { x: 0, y: halfD };
    case "e":
      return { x: halfW, y: 0 };
    case "w":
      return { x: -halfW, y: 0 };
  }
}

function ObjectResizeHandleCircle({
  object,
  handle,
  planScale,
}: {
  object: PlanObject;
  handle: PlanObjectResizeHandle;
  planScale: number;
}) {
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const { x, y } = resizeHandleLocalPosition(handle, halfW, halfD);
  const inv = planScale > 0 ? 1 / planScale : 1;
  return (
    <g transform={objectTransform(object)}>
      <g transform={`translate(${x} ${y})`}>
        <g transform={`scale(${inv})`}>
          <circle
            cx={0}
            cy={0}
            r={HANDLE_RADIUS_PX}
            className="fill-primary stroke-background"
            strokeWidth={SCREEN_STROKE_PX}
            data-object-id={object.id}
            data-resize-handle={handle}
            style={{ cursor: "nwse-resize" }}
          />
        </g>
      </g>
    </g>
  );
}

function ObjectResizeHandles({
  object,
  planScale,
}: {
  object: PlanObject;
  planScale: number;
}) {
  return (
    <>
      {CORNER_HANDLES.map((handle) => (
        <ObjectResizeHandleCircle
          key={handle}
          object={object}
          handle={handle}
          planScale={planScale}
        />
      ))}
    </>
  );
}

function ObjectRotateHandle({
  object,
  planScale,
}: {
  object: PlanObject;
  planScale: number;
}) {
  const halfD = object.depthMm / 2;
  const inv = planScale > 0 ? 1 / planScale : 1;
  return (
    <g transform={objectTransform(object)}>
      <g transform={`translate(0 ${-halfD})`}>
        <g transform={`scale(${inv})`}>
          <g transform={`translate(0 ${-ROTATE_HANDLE_OFFSET_PX})`}>
            <circle
              cx={0}
              cy={0}
              r={HANDLE_RADIUS_PX}
              className="fill-primary stroke-background"
              strokeWidth={SCREEN_STROKE_PX}
              data-object-id={object.id}
              data-rotate-handle=""
              style={{ cursor: "grab" }}
            />
          </g>
        </g>
      </g>
    </g>
  );
}

function PlanObjectGraphic({
  object,
  selected,
  dashed,
  planScale,
  lifting = false,
}: {
  object: PlanObject;
  selected: boolean;
  dashed?: boolean;
  planScale: number;
  lifting?: boolean;
}) {
  const render = CATALOG_SYMBOLS[object.kind];
  return (
    <g
      transform={objectTransform(object)}
      data-object-id={object.id}
      className={
        lifting ? (selected ? "drop-shadow-md" : "opacity-45") : undefined
      }
    >
      {render({ object, selected, dashed, planScale })}
    </g>
  );
}

type PlanObjectsLayerProps = {
  objects: readonly PlanObject[];
  selectedIds: readonly string[];
  previewObject: PlanObject | null;
  rotateHandleObject: PlanObject | null;
  resizeHandleObject: PlanObject | null;
  planScale: number;
  lifting?: boolean;
};

export function PlanObjectsLayer({
  objects,
  selectedIds,
  previewObject,
  rotateHandleObject,
  resizeHandleObject,
  planScale,
  lifting = false,
}: PlanObjectsLayerProps) {
  const selectedSet = new Set(selectedIds);
  const baseObjects = objects
    .map((object, index) => ({ object, index }))
    .filter(({ object }) => !isOverlayKind(object.kind))
    .sort((a, b) => {
      const elevA = objectElevationMm(a.object);
      const elevB = objectElevationMm(b.object);
      if (elevA !== elevB) {
        return elevA - elevB;
      }
      return a.index - b.index;
    })
    .map(({ object }) => object);
  const overlayObjects = objects.filter((object) => isOverlayKind(object.kind));
  const previewIsOverlay =
    previewObject !== null && isOverlayKind(previewObject.kind);
  const previewDashedOverStack =
    previewObject !== null &&
    !previewIsOverlay &&
    objectDrawsDashedOverLowerStack(previewObject, objects);
  return (
    <g data-slot="plan-objects">
      {baseObjects.map((object) => (
        <PlanObjectGraphic
          key={object.id}
          object={object}
          selected={selectedSet.has(object.id)}
          dashed={objectDrawsDashedOverLowerStack(object, objects)}
          planScale={planScale}
          lifting={lifting}
        />
      ))}
      {previewObject !== null && !previewIsOverlay ? (
        <g aria-hidden="true">
          <PlanObjectGraphic
            object={previewObject}
            selected={false}
            dashed={previewDashedOverStack}
            planScale={planScale}
          />
        </g>
      ) : null}
      <g data-slot="plan-overlay-objects">
        {overlayObjects.map((object) => (
          <PlanObjectGraphic
            key={object.id}
            object={object}
            selected={selectedSet.has(object.id)}
            planScale={planScale}
            lifting={lifting}
          />
        ))}
        {previewObject !== null && previewIsOverlay ? (
          <g aria-hidden="true">
            <PlanObjectGraphic
              object={previewObject}
              selected={false}
              dashed
              planScale={planScale}
            />
          </g>
        ) : null}
      </g>
      {resizeHandleObject !== null &&
      catalogItem(resizeHandleObject.kind).canResize ? (
        <ObjectResizeHandles
          object={resizeHandleObject}
          planScale={planScale}
        />
      ) : null}
      {rotateHandleObject !== null &&
      catalogItem(rotateHandleObject.kind).rotationMode === "free" ? (
        <ObjectRotateHandle object={rotateHandleObject} planScale={planScale} />
      ) : null}
    </g>
  );
}
