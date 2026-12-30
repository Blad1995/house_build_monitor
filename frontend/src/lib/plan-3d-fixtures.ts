import { object3dBottomMm, objectBodyHeightMm } from "@/lib/plan-catalog";
import {
  PLAN_3D_COLORS,
  plan3dBoxFromLocal,
  type Plan3dBox,
} from "@/lib/plan-3d-model";
import {
  MIN_LINE_LENGTH_MM,
  type PlanCatalogKind,
  type PlanObject,
} from "@/lib/plan-drawing";

const part = plan3dBoxFromLocal;

const WORKTOP_T = 40;
const DOOR_T = 20;
const HANDLE_T = 18;
const KICK_H = 100;
const FRAME_T = 50;
const GLASS_T = 16;
const STAIR_RISE_MM = 180;
const STAIR_TREAD_T = 40;
const STAIR_LANDING_D = 280;
const STAIR_LANDING_T = 50;
const FAUCET_STEM_H = 160;
const FAUCET_STEM = 30;
const FAUCET_SPOUT_L = 110;
const FAUCET_SPOUT = 22;

export const PLAN_3D_KITCHEN_KINDS = [
  "cupboard",
  "cupboard-overhead",
  "cupboard-tall",
  "stove-induction",
  "fridge",
  "fridge-60",
  "fridge-90",
  "dishwasher",
  "oven",
  "microwave",
  "sink",
  "wardrobe",
  "bookshelf",
] as const satisfies readonly PlanCatalogKind[];

export type Plan3dKitchenKind = (typeof PLAN_3D_KITCHEN_KINDS)[number];

export function isPlan3dKitchenKind(
  kind: PlanCatalogKind,
): kind is Plan3dKitchenKind {
  return (PLAN_3D_KITCHEN_KINDS as readonly string[]).includes(kind);
}

function facingSign(object: PlanObject): 1 | -1 {
  return object.facing === -1 ? -1 : 1;
}

function frontLocalY(object: PlanObject, extraMm: number): number {
  return facingSign(object) * (object.depthMm / 2 + extraMm);
}

function backLocalY(object: PlanObject, extraMm: number): number {
  return facingSign(object) * (-object.depthMm / 2 + extraMm);
}

function cupboardToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const carcassH = Math.max(MIN_LINE_LENGTH_MM, heightMm - WORKTOP_T);
  const doorH = Math.max(MIN_LINE_LENGTH_MM, carcassH - KICK_H - 16);
  const doorW = object.widthMm / 2 - 6;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:kick`,
      localX: 0,
      localY: backLocalY(object, object.depthMm * 0.08),
      centerYMm: bottomMm + KICK_H / 2,
      widthMm: object.widthMm,
      heightMm: KICK_H,
      depthMm: object.depthMm - 40,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:carcass`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + KICK_H + (carcassH - KICK_H) / 2,
      widthMm: object.widthMm,
      heightMm: carcassH - KICK_H,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:worktop`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + carcassH + WORKTOP_T / 2,
      widthMm: object.widthMm + 20,
      heightMm: WORKTOP_T,
      depthMm: object.depthMm + 20,
      color: colors.worktopFill,
      edgeColor: colors.worktopEdge,
    }),
  ];
  for (const side of [-1, 1] as const) {
    boxes.push(
      part(object, {
        id: `${object.id}:door-${side}`,
        localX: side * (object.widthMm / 4),
        localY: frontLocalY(object, DOOR_T / 2),
        centerYMm: bottomMm + KICK_H + 8 + doorH / 2,
        widthMm: doorW,
        heightMm: doorH,
        depthMm: DOOR_T,
        color: colors.woodFill,
        edgeColor: colors.woodEdge,
      }),
      part(object, {
        id: `${object.id}:handle-${side}`,
        localX: side * 24,
        localY: frontLocalY(object, DOOR_T + HANDLE_T / 2),
        centerYMm: bottomMm + KICK_H + doorH * 0.55,
        widthMm: HANDLE_T,
        heightMm: 140,
        depthMm: HANDLE_T,
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
  }
  return boxes;
}

function overheadCupboardToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const doorW = object.widthMm / 2 - 6;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:carcass`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm / 2,
      widthMm: object.widthMm,
      heightMm: heightMm,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
  ];
  for (const side of [-1, 1] as const) {
    boxes.push(
      part(object, {
        id: `${object.id}:door-${side}`,
        localX: side * (object.widthMm / 4),
        localY: frontLocalY(object, DOOR_T / 2),
        centerYMm: bottomMm + heightMm / 2,
        widthMm: doorW,
        heightMm: heightMm - 20,
        depthMm: DOOR_T,
        color: colors.woodFill,
        edgeColor: colors.woodEdge,
      }),
      part(object, {
        id: `${object.id}:handle-${side}`,
        localX: side * 24,
        localY: frontLocalY(object, DOOR_T + HANDLE_T / 2),
        centerYMm: bottomMm + heightMm * 0.45,
        widthMm: HANDLE_T,
        heightMm: 110,
        depthMm: HANDLE_T,
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
  }
  return boxes;
}

function fridgeToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const doorW = object.widthMm / 2 - 4;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:body`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm / 2,
      widthMm: object.widthMm,
      heightMm: heightMm,
      depthMm: object.depthMm,
      color: colors.applianceFill,
      edgeColor: colors.applianceEdge,
    }),
    part(object, {
      id: `${object.id}:freezer`,
      localX: 0,
      localY: frontLocalY(object, DOOR_T / 2 + 1),
      centerYMm: bottomMm + heightMm * 0.78,
      widthMm: object.widthMm - 12,
      heightMm: 8,
      depthMm: 8,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
  ];
  for (const side of [-1, 1] as const) {
    boxes.push(
      part(object, {
        id: `${object.id}:door-${side}`,
        localX: side * (object.widthMm / 4),
        localY: frontLocalY(object, DOOR_T / 2),
        centerYMm: bottomMm + heightMm / 2,
        widthMm: doorW,
        heightMm: heightMm - 16,
        depthMm: DOOR_T,
        color: colors.applianceFill,
        edgeColor: colors.applianceEdge,
      }),
      part(object, {
        id: `${object.id}:handle-${side}`,
        localX: side * (object.widthMm / 4 - doorW * 0.32),
        localY: frontLocalY(object, DOOR_T + HANDLE_T / 2),
        centerYMm: bottomMm + heightMm * 0.45,
        widthMm: HANDLE_T,
        heightMm: Math.min(520, heightMm * 0.32),
        depthMm: HANDLE_T,
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
  }
  return boxes;
}

function stoveToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const hobR = Math.min(object.widthMm, object.depthMm) * 0.16;
  const hobY = bottomMm + heightMm + 8;
  const span = 0.25;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:body`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + (heightMm - WORKTOP_T) / 2,
      widthMm: object.widthMm,
      heightMm: heightMm - WORKTOP_T,
      depthMm: object.depthMm,
      color: colors.applianceFill,
      edgeColor: colors.applianceEdge,
    }),
    part(object, {
      id: `${object.id}:top`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm - WORKTOP_T / 2,
      widthMm: object.widthMm,
      heightMm: WORKTOP_T,
      depthMm: object.depthMm,
      color: colors.hobFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:panel`,
      localX: 0,
      localY: frontLocalY(object, 8),
      centerYMm: bottomMm + heightMm - 70,
      widthMm: object.widthMm * 0.7,
      heightMm: 36,
      depthMm: 24,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
  ];
  const hobs = [
    [-span, -span],
    [span, -span],
    [-span, span],
    [span, span],
  ] as const;
  hobs.forEach(([sx, sy], i) => {
    boxes.push(
      part(object, {
        id: `${object.id}:hob-${i}`,
        localX: sx * object.widthMm,
        localY: sy * object.depthMm,
        centerYMm: hobY,
        widthMm: hobR * 2,
        heightMm: 16,
        depthMm: hobR * 2,
        shape: "cylinder",
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
  });
  return boxes;
}

function ovenToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const raised = bottomMm > 80;
  const kick = raised ? 0 : Math.min(80, heightMm * 0.12);
  const panelH = Math.min(90, heightMm * 0.16);
  const doorH = Math.max(MIN_LINE_LENGTH_MM, heightMm - kick - panelH - 16);
  const glassH = doorH * 0.72;
  const glassW = object.widthMm * 0.7;
  const boxes: Plan3dBox[] = [];
  if (kick > 0) {
    boxes.push(
      part(object, {
        id: `${object.id}:kick`,
        localX: 0,
        localY: backLocalY(object, object.depthMm * 0.08),
        centerYMm: bottomMm + kick / 2,
        widthMm: object.widthMm - 20,
        heightMm: kick,
        depthMm: object.depthMm - 40,
        color: colors.appliancePanel,
        edgeColor: colors.applianceEdge,
      }),
    );
  }
  boxes.push(
    part(object, {
      id: `${object.id}:body`,
      localX: 0,
      localY: facingSign(object) * (raised ? 18 : 0),
      centerYMm: bottomMm + kick + (heightMm - kick) / 2,
      widthMm: object.widthMm,
      heightMm: heightMm - kick,
      depthMm: object.depthMm,
      color: colors.applianceFill,
      edgeColor: colors.applianceEdge,
    }),
    part(object, {
      id: `${object.id}:door`,
      localX: 0,
      localY: frontLocalY(object, DOOR_T / 2),
      centerYMm: bottomMm + kick + 8 + doorH / 2,
      widthMm: object.widthMm - 20,
      heightMm: doorH,
      depthMm: DOOR_T,
      color: colors.applianceFill,
      edgeColor: colors.applianceEdge,
    }),
    part(object, {
      id: `${object.id}:glass`,
      localX: 0,
      localY: frontLocalY(object, DOOR_T + 2),
      centerYMm: bottomMm + kick + 8 + doorH * 0.46,
      widthMm: glassW,
      heightMm: glassH,
      depthMm: GLASS_T,
      color: colors.glassFill,
      edgeColor: colors.glassEdge,
      material: "glass",
      opacity: 0.32,
    }),
    part(object, {
      id: `${object.id}:handle`,
      localX: 0,
      localY: frontLocalY(object, DOOR_T + 20),
      centerYMm: bottomMm + kick + 8 + doorH - 18,
      widthMm: object.widthMm * 0.58,
      heightMm: 18,
      depthMm: 22,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:panel`,
      localX: 0,
      localY: frontLocalY(object, 8),
      centerYMm: bottomMm + heightMm - panelH / 2,
      widthMm: object.widthMm - 16,
      heightMm: panelH,
      depthMm: 16,
      color: colors.appliancePanel,
      edgeColor: colors.applianceEdge,
    }),
  );
  const knobY = bottomMm + heightMm - panelH / 2;
  for (const sx of [-0.28, -0.1, 0.1, 0.28] as const) {
    boxes.push(
      part(object, {
        id: `${object.id}:knob-${sx}`,
        localX: sx * object.widthMm,
        localY: frontLocalY(object, 22),
        centerYMm: knobY,
        widthMm: 28,
        heightMm: 28,
        depthMm: 22,
        shape: "cylinder",
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
  }
  return boxes;
}

function microwaveToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const panelW = Math.min(90, object.widthMm * 0.22);
  const windowW = object.widthMm - panelW - 36;
  const windowH = heightMm * 0.58;
  return [
    part(object, {
      id: `${object.id}:body`,
      localX: 0,
      localY: facingSign(object) * 16,
      centerYMm: bottomMm + heightMm / 2,
      widthMm: object.widthMm,
      heightMm: heightMm,
      depthMm: object.depthMm,
      color: colors.applianceFill,
      edgeColor: colors.applianceEdge,
    }),
    part(object, {
      id: `${object.id}:window`,
      localX: -panelW / 2 - 4,
      localY: frontLocalY(object, DOOR_T / 2),
      centerYMm: bottomMm + heightMm * 0.5,
      widthMm: windowW,
      heightMm: windowH,
      depthMm: DOOR_T,
      color: colors.glassFill,
      edgeColor: colors.glassEdge,
      material: "glass",
      opacity: 0.28,
    }),
    part(object, {
      id: `${object.id}:panel`,
      localX: object.widthMm / 2 - panelW / 2 - 10,
      localY: frontLocalY(object, 8),
      centerYMm: bottomMm + heightMm * 0.5,
      widthMm: panelW,
      heightMm: heightMm * 0.72,
      depthMm: 16,
      color: colors.appliancePanel,
      edgeColor: colors.applianceEdge,
    }),
    part(object, {
      id: `${object.id}:handle`,
      localX: object.widthMm / 2 - panelW - 18,
      localY: frontLocalY(object, DOOR_T + 14),
      centerYMm: bottomMm + heightMm * 0.5,
      widthMm: 16,
      heightMm: heightMm * 0.42,
      depthMm: 18,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:dial`,
      localX: object.widthMm / 2 - panelW / 2 - 10,
      localY: frontLocalY(object, 22),
      centerYMm: bottomMm + heightMm * 0.68,
      widthMm: 36,
      heightMm: 36,
      depthMm: 20,
      shape: "cylinder",
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
  ];
}

function tallCupboardToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const doorW = object.widthMm / 2 - 6;
  const rows = 4;
  const rowH = (heightMm - KICK_H - 12) / rows;
  const sideT = 28;
  const backT = 36;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:kick`,
      localX: 0,
      localY: backLocalY(object, object.depthMm * 0.08),
      centerYMm: bottomMm + KICK_H / 2,
      widthMm: object.widthMm,
      heightMm: KICK_H,
      depthMm: object.depthMm - 40,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:back`,
      localX: 0,
      localY: backLocalY(object, backT / 2),
      centerYMm: bottomMm + KICK_H + (heightMm - KICK_H) / 2,
      widthMm: object.widthMm,
      heightMm: heightMm - KICK_H,
      depthMm: backT,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:side-l`,
      localX: -object.widthMm / 2 + sideT / 2,
      localY: 0,
      centerYMm: bottomMm + KICK_H + (heightMm - KICK_H) / 2,
      widthMm: sideT,
      heightMm: heightMm - KICK_H,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:side-r`,
      localX: object.widthMm / 2 - sideT / 2,
      localY: 0,
      centerYMm: bottomMm + KICK_H + (heightMm - KICK_H) / 2,
      widthMm: sideT,
      heightMm: heightMm - KICK_H,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:top`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm - 16,
      widthMm: object.widthMm,
      heightMm: 32,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
  ];
  for (let row = 0; row < rows; row += 1) {
    const rowCenter = bottomMm + KICK_H + 8 + row * rowH + rowH / 2;
    const applianceNiche = row === 1 || row === 2;
    if (applianceNiche) {
      boxes.push(
        part(object, {
          id: `${object.id}:niche-${row}`,
          localX: 0,
          localY: backLocalY(object, backT + 10),
          centerYMm: rowCenter,
          widthMm: object.widthMm - sideT * 2 - 8,
          heightMm: rowH - 16,
          depthMm: 16,
          color: colors.appliancePanel,
          edgeColor: colors.woodEdge,
        }),
        part(object, {
          id: `${object.id}:shelf-${row}`,
          localX: 0,
          localY: 0,
          centerYMm: bottomMm + KICK_H + 8 + row * rowH,
          widthMm: object.widthMm - sideT * 2,
          heightMm: 24,
          depthMm: object.depthMm - backT,
          color: colors.woodFill,
          edgeColor: colors.woodEdge,
        }),
      );
      continue;
    }
    for (const side of [-1, 1] as const) {
      boxes.push(
        part(object, {
          id: `${object.id}:door-${row}-${side}`,
          localX: side * (object.widthMm / 4),
          localY: frontLocalY(object, DOOR_T / 2),
          centerYMm: rowCenter,
          widthMm: doorW,
          heightMm: rowH - 10,
          depthMm: DOOR_T,
          color: colors.woodFill,
          edgeColor: colors.woodEdge,
        }),
        part(object, {
          id: `${object.id}:handle-${row}-${side}`,
          localX: side * 22,
          localY: frontLocalY(object, DOOR_T + HANDLE_T / 2),
          centerYMm: rowCenter,
          widthMm: HANDLE_T,
          heightMm: Math.min(90, rowH * 0.45),
          depthMm: HANDLE_T,
          color: colors.metalFill,
          edgeColor: colors.metalEdge,
          material: "metal",
        }),
      );
    }
  }
  return boxes;
}

function dishwasherToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  return [
    part(object, {
      id: `${object.id}:body`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm / 2,
      widthMm: object.widthMm,
      heightMm: heightMm,
      depthMm: object.depthMm,
      color: colors.applianceFill,
      edgeColor: colors.applianceEdge,
    }),
    part(object, {
      id: `${object.id}:door`,
      localX: 0,
      localY: frontLocalY(object, DOOR_T / 2),
      centerYMm: bottomMm + (heightMm - 70) / 2,
      widthMm: object.widthMm - 16,
      heightMm: heightMm - 80,
      depthMm: DOOR_T,
      color: colors.applianceFill,
      edgeColor: colors.applianceEdge,
    }),
    part(object, {
      id: `${object.id}:panel`,
      localX: 0,
      localY: frontLocalY(object, 10),
      centerYMm: bottomMm + heightMm - 40,
      widthMm: object.widthMm * 0.78,
      heightMm: 48,
      depthMm: 22,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:handle`,
      localX: 0,
      localY: frontLocalY(object, DOOR_T + 14),
      centerYMm: bottomMm + heightMm * 0.62,
      widthMm: object.widthMm * 0.55,
      heightMm: 20,
      depthMm: 20,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
  ];
}

function sinkToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const wallT = Math.min(50, object.depthMm * 0.12);
  const basinH = 140;
  const topMm = bottomMm + heightMm;
  const innerW = object.widthMm - 2 * wallT;
  const innerD = object.depthMm - 2 * wallT;
  const stemLocalY = backLocalY(object, wallT);
  const cabinetH = Math.max(MIN_LINE_LENGTH_MM, heightMm - WORKTOP_T - basinH);
  return [
    part(object, {
      id: `${object.id}:cabinet`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + cabinetH / 2,
      widthMm: object.widthMm,
      heightMm: cabinetH,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:rim-n`,
      localX: 0,
      localY: -object.depthMm / 2 + wallT / 2,
      centerYMm: topMm - WORKTOP_T / 2,
      widthMm: object.widthMm,
      heightMm: WORKTOP_T,
      depthMm: wallT,
      color: colors.worktopFill,
      edgeColor: colors.worktopEdge,
    }),
    part(object, {
      id: `${object.id}:rim-s`,
      localX: 0,
      localY: object.depthMm / 2 - wallT / 2,
      centerYMm: topMm - WORKTOP_T / 2,
      widthMm: object.widthMm,
      heightMm: WORKTOP_T,
      depthMm: wallT,
      color: colors.worktopFill,
      edgeColor: colors.worktopEdge,
    }),
    part(object, {
      id: `${object.id}:rim-w`,
      localX: -object.widthMm / 2 + wallT / 2,
      localY: 0,
      centerYMm: topMm - WORKTOP_T / 2,
      widthMm: wallT,
      heightMm: WORKTOP_T,
      depthMm: innerD,
      color: colors.worktopFill,
      edgeColor: colors.worktopEdge,
    }),
    part(object, {
      id: `${object.id}:rim-e`,
      localX: object.widthMm / 2 - wallT / 2,
      localY: 0,
      centerYMm: topMm - WORKTOP_T / 2,
      widthMm: wallT,
      heightMm: WORKTOP_T,
      depthMm: innerD,
      color: colors.worktopFill,
      edgeColor: colors.worktopEdge,
    }),
    part(object, {
      id: `${object.id}:basin-floor`,
      localX: 0,
      localY: 0,
      centerYMm: topMm - WORKTOP_T - basinH + 10,
      widthMm: innerW - 8,
      heightMm: 20,
      depthMm: innerD - 8,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:basin-n`,
      localX: 0,
      localY: -innerD / 2 + 8,
      centerYMm: topMm - WORKTOP_T - basinH / 2,
      widthMm: innerW,
      heightMm: basinH - 8,
      depthMm: 16,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:basin-s`,
      localX: 0,
      localY: innerD / 2 - 8,
      centerYMm: topMm - WORKTOP_T - basinH / 2,
      widthMm: innerW,
      heightMm: basinH - 8,
      depthMm: 16,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:faucet-stem`,
      localX: 0,
      localY: stemLocalY,
      centerYMm: topMm + FAUCET_STEM_H / 2,
      widthMm: FAUCET_STEM,
      heightMm: FAUCET_STEM_H,
      depthMm: FAUCET_STEM,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:faucet-spout`,
      localX: 0,
      localY: stemLocalY + facingSign(object) * (FAUCET_SPOUT_L / 2),
      centerYMm: topMm + FAUCET_STEM_H - FAUCET_SPOUT / 2,
      widthMm: FAUCET_STEM,
      heightMm: FAUCET_SPOUT,
      depthMm: FAUCET_SPOUT_L,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
  ];
}

function wardrobeToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const doorW = object.widthMm / 2 - 6;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:carcass`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm / 2,
      widthMm: object.widthMm,
      heightMm: heightMm,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
  ];
  for (const side of [-1, 1] as const) {
    boxes.push(
      part(object, {
        id: `${object.id}:door-${side}`,
        localX: side * (object.widthMm / 4),
        localY: frontLocalY(object, DOOR_T / 2),
        centerYMm: bottomMm + heightMm / 2,
        widthMm: doorW,
        heightMm: heightMm - 24,
        depthMm: DOOR_T,
        color: colors.woodFill,
        edgeColor: colors.woodEdge,
      }),
      part(object, {
        id: `${object.id}:handle-${side}`,
        localX: side * 28,
        localY: frontLocalY(object, DOOR_T + HANDLE_T / 2),
        centerYMm: bottomMm + heightMm * 0.5,
        widthMm: HANDLE_T,
        heightMm: 180,
        depthMm: HANDLE_T,
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
  }
  return boxes;
}

function bookshelfToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const leafW = object.widthMm / 2;
  const facing = facingSign(object);
  const sideT = 24;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:back`,
      localX: 0,
      localY: -object.depthMm / 2 + 10,
      centerYMm: bottomMm + heightMm / 2,
      widthMm: object.widthMm,
      heightMm: heightMm,
      depthMm: 20,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:side-l`,
      localX: -object.widthMm / 2 + sideT / 2,
      localY: 0,
      centerYMm: bottomMm + heightMm / 2,
      widthMm: sideT,
      heightMm: heightMm,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:side-r`,
      localX: object.widthMm / 2 - sideT / 2,
      localY: 0,
      centerYMm: bottomMm + heightMm / 2,
      widthMm: sideT,
      heightMm: heightMm,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
  ];
  const shelves = 4;
  for (let i = 1; i <= shelves; i += 1) {
    boxes.push(
      part(object, {
        id: `${object.id}:shelf-${i}`,
        localX: 0,
        localY: 0,
        centerYMm: bottomMm + (heightMm * i) / (shelves + 1),
        widthMm: object.widthMm - 20,
        heightMm: 24,
        depthMm: object.depthMm - 20,
        color: colors.woodFill,
        edgeColor: colors.woodEdge,
      }),
    );
  }
  for (const side of [-1, 1] as const) {
    const hingeX = side * (object.widthMm / 2);
    boxes.push(
      part(object, {
        id: `${object.id}:leaf-${side}`,
        localX: hingeX + side * (DOOR_T / 2),
        localY: facing * (object.depthMm / 2 + leafW / 2),
        centerYMm: bottomMm + heightMm / 2,
        widthMm: DOOR_T,
        heightMm: heightMm,
        depthMm: leafW,
        color: colors.woodFill,
        edgeColor: colors.woodEdge,
      }),
    );
  }
  return boxes;
}

export function kitchenToBoxes(object: PlanObject): Plan3dBox[] {
  switch (object.kind) {
    case "cupboard":
      return cupboardToBoxes(object);
    case "cupboard-overhead":
      return overheadCupboardToBoxes(object);
    case "cupboard-tall":
      return tallCupboardToBoxes(object);
    case "fridge":
    case "fridge-60":
    case "fridge-90":
      return fridgeToBoxes(object);
    case "stove-induction":
      return stoveToBoxes(object);
    case "oven":
      return ovenToBoxes(object);
    case "microwave":
      return microwaveToBoxes(object);
    case "dishwasher":
      return dishwasherToBoxes(object);
    case "sink":
      return sinkToBoxes(object);
    case "wardrobe":
      return wardrobeToBoxes(object);
    case "bookshelf":
      return bookshelfToBoxes(object);
    default:
      return [];
  }
}

export function windowToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const frame = Math.min(FRAME_T, object.widthMm * 0.08);
  const innerW = Math.max(MIN_LINE_LENGTH_MM, object.widthMm - 2 * frame);
  const innerH = Math.max(MIN_LINE_LENGTH_MM, heightMm - 2 * frame);
  const glassY = bottomMm + heightMm / 2;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:sill`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + frame / 2,
      widthMm: object.widthMm + 40,
      heightMm: frame,
      depthMm: object.depthMm + 80,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:head`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm - frame / 2,
      widthMm: object.widthMm,
      heightMm: frame,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:jamb-l`,
      localX: -object.widthMm / 2 + frame / 2,
      localY: 0,
      centerYMm: glassY,
      widthMm: frame,
      heightMm: heightMm,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:jamb-r`,
      localX: object.widthMm / 2 - frame / 2,
      localY: 0,
      centerYMm: glassY,
      widthMm: frame,
      heightMm: heightMm,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:mullion`,
      localX: 0,
      localY: 0,
      centerYMm: glassY,
      widthMm: 28,
      heightMm: innerH,
      depthMm: object.depthMm * 0.6,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
  ];
  if (object.kind === "window-sliding") {
    boxes.push(
      part(object, {
        id: `${object.id}:glass-l`,
        localX: -innerW / 4 + 40,
        localY: -36,
        centerYMm: glassY,
        widthMm: innerW / 2 + 40,
        heightMm: innerH,
        depthMm: GLASS_T,
        color: colors.glassFill,
        edgeColor: colors.glassEdge,
        material: "glass",
        opacity: 0.3,
      }),
      part(object, {
        id: `${object.id}:glass-r`,
        localX: innerW / 4 - 40,
        localY: 36,
        centerYMm: glassY,
        widthMm: innerW / 2 + 40,
        heightMm: innerH,
        depthMm: GLASS_T,
        color: colors.glassFill,
        edgeColor: colors.glassEdge,
        material: "glass",
        opacity: 0.3,
      }),
      part(object, {
        id: `${object.id}:track`,
        localX: 0,
        localY: 0,
        centerYMm: bottomMm + frame + 10,
        widthMm: innerW,
        heightMm: 16,
        depthMm: object.depthMm,
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
  } else {
    boxes.push(
      part(object, {
        id: `${object.id}:glass-l`,
        localX: -innerW / 4,
        localY: 0,
        centerYMm: glassY,
        widthMm: innerW / 2 - 16,
        heightMm: innerH,
        depthMm: GLASS_T,
        color: colors.glassFill,
        edgeColor: colors.glassEdge,
        material: "glass",
        opacity: 0.28,
      }),
      part(object, {
        id: `${object.id}:glass-r`,
        localX: innerW / 4,
        localY: 0,
        centerYMm: glassY,
        widthMm: innerW / 2 - 16,
        heightMm: innerH,
        depthMm: GLASS_T,
        color: colors.glassFill,
        edgeColor: colors.glassEdge,
        material: "glass",
        opacity: 0.28,
      }),
    );
  }
  return boxes;
}

function stairsFlightSteps(
  object: PlanObject,
  side: "L" | "R",
  bottomMm: number,
  heightMm: number,
  riseToward: "neg" | "pos",
): Plan3dBox[] {
  const colors = PLAN_3D_COLORS;
  const flightW = object.widthMm / 2;
  const localX = side === "L" ? -object.widthMm / 4 : object.widthMm / 4;
  const landingD = Math.min(
    STAIR_LANDING_D,
    Math.max(MIN_LINE_LENGTH_MM, object.depthMm / 6),
  );
  const runD = Math.max(MIN_LINE_LENGTH_MM, object.depthMm - landingD);
  const steps = Math.max(4, Math.round(heightMm / STAIR_RISE_MM));
  const rise = heightMm / steps;
  const going = runD / steps;
  const boxes: Plan3dBox[] = [];
  for (let i = 0; i < steps; i += 1) {
    const t = (i + 0.5) / steps;
    const localY =
      riseToward === "neg"
        ? object.depthMm / 2 - landingD - t * runD
        : -object.depthMm / 2 + landingD + t * runD;
    const treadY = bottomMm + (i + 1) * rise;
    boxes.push(
      part(object, {
        id: `${object.id}:tread-${side}-${i}`,
        localX,
        localY,
        centerYMm: treadY - STAIR_TREAD_T / 2,
        widthMm: flightW - 16,
        heightMm: STAIR_TREAD_T,
        depthMm: Math.max(MIN_LINE_LENGTH_MM, going - 8),
        color: colors.stairFill,
        edgeColor: colors.stairEdge,
      }),
    );
    boxes.push(
      part(object, {
        id: `${object.id}:riser-${side}-${i}`,
        localX,
        localY:
          riseToward === "neg"
            ? localY + going / 2
            : localY - going / 2,
        centerYMm: bottomMm + i * rise + rise / 2,
        widthMm: flightW - 16,
        heightMm: rise - 4,
        depthMm: 22,
        color: colors.stairFill,
        edgeColor: colors.stairEdge,
      }),
    );
  }
  const outerX =
    side === "L"
      ? localX - flightW / 2 + 16
      : localX + flightW / 2 - 16;
  const railPosts = Math.max(3, Math.floor(steps / 2));
  const postH = 720;
  for (let i = 0; i < railPosts; i += 1) {
    const t = (i + 0.5) / railPosts;
    const localY =
      riseToward === "neg"
        ? object.depthMm / 2 - t * runD
        : -object.depthMm / 2 + landingD + t * runD;
    const treadAlong = bottomMm + t * heightMm;
    boxes.push(
      part(object, {
        id: `${object.id}:post-${side}-${i}`,
        localX: outerX,
        localY,
        centerYMm: treadAlong + postH / 2,
        widthMm: 28,
        heightMm: postH,
        depthMm: 28,
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
    if (i < railPosts - 1) {
      const tNext = (i + 1.5) / railPosts;
      const nextY =
        riseToward === "neg"
          ? object.depthMm / 2 - tNext * runD
          : -object.depthMm / 2 + landingD + tNext * runD;
      boxes.push(
        part(object, {
          id: `${object.id}:rail-${side}-${i}`,
          localX: outerX,
          localY: (localY + nextY) / 2,
          centerYMm: treadAlong + postH - 12,
          widthMm: 22,
          heightMm: 22,
          depthMm: Math.abs(nextY - localY),
          color: colors.metalFill,
          edgeColor: colors.metalEdge,
          material: "metal",
        }),
      );
    }
  }
  return boxes;
}

export function stairsToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const halfH = heightMm / 2;
  const mirrored = object.hand === "right";
  const lowerSide: "L" | "R" = mirrored ? "R" : "L";
  const upperSide: "L" | "R" = mirrored ? "L" : "R";
  const landingD = Math.min(
    STAIR_LANDING_D,
    Math.max(MIN_LINE_LENGTH_MM, object.depthMm / 6),
  );
  return [
    ...stairsFlightSteps(object, lowerSide, bottomMm, halfH, "neg"),
    ...stairsFlightSteps(
      object,
      upperSide,
      bottomMm + halfH,
      halfH,
      "pos",
    ),
    part(object, {
      id: `${object.id}:upper-fill`,
      localX: upperSide === "L" ? -object.widthMm / 4 : object.widthMm / 4,
      localY: landingD / 2,
      centerYMm: bottomMm + halfH / 2 - 20,
      widthMm: object.widthMm / 2 - 40,
      heightMm: halfH - 40,
      depthMm: object.depthMm - landingD - 80,
      color: colors.stairFill,
      edgeColor: colors.stairEdge,
    }),
    part(object, {
      id: `${object.id}:landing`,
      localX: 0,
      localY: -object.depthMm / 2 + landingD / 2,
      centerYMm: bottomMm + halfH + STAIR_LANDING_T / 2,
      widthMm: object.widthMm,
      heightMm: STAIR_LANDING_T,
      depthMm: landingD,
      color: colors.stairFill,
      edgeColor: colors.stairEdge,
    }),
  ];
}
