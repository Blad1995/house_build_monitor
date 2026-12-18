"use client";

import * as React from "react";
import {
  ChevronDownIcon,
  CircleIcon,
  FlipHorizontal2Icon,
  HandIcon,
  LockIcon,
  MinusIcon,
  MousePointer2Icon,
  PlusIcon,
  RectangleHorizontalIcon,
  RotateCwIcon,
  SquareIcon,
  Trash2Icon,
  UnlockIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { HOUSE } from "@/content/house";
import { catalogItem, type PlanCatalogItem } from "@/lib/plan-catalog";
import {
  WALL_THICKNESS_OPTIONS_MM,
  type PlanCatalogKind,
} from "@/lib/plan-drawing";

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
  hasSelection?: boolean;
  selectedLocked?: boolean;
  onToggleLock?: () => void;
  rightAngle?: boolean;
  onRightAngleChange?: (enabled: boolean) => void;
  wallThicknessMm: number;
  onWallThicknessChange: (thicknessMm: number) => void;
  placeKind?: PlanCatalogKind | null;
  onPlaceKindChange?: (kind: PlanCatalogKind) => void;
  onRotateSelection?: () => void;
  onFlipFacing?: () => void;
  onFlipHand?: () => void;
  canRotateSelection?: boolean;
  canFlipSelection?: boolean;
  canFlipHandSelection?: boolean;
};

const CATALOG_MENU_CATEGORIES: {
  category: PlanCatalogItem["category"];
  label: string;
  kindOrder: readonly PlanCatalogKind[];
}[] = [
  {
    category: "furniture",
    label: "Furniture",
    kindOrder: ["table", "chair"],
  },
  {
    category: "openings",
    label: "Openings",
    kindOrder: [
      "door-opening",
      "door-sliding",
      "window-opening",
      "window-sliding",
    ],
  },
  {
    category: "stairs",
    label: "Stairs",
    kindOrder: ["stairs-u"],
  },
];

export function PlanToolbar({
  activeTool,
  onActiveToolChange,
  floorId,
  onFloorChange,
  onZoomIn,
  onZoomOut,
  onResetView,
  hasSelection = false,
  selectedLocked = false,
  onToggleLock,
  rightAngle = false,
  onRightAngleChange,
  wallThicknessMm,
  onWallThicknessChange,
  placeKind = null,
  onPlaceKindChange,
  onRotateSelection,
  onFlipFacing,
  onFlipHand,
  canRotateSelection = false,
  canFlipSelection = false,
  canFlipHandSelection = false,
}: PlanToolbarProps) {
  const homeItemsLabel =
    placeKind !== null && placeKind !== undefined
      ? catalogItem(placeKind).label
      : "Home items";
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
          <ToggleGroupItem value="pan" aria-label="Pan (P)">
            <HandIcon />
            Pan
            <ShortcutKey>P</ShortcutKey>
          </ToggleGroupItem>
          <ToggleGroupItem value="select" aria-label="Select (S)">
            <MousePointer2Icon />
            Select
            <ShortcutKey>S</ShortcutKey>
          </ToggleGroupItem>
          <ToggleGroupItem value="wall" aria-label="Draw wall (W)">
            <RectangleHorizontalIcon />
            Wall
            <ShortcutKey>W</ShortcutKey>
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

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-w-32 max-w-48 justify-between gap-2"
              >
                <span className="truncate">{homeItemsLabel}</span>
                <ChevronDownIcon data-icon="inline-end" className="shrink-0" />
              </Button>
            }
          />
          <DropdownMenuContent className="w-52" align="start">
            {CATALOG_MENU_CATEGORIES.map((group) => (
              <DropdownMenuSub key={group.category}>
                <DropdownMenuSubTrigger openOnHover={false}>
                  {group.label}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {group.kindOrder.map((kind) => {
                    const item = catalogItem(kind);
                    return (
                      <DropdownMenuItem
                        key={kind}
                        onClick={() => {
                          onPlaceKindChange?.(kind);
                        }}
                      >
                        {item.label}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canRotateSelection}
                onClick={() => {
                  onRotateSelection?.();
                }}
                aria-label="Rotate selection 90 degrees"
              />
            }
          >
            <RotateCwIcon />
            Rotate
          </TooltipTrigger>
          <TooltipContent>
            Rotate furniture and stairs in 90° steps
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canFlipSelection}
                onClick={() => {
                  onFlipFacing?.();
                }}
                aria-label="Flip opening to other side of wall"
              />
            }
          >
            <FlipHorizontal2Icon />
            Flip side
          </TooltipTrigger>
          <TooltipContent>
            Flip which side of the wall the opening uses
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canFlipHandSelection}
                onClick={() => {
                  onFlipHand?.();
                }}
                aria-label="Flip opening hand or mirror stairs"
              />
            }
          >
            <FlipHorizontal2Icon className="scale-x-[-1]" />
            Flip hand
          </TooltipTrigger>
          <TooltipContent>
            Flip hinge or slide hand for openings; mirror U-shaped stairs
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <label className="flex h-7 cursor-pointer items-center gap-1.5 text-[0.8rem] font-medium" />
            }
          >
            <Checkbox
              checked={rightAngle}
              onCheckedChange={(checked) => {
                onRightAngleChange?.(checked === true);
              }}
            />
            Right angle
          </TooltipTrigger>
          <TooltipContent>
            Keep walls and lines at a right angle. Rectangles become squares and
            ellipses become circles.
          </TooltipContent>
        </Tooltip>

        <Separator orientation="vertical" className="hidden h-6 sm:block" />

        <Tooltip>
          <TooltipTrigger
            render={
              <Toggle
                type="button"
                variant="outline"
                size="sm"
                pressed={selectedLocked}
                disabled={!hasSelection || onToggleLock === undefined}
                onPressedChange={() => {
                  onToggleLock?.();
                }}
                aria-label={
                  selectedLocked
                    ? "Unlock selected shape"
                    : "Lock selected shape"
                }
              />
            }
          >
            {selectedLocked ? <UnlockIcon /> : <LockIcon />}
            {selectedLocked ? "Unlock" : "Lock"}
          </TooltipTrigger>
          <TooltipContent>
            {selectedLocked
              ? "Unlock so the shape can move again"
              : "Lock so the shape cannot move"}
          </TooltipContent>
        </Tooltip>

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

function ShortcutKey({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="ml-0.5 rounded border border-current/20 px-1 font-sans text-[0.65rem] font-medium leading-none opacity-70">
      {children}
    </kbd>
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
