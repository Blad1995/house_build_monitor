"use client";

import * as React from "react";
import {
  BoxSelectIcon,
  ChevronDownIcon,
  FlipHorizontal2Icon,
  HandIcon,
  LockIcon,
  MinusIcon,
  MousePointer2Icon,
  PlusIcon,
  RectangleHorizontalIcon,
  RotateCwIcon,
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
import { type PlanCatalogKind } from "@/lib/plan-drawing";

export type PlanToolId = "pan" | "select" | "wall" | "room" | "delete";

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
  placeKind?: PlanCatalogKind | null;
  onPlaceKindChange?: (kind: PlanCatalogKind) => void;
  onRotateSelection?: () => void;
  onCycleFlip?: () => void;
  canRotateSelection?: boolean;
  canCycleFlip?: boolean;
  onOpen3d?: () => void;
};

const CATALOG_MENU_CATEGORIES: {
  category: PlanCatalogItem["category"];
  label: string;
  kindOrder: readonly PlanCatalogKind[];
}[] = [
  {
    category: "kitchen",
    label: "Kitchen",
    kindOrder: [
      "cupboard",
      "cupboard-overhead",
      "cupboard-tall",
      "stove-induction",
      "fridge-60",
      "fridge-90",
      "fridge",
      "dishwasher",
      "oven",
      "microwave",
    ],
  },
  {
    category: "bedroom",
    label: "Bedroom",
    kindOrder: ["bed", "bed-double", "night-stand", "wardrobe"],
  },
  {
    category: "children",
    label: "Children",
    kindOrder: [
      "bed-child",
      "bunk-bed",
      "table-child",
      "chair-child",
      "desk-child",
      "toy-chest",
    ],
  },
  {
    category: "office",
    label: "Office",
    kindOrder: ["table", "office-chair", "chair", "bookshelf"],
  },
  {
    category: "living-room",
    label: "Living room",
    kindOrder: [
      "couch",
      "couch-loveseat",
      "couch-corner",
      "coffee-table",
      "tv-stand",
      "tv-on-stand",
      "tv-wall",
      "plant",
    ],
  },
  {
    category: "bathroom",
    label: "Bathroom",
    kindOrder: ["toilet", "sink", "shower", "bathtub"],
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
  {
    category: "electrical",
    label: "Electrical",
    kindOrder: [
      "socket-single",
      "socket-double",
      "socket-ethernet",
      "switch-light",
      "light-wall",
      "light-ceiling",
    ],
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
  placeKind = null,
  onPlaceKindChange,
  onRotateSelection,
  onCycleFlip,
  canRotateSelection = false,
  canCycleFlip = false,
  onOpen3d,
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
          <ToggleGroupItem value="room" aria-label="Room (O)">
            <BoxSelectIcon />
            Room
            <ShortcutKey>O</ShortcutKey>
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
                disabled={!canCycleFlip}
                onClick={() => {
                  onCycleFlip?.();
                }}
                aria-label="Flip (F)"
              />
            }
          >
            <FlipHorizontal2Icon />
            Flip
            <ShortcutKey>F</ShortcutKey>
          </TooltipTrigger>
          <TooltipContent>
            Cycle opening side and hand, flip socket wall side, or mirror
            U-shaped stairs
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
            Keep walls at a right angle when drawing or moving endpoints.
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

        <ZoomControls
          onZoomIn={onZoomIn}
          onZoomOut={onZoomOut}
          onResetView={onResetView}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            onOpen3d?.();
          }}
        >
          View 3D
        </Button>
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
