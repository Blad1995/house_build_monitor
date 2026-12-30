import {
  closestPointOnSegment,
  DEFAULT_SOCKET_HEIGHT_MM,
  DEFAULT_SWITCH_HEIGHT_MM,
  DEFAULT_WALL_HEIGHT_MM,
  DEFAULT_WALL_LIGHT_HEIGHT_MM,
  DEFAULT_WINDOW_SILL_MM,
  DEFAULT_WALL_THICKNESS_MM,
  distancePointToSegment,
  MAX_SOCKET_HEIGHT_MM,
  MIN_OBJECT_SIZE_MM,
  MIN_SOCKET_HEIGHT_MM,
  normalizeRotationDeg,
  snapRadiusMm,
  snapWorldPoint,
  type PlanCatalogKind,
  type PlanFacing,
  type PlanHand,
  type PlanLine,
  type PlanObject,
  type PlanPlacement,
} from "@/lib/plan-drawing";

export type PlanRotationMode = "free" | "quarter" | "wall";
export type PlanFlipMode = "opening" | "mirror" | "facing" | "none";

export type PlanCatalogItem = {
  kind: PlanCatalogKind;
  label: string;
  category:
    | "kitchen"
    | "bedroom"
    | "children"
    | "office"
    | "living-room"
    | "bathroom"
    | "openings"
    | "stairs"
    | "electrical";
  placement: PlanPlacement;
  defaultWidthMm: number;
  defaultDepthMm: number;
  defaultBodyHeightMm: number;
  canRotate: boolean;
  canFlip: boolean;
  rotationMode: PlanRotationMode;
  flipMode: PlanFlipMode;
  canResize: boolean;
  canResizeDepth: boolean;
  selectAfterPlace: boolean;
  /** Wall items usually take the wall thickness; sockets keep a schematic depth. */
  matchWallThickness?: boolean;
  /** Draw and hit-test above furniture so small wall fixtures stay visible. */
  overlay?: boolean;
  canSetHeight?: boolean;
  defaultHeightMm?: number;
};

export const CATALOG_ITEMS: readonly PlanCatalogItem[] = [
  {
    kind: "cupboard",
    label: "Cupboard",
    category: "kitchen",
    placement: "free",
    defaultWidthMm: 600,
    defaultDepthMm: 600,
    defaultBodyHeightMm: 900,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "cupboard-overhead",
    label: "Overhead cupboard",
    category: "kitchen",
    placement: "wall",
    defaultWidthMm: 600,
    defaultDepthMm: 350,
    defaultBodyHeightMm: 720,
    canRotate: false,
    canFlip: true,
    rotationMode: "wall",
    flipMode: "facing",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
    matchWallThickness: false,
    defaultHeightMm: 1400,
  },
  {
    kind: "cupboard-tall",
    label: "Tall cupboard",
    category: "kitchen",
    placement: "free",
    defaultWidthMm: 600,
    defaultDepthMm: 600,
    defaultBodyHeightMm: DEFAULT_WALL_HEIGHT_MM,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "stove-induction",
    label: "Induction stove",
    category: "kitchen",
    placement: "free",
    defaultWidthMm: 600,
    defaultDepthMm: 600,
    defaultBodyHeightMm: 900,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "fridge",
    label: "Fridge (American)",
    category: "kitchen",
    placement: "free",
    defaultWidthMm: 910,
    defaultDepthMm: 750,
    defaultBodyHeightMm: 1800,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "fridge-60",
    label: "Fridge 60 cm (double door)",
    category: "kitchen",
    placement: "free",
    defaultWidthMm: 600,
    defaultDepthMm: 600,
    defaultBodyHeightMm: 1850,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "fridge-90",
    label: "Fridge 90 cm (double door)",
    category: "kitchen",
    placement: "free",
    defaultWidthMm: 900,
    defaultDepthMm: 600,
    defaultBodyHeightMm: 1850,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "dishwasher",
    label: "Dishwasher",
    category: "kitchen",
    placement: "free",
    defaultWidthMm: 600,
    defaultDepthMm: 600,
    defaultBodyHeightMm: 850,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "oven",
    label: "Oven",
    category: "kitchen",
    placement: "free",
    defaultWidthMm: 600,
    defaultDepthMm: 600,
    defaultBodyHeightMm: 720,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "microwave",
    label: "Microwave",
    category: "kitchen",
    placement: "free",
    defaultWidthMm: 500,
    defaultDepthMm: 400,
    defaultBodyHeightMm: 380,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
    defaultHeightMm: 900,
  },
  {
    kind: "bed",
    label: "Bed",
    category: "bedroom",
    placement: "free",
    defaultWidthMm: 900,
    defaultDepthMm: 2000,
    defaultBodyHeightMm: 550,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "bed-double",
    label: "Double bed",
    category: "bedroom",
    placement: "free",
    defaultWidthMm: 1800,
    defaultDepthMm: 2000,
    defaultBodyHeightMm: 550,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "bed-child",
    label: "Children's bed",
    category: "children",
    placement: "free",
    defaultWidthMm: 800,
    defaultDepthMm: 1600,
    defaultBodyHeightMm: 500,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "bunk-bed",
    label: "Bunk bed",
    category: "children",
    placement: "free",
    defaultWidthMm: 900,
    defaultDepthMm: 2000,
    defaultBodyHeightMm: 1650,
    canRotate: true,
    canFlip: true,
    rotationMode: "free",
    flipMode: "facing",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "table-child",
    label: "Children's table",
    category: "children",
    placement: "free",
    defaultWidthMm: 800,
    defaultDepthMm: 800,
    defaultBodyHeightMm: 550,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "chair-child",
    label: "Children's chair",
    category: "children",
    placement: "free",
    defaultWidthMm: 340,
    defaultDepthMm: 380,
    defaultBodyHeightMm: 680,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: false,
  },
  {
    kind: "desk-child",
    label: "Children's desk",
    category: "children",
    placement: "free",
    defaultWidthMm: 1100,
    defaultDepthMm: 550,
    defaultBodyHeightMm: 720,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "toy-chest",
    label: "Toy chest",
    category: "children",
    placement: "free",
    defaultWidthMm: 800,
    defaultDepthMm: 450,
    defaultBodyHeightMm: 450,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "night-stand",
    label: "Night stand",
    category: "bedroom",
    placement: "free",
    defaultWidthMm: 450,
    defaultDepthMm: 400,
    defaultBodyHeightMm: 550,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "wardrobe",
    label: "Wardrobe",
    category: "bedroom",
    placement: "free",
    defaultWidthMm: 1800,
    defaultDepthMm: 600,
    defaultBodyHeightMm: 2000,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "table",
    label: "Table",
    category: "office",
    placement: "free",
    defaultWidthMm: 1400,
    defaultDepthMm: 800,
    defaultBodyHeightMm: 750,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "office-chair",
    label: "PC chair",
    category: "office",
    placement: "free",
    defaultWidthMm: 600,
    defaultDepthMm: 600,
    defaultBodyHeightMm: 1100,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: false,
  },
  {
    kind: "chair",
    label: "Chair",
    category: "office",
    placement: "free",
    defaultWidthMm: 450,
    defaultDepthMm: 500,
    defaultBodyHeightMm: 850,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: false,
  },
  {
    kind: "bookshelf",
    label: "Bookshelf",
    category: "office",
    placement: "free",
    defaultWidthMm: 1000,
    defaultDepthMm: 350,
    defaultBodyHeightMm: 1800,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "couch",
    label: "Couch",
    category: "living-room",
    placement: "free",
    defaultWidthMm: 2000,
    defaultDepthMm: 900,
    defaultBodyHeightMm: 850,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "couch-loveseat",
    label: "Loveseat",
    category: "living-room",
    placement: "free",
    defaultWidthMm: 1600,
    defaultDepthMm: 900,
    defaultBodyHeightMm: 850,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "couch-corner",
    label: "Corner couch",
    category: "living-room",
    placement: "free",
    defaultWidthMm: 2400,
    defaultDepthMm: 2400,
    defaultBodyHeightMm: 850,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "coffee-table",
    label: "Coffee table",
    category: "living-room",
    placement: "free",
    defaultWidthMm: 1100,
    defaultDepthMm: 600,
    defaultBodyHeightMm: 450,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "tv-stand",
    label: "TV stand",
    category: "living-room",
    placement: "free",
    defaultWidthMm: 1600,
    defaultDepthMm: 450,
    defaultBodyHeightMm: 500,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "tv-on-stand",
    label: "TV (on stand)",
    category: "living-room",
    placement: "free",
    defaultWidthMm: 1400,
    defaultDepthMm: 350,
    defaultBodyHeightMm: 700,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "tv-wall",
    label: "TV (wall)",
    category: "living-room",
    placement: "free",
    defaultWidthMm: 1400,
    defaultDepthMm: 120,
    defaultBodyHeightMm: 700,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "plant",
    label: "Plant",
    category: "living-room",
    placement: "free",
    defaultWidthMm: 400,
    defaultDepthMm: 400,
    defaultBodyHeightMm: 900,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: false,
  },
  {
    kind: "stairs-u",
    label: "U-shaped stairs",
    category: "stairs",
    placement: "free",
    defaultWidthMm: 1800,
    defaultDepthMm: 2400,
    defaultBodyHeightMm: 2500,
    canRotate: true,
    canFlip: true,
    rotationMode: "quarter",
    flipMode: "mirror",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "toilet",
    label: "Toilet",
    category: "bathroom",
    placement: "free",
    defaultWidthMm: 400,
    defaultDepthMm: 700,
    defaultBodyHeightMm: 400,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "sink",
    label: "Sink",
    category: "bathroom",
    placement: "free",
    defaultWidthMm: 550,
    defaultDepthMm: 450,
    defaultBodyHeightMm: 850,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "shower",
    label: "Shower",
    category: "bathroom",
    placement: "free",
    defaultWidthMm: 900,
    defaultDepthMm: 900,
    defaultBodyHeightMm: 2000,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "bathtub",
    label: "Bathtub",
    category: "bathroom",
    placement: "free",
    defaultWidthMm: 1700,
    defaultDepthMm: 750,
    defaultBodyHeightMm: 550,
    canRotate: true,
    canFlip: false,
    rotationMode: "free",
    flipMode: "none",
    canResize: true,
    canResizeDepth: true,
    selectAfterPlace: true,
  },
  {
    kind: "door-opening",
    label: "Opening door",
    category: "openings",
    placement: "wall",
    defaultWidthMm: 900,
    defaultDepthMm: DEFAULT_WALL_THICKNESS_MM,
    defaultBodyHeightMm: 2100,
    canRotate: false,
    canFlip: true,
    rotationMode: "wall",
    flipMode: "opening",
    canResize: true,
    canResizeDepth: false,
    selectAfterPlace: true,
  },
  {
    kind: "door-sliding",
    label: "Pocket door",
    category: "openings",
    placement: "wall",
    defaultWidthMm: 1800,
    defaultDepthMm: DEFAULT_WALL_THICKNESS_MM,
    defaultBodyHeightMm: 2100,
    canRotate: false,
    canFlip: true,
    rotationMode: "wall",
    flipMode: "opening",
    canResize: true,
    canResizeDepth: false,
    selectAfterPlace: true,
  },
  {
    kind: "window-opening",
    label: "Opening window",
    category: "openings",
    placement: "wall",
    defaultWidthMm: 1200,
    defaultDepthMm: DEFAULT_WALL_THICKNESS_MM,
    defaultBodyHeightMm: 1200,
    canRotate: false,
    canFlip: true,
    rotationMode: "wall",
    flipMode: "opening",
    canResize: true,
    canResizeDepth: false,
    selectAfterPlace: true,
  },
  {
    kind: "window-sliding",
    label: "Sliding window",
    category: "openings",
    placement: "wall",
    defaultWidthMm: 1500,
    defaultDepthMm: DEFAULT_WALL_THICKNESS_MM,
    defaultBodyHeightMm: 1200,
    canRotate: false,
    canFlip: true,
    rotationMode: "wall",
    flipMode: "opening",
    canResize: true,
    canResizeDepth: false,
    selectAfterPlace: true,
  },
  {
    kind: "socket-single",
    label: "Single socket",
    category: "electrical",
    placement: "wall",
    defaultWidthMm: 180,
    defaultDepthMm: 90,
    defaultBodyHeightMm: 90,
    canRotate: false,
    canFlip: true,
    rotationMode: "wall",
    flipMode: "facing",
    canResize: false,
    canResizeDepth: false,
    selectAfterPlace: true,
    matchWallThickness: false,
    overlay: true,
    canSetHeight: true,
    defaultHeightMm: DEFAULT_SOCKET_HEIGHT_MM,
  },
  {
    kind: "socket-double",
    label: "Double socket",
    category: "electrical",
    placement: "wall",
    defaultWidthMm: 280,
    defaultDepthMm: 90,
    defaultBodyHeightMm: 90,
    canRotate: false,
    canFlip: true,
    rotationMode: "wall",
    flipMode: "facing",
    canResize: false,
    canResizeDepth: false,
    selectAfterPlace: true,
    matchWallThickness: false,
    overlay: true,
    canSetHeight: true,
    defaultHeightMm: DEFAULT_SOCKET_HEIGHT_MM,
  },
  {
    kind: "socket-ethernet",
    label: "Ethernet socket",
    category: "electrical",
    placement: "wall",
    defaultWidthMm: 180,
    defaultDepthMm: 90,
    defaultBodyHeightMm: 90,
    canRotate: false,
    canFlip: true,
    rotationMode: "wall",
    flipMode: "facing",
    canResize: false,
    canResizeDepth: false,
    selectAfterPlace: true,
    matchWallThickness: false,
    overlay: true,
    canSetHeight: true,
    defaultHeightMm: DEFAULT_SOCKET_HEIGHT_MM,
  },
  {
    kind: "switch-light",
    label: "Light switch",
    category: "electrical",
    placement: "wall",
    defaultWidthMm: 180,
    defaultDepthMm: 90,
    defaultBodyHeightMm: 90,
    canRotate: false,
    canFlip: true,
    rotationMode: "wall",
    flipMode: "facing",
    canResize: false,
    canResizeDepth: false,
    selectAfterPlace: true,
    matchWallThickness: false,
    overlay: true,
    canSetHeight: true,
    defaultHeightMm: DEFAULT_SWITCH_HEIGHT_MM,
  },
  {
    kind: "light-wall",
    label: "Wall light",
    category: "electrical",
    placement: "wall",
    defaultWidthMm: 240,
    defaultDepthMm: 160,
    defaultBodyHeightMm: 200,
    canRotate: false,
    canFlip: true,
    rotationMode: "wall",
    flipMode: "facing",
    canResize: false,
    canResizeDepth: false,
    selectAfterPlace: true,
    matchWallThickness: false,
    overlay: true,
    canSetHeight: true,
    defaultHeightMm: DEFAULT_WALL_LIGHT_HEIGHT_MM,
  },
  {
    kind: "light-ceiling",
    label: "Ceiling light",
    category: "electrical",
    placement: "free",
    defaultWidthMm: 280,
    defaultDepthMm: 280,
    defaultBodyHeightMm: 150,
    canRotate: false,
    canFlip: false,
    rotationMode: "quarter",
    flipMode: "none",
    canResize: false,
    canResizeDepth: false,
    selectAfterPlace: true,
    overlay: true,
  },
];

/** Return registry metadata for a catalog kind. */
export function catalogItem(kind: PlanCatalogKind): PlanCatalogItem {
  const item = CATALOG_ITEMS.find((entry) => entry.kind === kind);
  if (item === undefined) {
    throw new Error(`Unknown catalog kind: ${kind}`);
  }
  return item;
}

/** True when the kind snaps to a wall (openings, overhead cupboards, etc.). */
export function isOpeningKind(kind: PlanCatalogKind): boolean {
  return catalogItem(kind).placement === "wall";
}

/** True when wall snap should keep the catalog depth instead of wall thickness. */
export function wallSnapKeepsCatalogSize(kind: PlanCatalogKind): boolean {
  return catalogItem(kind).matchWallThickness === false;
}

/** True when a wall item sits on the wall face and keeps catalog depth (not in-wall). */
export function sitsOnWallFace(kind: PlanCatalogKind): boolean {
  return wallSnapKeepsCatalogSize(kind);
}

const CUPBOARD_STACK_KINDS: ReadonlySet<PlanCatalogKind> = new Set([
  "cupboard",
  "cupboard-overhead",
  "cupboard-tall",
]);

const STACKABLE_APPLIANCE_KINDS: ReadonlySet<PlanCatalogKind> = new Set([
  "oven",
  "microwave",
]);

/** Worktop height of a base cupboard, in millimetres. */
export const BASE_CUPBOARD_WORKTOP_MM = 900;
/** Built-in oven bottom inside a tall cupboard, in millimetres. */
export const BUILT_IN_OVEN_BOTTOM_MM = 720;
/** Microwave bottom inside an overhead or tall cupboard, in millimetres. */
export const MICROWAVE_CUPBOARD_BOTTOM_MM = 1400;

/** True when the kind is a cupboard that appliances can stack into. */
export function isCupboardStackHost(kind: PlanCatalogKind): boolean {
  return CUPBOARD_STACK_KINDS.has(kind);
}

/** True when the kind sits in or on a cupboard at a stacked elevation. */
export function isStackableApplianceKind(kind: PlanCatalogKind): boolean {
  return STACKABLE_APPLIANCE_KINDS.has(kind);
}

function overlappingCupboardHost(
  candidate: PlanObject,
  objects: readonly PlanObject[],
): PlanObject | null {
  const candidateBounds = objectBounds(candidate);
  let host: PlanObject | null = null;
  let hostRank = -1;
  for (const other of objects) {
    if (other.id === candidate.id || !isCupboardStackHost(other.kind)) {
      continue;
    }
    if (!boundsOverlap(objectBounds(other), candidateBounds)) {
      continue;
    }
    const rank =
      other.kind === "cupboard-tall"
        ? 3
        : other.kind === "cupboard-overhead"
          ? 2
          : 1;
    if (rank > hostRank) {
      host = other;
      hostRank = rank;
    }
  }
  return host;
}

/**
 * Elevation for an oven or microwave, snapping into overlapping cupboards.
 *
 * Tall cupboard: oven at 720 mm, microwave at 1400 mm. Overhead: microwave at
 * 1400 mm. Base cupboard: microwave on the worktop, oven on the floor.
 */
export function stackedApplianceElevationMm(
  object: PlanObject,
  objects: readonly PlanObject[],
): number {
  const fallback = catalogItem(object.kind).defaultHeightMm ?? 0;
  if (!isStackableApplianceKind(object.kind)) {
    return fallback;
  }
  const host = overlappingCupboardHost(object, objects);
  if (host === null) {
    return fallback;
  }
  if (object.kind === "oven") {
    return host.kind === "cupboard-tall" ? BUILT_IN_OVEN_BOTTOM_MM : 0;
  }
  if (host.kind === "cupboard-overhead" || host.kind === "cupboard-tall") {
    return MICROWAVE_CUPBOARD_BOTTOM_MM;
  }
  return BASE_CUPBOARD_WORKTOP_MM;
}

/** Copy of an object with cupboard-stack elevation applied when it is stackable. */
export function withStackedApplianceElevation(
  object: PlanObject,
  objects: readonly PlanObject[],
): PlanObject {
  if (!isStackableApplianceKind(object.kind)) {
    return object;
  }
  return {
    ...object,
    heightMm: stackedApplianceElevationMm(object, objects),
  };
}

/** True when the object is drawn and hit-tested above other plan items. */
export function isOverlayKind(kind: PlanCatalogKind): boolean {
  return catalogItem(kind).overlay === true;
}

/** True when the kind stores a wall height shown on hover. */
export function canSetObjectHeight(kind: PlanCatalogKind): boolean {
  return catalogItem(kind).canSetHeight === true;
}

/** Clamp a socket height into the allowed millimetre range. */
export function clampSocketHeightMm(heightMm: number): number {
  return Math.min(
    MAX_SOCKET_HEIGHT_MM,
    Math.max(MIN_SOCKET_HEIGHT_MM, Math.round(heightMm)),
  );
}

/** Height shown for a socket, falling back to the catalog default. */
export function objectHeightMm(object: PlanObject): number {
  const item = catalogItem(object.kind);
  if (object.heightMm !== undefined && Number.isFinite(object.heightMm)) {
    return clampSocketHeightMm(object.heightMm);
  }
  return item.defaultHeightMm ?? DEFAULT_SOCKET_HEIGHT_MM;
}

/** Elevation of the object bottom above the finished floor, in millimetres. */
export function objectElevationMm(object: PlanObject): number {
  const item = catalogItem(object.kind);
  if (object.heightMm !== undefined && Number.isFinite(object.heightMm)) {
    return object.heightMm;
  }
  return item.defaultHeightMm ?? 0;
}

/** Catalog body height for 3D extrusion, in millimetres. */
export function objectBodyHeightMm(object: PlanObject): number {
  return catalogItem(object.kind).defaultBodyHeightMm;
}

/** Bottom elevation for a 3D box, in millimetres (sill / ceiling-hang rules apply). */
export function object3dBottomMm(object: PlanObject): number {
  const item = catalogItem(object.kind);
  const hasStored =
    object.heightMm !== undefined && Number.isFinite(object.heightMm);
  if (object.kind === "light-ceiling" && !hasStored) {
    return DEFAULT_WALL_HEIGHT_MM - item.defaultBodyHeightMm;
  }
  if (
    (object.kind === "window-opening" || object.kind === "window-sliding") &&
    !hasStored
  ) {
    return DEFAULT_WINDOW_SILL_MM;
  }
  return objectElevationMm(object);
}

/** Place a new catalog object at a world centre with registry default size. */
export function createPlanObject(
  kind: PlanCatalogKind,
  x: number,
  y: number,
): PlanObject {
  const item = catalogItem(kind);
  return {
    id: crypto.randomUUID(),
    kind,
    x,
    y,
    widthMm: item.defaultWidthMm,
    depthMm: item.defaultDepthMm,
    rotationDeg: 0,
    facing: 1,
    hand: "left",
    heightMm: item.defaultHeightMm,
  };
}

function snapSizeToGrid(sizeMm: number, gridMm: number): number {
  return Math.round(sizeMm / gridMm) * gridMm;
}

function clampObjectSizeMm(sizeMm: number): number {
  return Math.max(MIN_OBJECT_SIZE_MM, sizeMm);
}

function rotationForCatalog(
  item: PlanCatalogItem,
  rotationDeg: number,
): number | null {
  if (item.rotationMode === "free") {
    return normalizeRotationDeg(rotationDeg);
  }
  if (item.rotationMode === "quarter") {
    const quarterSteps = Math.round(rotationDeg / 90);
    return normalizeRotationDeg(quarterSteps * 90);
  }
  return null;
}

/** Snap step for free rotation while Shift is held on the rotate handle. */
export const FREE_ROTATION_HANDLE_SNAP_DEG = 15;

/**
 * Clockwise SVG rotation that aims local −Y at the pointer from the centre.
 *
 * After `rotate(θ)`, local −Y maps to world `(sin θ, −cos θ)`; solve θ = atan2(dx, −dy).
 */
export function rotationDegFromCenterToPoint(
  centerX: number,
  centerY: number,
  worldX: number,
  worldY: number,
  options?: { snapDeg?: number },
): number {
  const dx = worldX - centerX;
  const dy = worldY - centerY;
  if (dx === 0 && dy === 0) {
    return 0;
  }
  let rotationDeg = Math.atan2(dx, -dy) * (180 / Math.PI);
  rotationDeg = normalizeRotationDeg(rotationDeg);
  const snapDeg = options?.snapDeg;
  if (snapDeg !== undefined && snapDeg > 0) {
    rotationDeg = normalizeRotationDeg(
      Math.round(rotationDeg / snapDeg) * snapDeg,
    );
  }
  return rotationDeg;
}

/**
 * Set a catalog object's rotation when its kind allows free or 90° snapping.
 */
export function setObjectRotation(
  object: PlanObject,
  rotationDeg: number,
): PlanObject {
  if (!Number.isFinite(rotationDeg)) {
    return object;
  }
  const item = catalogItem(object.kind);
  const nextRotation = rotationForCatalog(item, rotationDeg);
  if (nextRotation === null) {
    return object;
  }
  return { ...object, rotationDeg: nextRotation };
}

/** Add a rotation delta when the catalog item allows rotation. */
export function rotateObjectBy(
  object: PlanObject,
  deltaDeg: number,
): PlanObject {
  if (!catalogItem(object.kind).canRotate) {
    return object;
  }
  return {
    ...object,
    rotationDeg: normalizeRotationDeg(object.rotationDeg + deltaDeg),
  };
}

/** Toggle which side of the wall the opening or socket faces when flipping is allowed. */
export function flipObjectFacing(object: PlanObject): PlanObject {
  const flipMode = catalogItem(object.kind).flipMode;
  if (flipMode !== "opening" && flipMode !== "facing") {
    return object;
  }
  const nextFacing: PlanFacing = object.facing === 1 ? -1 : 1;
  return { ...object, facing: nextFacing };
}

/** Set wall height on a socket when the catalog item allows it. */
export function setObjectHeight(
  object: PlanObject,
  heightMm: number,
): PlanObject {
  if (!canSetObjectHeight(object.kind) || !Number.isFinite(heightMm)) {
    return object;
  }
  return { ...object, heightMm: clampSocketHeightMm(heightMm) };
}

/** Toggle hinge hand or stairs mirror when the catalog flip mode allows it. */
export function flipObjectHand(object: PlanObject): PlanObject {
  const item = catalogItem(object.kind);
  if (!item.canFlip) {
    return object;
  }
  if (item.flipMode !== "opening" && item.flipMode !== "mirror") {
    return object;
  }
  const nextHand: PlanHand = object.hand === "left" ? "right" : "left";
  return { ...object, hand: nextHand };
}

export type PlanObjectResizeHandle =
  | "nw"
  | "ne"
  | "sw"
  | "se"
  | "n"
  | "s"
  | "e"
  | "w";

/**
 * Set width and depth on a resizable object while keeping its centre fixed.
 */
export function setObjectSize(
  object: PlanObject,
  widthMm: number,
  depthMm: number,
  gridMm: number,
): PlanObject {
  const item = catalogItem(object.kind);
  if (!item.canResize) {
    return object;
  }
  if (!Number.isFinite(widthMm) || !Number.isFinite(depthMm)) {
    return object;
  }
  const nextWidth = clampObjectSizeMm(snapSizeToGrid(widthMm, gridMm));
  const nextDepth = item.canResizeDepth
    ? clampObjectSizeMm(snapSizeToGrid(depthMm, gridMm))
    : object.depthMm;
  if (nextWidth < MIN_OBJECT_SIZE_MM) {
    return object;
  }
  if (item.canResizeDepth && nextDepth < MIN_OBJECT_SIZE_MM) {
    return object;
  }
  return {
    ...object,
    widthMm: nextWidth,
    depthMm: nextDepth,
  };
}

function localCenterFromResize(
  object: PlanObject,
  handle: PlanObjectResizeHandle,
  widthMm: number,
  depthMm: number,
): { x: number; y: number } | null {
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const nextHalfW = widthMm / 2;
  const nextHalfD = depthMm / 2;

  switch (handle) {
    case "nw":
      return { x: halfW - nextHalfW, y: halfD - nextHalfD };
    case "ne":
      return { x: -halfW + nextHalfW, y: halfD - nextHalfD };
    case "sw":
      return { x: halfW - nextHalfW, y: -halfD + nextHalfD };
    case "se":
      return { x: -halfW + nextHalfW, y: -halfD + nextHalfD };
    case "n":
      return { x: 0, y: halfD - nextHalfD };
    case "s":
      return { x: 0, y: -halfD + nextHalfD };
    case "e":
      return { x: -halfW + nextHalfW, y: 0 };
    case "w":
      return { x: halfW - nextHalfW, y: 0 };
    default:
      return null;
  }
}

function rawSizeFromHandle(
  object: PlanObject,
  handle: PlanObjectResizeHandle,
  dragLocalX: number,
  dragLocalY: number,
): { widthMm: number; depthMm: number } | null {
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;

  let left: number;
  let right: number;
  let top: number;
  let bottom: number;

  switch (handle) {
    case "nw":
      left = dragLocalX;
      right = halfW;
      top = dragLocalY;
      bottom = halfD;
      break;
    case "ne":
      left = -halfW;
      right = dragLocalX;
      top = dragLocalY;
      bottom = halfD;
      break;
    case "sw":
      left = dragLocalX;
      right = halfW;
      top = -halfD;
      bottom = dragLocalY;
      break;
    case "se":
      left = -halfW;
      right = dragLocalX;
      top = -halfD;
      bottom = dragLocalY;
      break;
    case "n":
      left = -halfW;
      right = halfW;
      top = dragLocalY;
      bottom = halfD;
      break;
    case "s":
      left = -halfW;
      right = halfW;
      top = -halfD;
      bottom = dragLocalY;
      break;
    case "e":
      left = -halfW;
      right = dragLocalX;
      top = -halfD;
      bottom = halfD;
      break;
    case "w":
      left = dragLocalX;
      right = halfW;
      top = -halfD;
      bottom = halfD;
      break;
    default:
      return null;
  }

  const minX = Math.min(left, right);
  const maxX = Math.max(left, right);
  const minY = Math.min(top, bottom);
  const maxY = Math.max(top, bottom);
  const widthMm = maxX - minX;
  const depthMm = maxY - minY;
  if (widthMm <= 0 || depthMm <= 0) {
    return null;
  }
  return { widthMm, depthMm };
}

/**
 * Resize a catalog object from a handle drag while keeping the opposite edge fixed.
 */
export function resizeObjectFromHandle(args: {
  object: PlanObject;
  handle: PlanObjectResizeHandle;
  worldX: number;
  worldY: number;
  gridMm: number;
  keepAspect: boolean;
}): PlanObject {
  const { object, handle, worldX, worldY, gridMm, keepAspect } = args;
  const item = catalogItem(object.kind);
  if (!item.canResize) {
    return object;
  }
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return object;
  }

  const dragLocal = localFromWorld(worldX, worldY, object);
  const raw = rawSizeFromHandle(object, handle, dragLocal.x, dragLocal.y);
  if (raw === null) {
    return object;
  }

  let widthMm = raw.widthMm;
  let depthMm = item.canResizeDepth ? raw.depthMm : object.depthMm;

  if (keepAspect && item.canResizeDepth && object.depthMm > 0) {
    const aspect = object.widthMm / object.depthMm;
    const widthDelta = Math.abs(widthMm - object.widthMm);
    const depthDelta = Math.abs(depthMm - object.depthMm);
    if (widthDelta >= depthDelta) {
      depthMm = widthMm / aspect;
    } else {
      widthMm = depthMm * aspect;
    }
  }

  widthMm = clampObjectSizeMm(snapSizeToGrid(widthMm, gridMm));
  if (item.canResizeDepth) {
    depthMm = clampObjectSizeMm(snapSizeToGrid(depthMm, gridMm));
  }

  if (widthMm < MIN_OBJECT_SIZE_MM) {
    return object;
  }
  if (item.canResizeDepth && depthMm < MIN_OBJECT_SIZE_MM) {
    return object;
  }

  const centerLocal = localCenterFromResize(object, handle, widthMm, depthMm);
  if (centerLocal === null) {
    return object;
  }

  const worldCenter = worldFromLocal(centerLocal.x, centerLocal.y, object);
  return {
    ...object,
    x: worldCenter.x,
    y: worldCenter.y,
    widthMm,
    depthMm,
  };
}

export function worldFromLocal(
  localX: number,
  localY: number,
  object: PlanObject,
): { x: number; y: number } {
  const rad = (object.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: object.x + localX * cos - localY * sin,
    y: object.y + localX * sin + localY * cos,
  };
}

function localFromWorld(
  worldX: number,
  worldY: number,
  object: PlanObject,
): { x: number; y: number } {
  const dx = worldX - object.x;
  const dy = worldY - object.y;
  const rad = (object.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: dx * cos + dy * sin,
    y: -dx * sin + dy * cos,
  };
}

/** Corners of the instance rectangle in world millimetres. */
export function objectCorners(object: PlanObject): { x: number; y: number }[] {
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  return [
    worldFromLocal(-halfW, -halfD, object),
    worldFromLocal(halfW, -halfD, object),
    worldFromLocal(halfW, halfD, object),
    worldFromLocal(-halfW, halfD, object),
  ];
}

/** Hinge X and open swing direction in object-local plan axes (+Y when `facing === 1`). */
export function openingDoorLeafOpenPose(
  object: Pick<PlanObject, "hand" | "facing" | "widthMm">,
): {
  hingeLocalX: number;
  openLocalX: number;
  openLocalY: number;
} {
  const hingeLocalX =
    object.hand === "left" ? -object.widthMm / 2 : object.widthMm / 2;
  return {
    hingeLocalX,
    openLocalX: 0,
    openLocalY: object.facing === 1 ? 1 : -1,
  };
}

function openingDoorArcLocalBounds(object: PlanObject): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const hingeX =
    object.hand === "left" ? -object.widthMm / 2 : object.widthMm / 2;
  const span = object.widthMm;
  if (object.hand === "left" && object.facing === 1) {
    return {
      left: hingeX,
      right: hingeX + span,
      top: 0,
      bottom: span,
    };
  }
  if (object.hand === "left" && object.facing === -1) {
    return {
      left: hingeX,
      right: hingeX + span,
      top: -span,
      bottom: 0,
    };
  }
  if (object.hand === "right" && object.facing === 1) {
    return {
      left: hingeX - span,
      right: hingeX,
      top: 0,
      bottom: span,
    };
  }
  return {
    left: hingeX - span,
    right: hingeX,
    top: -span,
    bottom: 0,
  };
}

/** Axis-aligned bounds that cover the instance rectangle and opening-door swing arc. */
export function objectBounds(object: PlanObject): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const points = objectCorners(object);
  if (object.kind === "door-opening") {
    const arc = openingDoorArcLocalBounds(object);
    points.push(
      worldFromLocal(arc.left, arc.top, object),
      worldFromLocal(arc.right, arc.top, object),
      worldFromLocal(arc.right, arc.bottom, object),
      worldFromLocal(arc.left, arc.bottom, object),
    );
  }
  let left = points[0]?.x ?? object.x;
  let right = left;
  let top = points[0]?.y ?? object.y;
  let bottom = top;
  for (const point of points) {
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
    top = Math.min(top, point.y);
    bottom = Math.max(bottom, point.y);
  }
  return { left, right, top, bottom };
}

function pointInLocalRect(
  localX: number,
  localY: number,
  left: number,
  right: number,
  top: number,
  bottom: number,
  extraMm: number,
): boolean {
  return (
    localX >= left - extraMm &&
    localX <= right + extraMm &&
    localY >= top - extraMm &&
    localY <= bottom + extraMm
  );
}

/** True when a world point hits the rotated instance or opening-door swing arc. */
export function hitTestObject(
  worldX: number,
  worldY: number,
  object: PlanObject,
  extraMm: number,
): boolean {
  const local = localFromWorld(worldX, worldY, object);
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  if (
    pointInLocalRect(local.x, local.y, -halfW, halfW, -halfD, halfD, extraMm)
  ) {
    return true;
  }
  if (object.kind !== "door-opening") {
    return false;
  }
  const arc = openingDoorArcLocalBounds(object);
  return pointInLocalRect(
    local.x,
    local.y,
    arc.left,
    arc.right,
    arc.top,
    arc.bottom,
    extraMm,
  );
}

/** Return object ids whose axis-aligned bounds overlap a marquee rectangle. */
export function findObjectIdsInRect(
  objects: readonly PlanObject[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): string[] {
  const left = Math.min(x1, x2);
  const right = Math.max(x1, x2);
  const top = Math.min(y1, y2);
  const bottom = Math.max(y1, y2);
  const ids: string[] = [];
  for (const object of objects) {
    const bounds = objectBounds(object);
    const misses =
      bounds.right < left ||
      bounds.left > right ||
      bounds.bottom < top ||
      bounds.top > bottom;
    if (!misses) {
      ids.push(object.id);
    }
  }
  return ids;
}

function boundsOverlap(
  a: ReturnType<typeof objectBounds>,
  b: ReturnType<typeof objectBounds>,
): boolean {
  return !(
    a.right < b.left ||
    a.left > b.right ||
    a.bottom < b.top ||
    a.top > b.bottom
  );
}

/** True when a non-overlay object overlaps a lower-elevation object in plan view. */
export function objectDrawsDashedOverLowerStack(
  object: PlanObject,
  objects: readonly PlanObject[],
): boolean {
  if (isOverlayKind(object.kind)) {
    return false;
  }
  const elevation = objectElevationMm(object);
  const bounds = objectBounds(object);
  for (const other of objects) {
    if (other.id === object.id || isOverlayKind(other.kind)) {
      continue;
    }
    if (objectElevationMm(other) >= elevation) {
      continue;
    }
    if (boundsOverlap(objectBounds(other), bounds)) {
      return true;
    }
  }
  return false;
}

function findObjectAtPointInPass(
  worldX: number,
  worldY: number,
  objects: readonly PlanObject[],
  extraMm: number,
  overlayPass: boolean,
): PlanObject | null {
  const hitExtraMm = overlayPass ? extraMm * 1.6 : extraMm;
  if (overlayPass) {
    for (let index = objects.length - 1; index >= 0; index -= 1) {
      const object = objects[index];
      if (object === undefined) {
        continue;
      }
      if (!isOverlayKind(object.kind)) {
        continue;
      }
      if (hitTestObject(worldX, worldY, object, hitExtraMm)) {
        return object;
      }
    }
    return null;
  }

  let bestHit: PlanObject | null = null;
  let bestElevation = Number.NEGATIVE_INFINITY;
  for (const object of objects) {
    if (isOverlayKind(object.kind)) {
      continue;
    }
    if (!hitTestObject(worldX, worldY, object, hitExtraMm)) {
      continue;
    }
    const elevation = objectElevationMm(object);
    if (elevation > bestElevation) {
      bestElevation = elevation;
      bestHit = object;
    }
  }
  return bestHit;
}

/** Return the topmost object under a world point, preferring overlay sockets. */
export function findObjectAtPoint(
  worldX: number,
  worldY: number,
  objects: readonly PlanObject[],
  extraMm: number,
): PlanObject | null {
  const overlayHit = findObjectAtPointInPass(
    worldX,
    worldY,
    objects,
    extraMm,
    true,
  );
  if (overlayHit !== null) {
    return overlayHit;
  }
  return findObjectAtPointInPass(worldX, worldY, objects, extraMm, false);
}

/** Facing that puts a wall fixture on the same side of the wall as a world point. */
export function wallFacingFromPoint(args: {
  x: number;
  y: number;
  wallX: number;
  wallY: number;
  rotationDeg: number;
}): PlanFacing {
  const rad = (args.rotationDeg * Math.PI) / 180;
  const localYx = -Math.sin(rad);
  const localYy = Math.cos(rad);
  const side =
    (args.x - args.wallX) * localYx + (args.y - args.wallY) * localYy;
  return side >= 0 ? 1 : -1;
}

/** World centre that sits a wall fixture on one face of the snapped wall. */
export function wallFixtureFaceCenter(args: {
  wallX: number;
  wallY: number;
  rotationDeg: number;
  wallThicknessMm: number;
  fixtureDepthMm: number;
  facing: PlanFacing;
}): { x: number; y: number } {
  const rad = (args.rotationDeg * Math.PI) / 180;
  const distance = args.wallThicknessMm / 2 + args.fixtureDepthMm / 2;
  const localY = args.facing * distance;
  return {
    x: args.wallX + localY * -Math.sin(rad),
    y: args.wallY + localY * Math.cos(rad),
  };
}

/** Snap a wall opening to the nearest wall centreline or fall back to grid placement. */
export function snapOpeningToWall(args: {
  x: number;
  y: number;
  lines: readonly PlanLine[];
  scale: number;
  gridMm: number;
  rotationDeg: number;
  widthMm: number;
}): {
  x: number;
  y: number;
  rotationDeg: number;
  depthMm: number;
  snapped: boolean;
} {
  const { x, y, lines, scale, gridMm, rotationDeg } = args;
  const radiusMm = snapRadiusMm(scale);
  let bestDistance = Number.POSITIVE_INFINITY;
  let bestX = x;
  let bestY = y;
  let bestRotation = rotationDeg;
  let bestDepthMm = DEFAULT_WALL_THICKNESS_MM;
  let foundWall = false;

  for (const line of lines) {
    const distance = distancePointToSegment(
      x,
      y,
      line.x1,
      line.y1,
      line.x2,
      line.y2,
    );
    if (distance > radiusMm || distance >= bestDistance) {
      continue;
    }
    const projected = closestPointOnSegment(
      x,
      y,
      line.x1,
      line.y1,
      line.x2,
      line.y2,
    );
    bestDistance = distance;
    foundWall = true;
    bestX = projected.x;
    bestY = projected.y;
    const wallAngleDeg =
      Math.atan2(line.y2 - line.y1, line.x2 - line.x1) * (180 / Math.PI);
    bestRotation = normalizeRotationDeg(wallAngleDeg);
    bestDepthMm =
      line.thicknessMm > 0 ? line.thicknessMm : DEFAULT_WALL_THICKNESS_MM;
  }

  if (foundWall) {
    return {
      x: bestX,
      y: bestY,
      rotationDeg: bestRotation,
      depthMm: bestDepthMm,
      snapped: true,
    };
  }

  const gridSnapped = snapWorldPoint(x, y, { gridMm, scale });
  return {
    x: gridSnapped.x,
    y: gridSnapped.y,
    rotationDeg,
    depthMm: DEFAULT_WALL_THICKNESS_MM,
    snapped: false,
  };
}
