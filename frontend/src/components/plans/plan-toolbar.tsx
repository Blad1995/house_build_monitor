"use client";

import * as React from "react";
import {
  CircleIcon,
  HandIcon,
  MinusIcon,
  MousePointer2Icon,
  PlusIcon,
  RectangleHorizontalIcon,
  SquareIcon,
  Trash2Icon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { HOUSE } from "@/content/house";
import { WALL_THICKNESS_OPTIONS_MM } from "@/lib/plan-drawing";

export type PlanToolId =
  | "pan"
  | "select"
  | "wall"
  | "line"
  | "rectangle"
  | "ellipse"
  | "delete";

type PlanToolbarProps = {
  activeTool: PlanToolId;
  onActiveToolChange: (tool: PlanToolId) => void;
  floorId: string;
  onFloorChange: (floorId: string) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  onDeleteSelected?: () => void;
  hasSelection?: boolean;
  wallThicknessMm: number;
  onWallThicknessChange: (thicknessMm: number) => void;
};

export function PlanToolbar({
  activeTool,
  onActiveToolChange,
  floorId,
  onFloorChange,
  onZoomIn,
  onZoomOut,
  onResetView,
  onDeleteSelected,
  hasSelection = false,
  wallThicknessMm,
  onWallThicknessChange,
}: PlanToolbarProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          variant="outline"
          size="sm"
          value={[activeTool]}
          onValueChange={(values) => {
            const next = values.at(-1) as PlanToolId | undefined;
            if (next !== undefined) {
              onActiveToolChange(next);
            }
          }}
          aria-label="Drawing tools"
        >
          <ToggleGroupItem value="pan" aria-label="Pan">
            <HandIcon />
            Pan
          </ToggleGroupItem>
          <ToggleGroupItem value="select" aria-label="Select">
            <MousePointer2Icon />
            Select
          </ToggleGroupItem>
          <ToggleGroupItem value="wall" aria-label="Draw wall">
            <RectangleHorizontalIcon />
            Wall
          </ToggleGroupItem>
          <ToggleGroupItem value="line" aria-label="Draw line">
            <MinusIcon />
            Line
          </ToggleGroupItem>
          <ToggleGroupItem value="rectangle" aria-label="Draw rectangle">
            <SquareIcon />
            Rectangle
          </ToggleGroupItem>
          <ToggleGroupItem value="ellipse" aria-label="Draw ellipse">
            <CircleIcon />
            Ellipse
          </ToggleGroupItem>
          <ToggleGroupItem value="delete" aria-label="Delete">
            <Trash2Icon />
            Delete
          </ToggleGroupItem>
        </ToggleGroup>

        <Separator orientation="vertical" className="hidden h-6 sm:block" />

        <div className="flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={!hasSelection || onDeleteSelected === undefined}
                  onClick={onDeleteSelected}
                />
              }
            >
              <Trash2Icon />
            </TooltipTrigger>
            <TooltipContent>Remove selected shape</TooltipContent>
          </Tooltip>
        </div>

        <Separator orientation="vertical" className="hidden h-6 sm:block" />

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Thickness</span>
          <ToggleGroup
            variant="outline"
            size="sm"
            value={[String(wallThicknessMm)]}
            onValueChange={(values) => {
              const next = values.at(-1);
              if (next === undefined) {
                return;
              }
              const thicknessMm = Number(next);
              if (Number.isFinite(thicknessMm)) {
                onWallThicknessChange(thicknessMm);
              }
            }}
            aria-label="Wall thickness"
          >
            {WALL_THICKNESS_OPTIONS_MM.map((thicknessMm) => (
              <ToggleGroupItem
                key={thicknessMm}
                value={String(thicknessMm)}
                aria-label={`${thicknessMm} millimetres`}
              >
                {thicknessMm}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Input
            type="number"
            inputMode="decimal"
            min={1}
            step={1}
            aria-label="Custom wall thickness in millimetres"
            className="h-7 w-20"
            placeholder="Custom"
            value={
              WALL_THICKNESS_OPTIONS_MM.some(
                (option) => option === wallThicknessMm,
              )
                ? ""
                : String(wallThicknessMm)
            }
            onChange={(event) => {
              const thicknessMm = Number(event.target.value);
              if (Number.isFinite(thicknessMm) && thicknessMm > 0) {
                onWallThicknessChange(thicknessMm);
              }
            }}
          />
        </div>

        <Separator orientation="vertical" className="hidden h-6 sm:block" />

        <ZoomControls
          onZoomIn={onZoomIn}
          onZoomOut={onZoomOut}
          onResetView={onResetView}
        />
      </div>

      <ToggleGroup
        variant="outline"
        size="sm"
        value={[floorId]}
        onValueChange={(values) => {
          const next = values.at(-1);
          if (next !== undefined) {
            onFloorChange(next);
          }
        }}
        aria-label="Floor"
      >
        {HOUSE.floors.map((floor) => (
          <ToggleGroupItem key={floor.id} value={floor.id}>
            {floor.name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

function ZoomControls({
  onZoomIn,
  onZoomOut,
  onResetView,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
}) {
  return (
    <div className="flex items-center gap-0.5">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onZoomOut}
            />
          }
        >
          <MinusIcon />
        </TooltipTrigger>
        <TooltipContent>Zoom out</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onZoomIn}
            />
          }
        >
          <PlusIcon />
        </TooltipTrigger>
        <TooltipContent>Zoom in</TooltipContent>
      </Tooltip>
      <Button type="button" variant="ghost" size="sm" onClick={onResetView}>
        Reset view
      </Button>
    </div>
  );
}
