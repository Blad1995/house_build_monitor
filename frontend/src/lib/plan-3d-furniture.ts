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

export const PLAN_3D_FURNITURE_KINDS = [
  "chair",
  "office-chair",
  "chair-child",
  "couch",
  "couch-loveseat",
  "couch-corner",
  "table",
  "coffee-table",
  "table-child",
  "desk-child",
  "bed",
  "bed-double",
  "bed-child",
  "bunk-bed",
  "night-stand",
  "toy-chest",
  "shower",
  "bathtub",
  "toilet",
  "plant",
  "tv-stand",
  "tv-on-stand",
  "tv-wall",
] as const satisfies readonly PlanCatalogKind[];

export type Plan3dFurnitureKind = (typeof PLAN_3D_FURNITURE_KINDS)[number];

export function isPlan3dFurnitureKind(
  kind: PlanCatalogKind,
): kind is Plan3dFurnitureKind {
  return (PLAN_3D_FURNITURE_KINDS as readonly string[]).includes(kind);
}

const part = plan3dBoxFromLocal;

function facingSign(object: PlanObject): 1 | -1 {
  return object.facing === -1 ? -1 : 1;
}

function chairToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const seatT = Math.min(70, heightMm * 0.12);
  const seatH = Math.min(450, heightMm * 0.52);
  const backT = Math.min(70, object.depthMm * 0.14);
  const leg = Math.min(40, object.widthMm * 0.09, object.depthMm * 0.09);
  const inset = leg + 8;
  const seatW = object.widthMm * 0.92;
  const seatD = Math.max(MIN_LINE_LENGTH_MM, object.depthMm - backT - 16);
  const backH = Math.max(MIN_LINE_LENGTH_MM, heightMm - seatH);
  const seatLocalY = backT / 2 + 12;
  const colors = PLAN_3D_COLORS;
  const legs: Plan3dBox[] = [];
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      legs.push(
        part(object, {
          id: `${object.id}:leg-${sx}-${sy}`,
          localX: sx * (object.widthMm / 2 - inset),
          localY: sy * (object.depthMm / 2 - inset),
          centerYMm: bottomMm + seatH / 2,
          widthMm: leg,
          heightMm: seatH,
          depthMm: leg,
          color: colors.woodFill,
          edgeColor: colors.woodEdge,
        }),
      );
    }
  }
  return [
    ...legs,
    part(object, {
      id: `${object.id}:rail-front`,
      localX: 0,
      localY: object.depthMm / 2 - inset,
      centerYMm: bottomMm + seatH * 0.35,
      widthMm: object.widthMm - inset * 2,
      heightMm: 22,
      depthMm: 22,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:rail-side-l`,
      localX: -(object.widthMm / 2 - inset),
      localY: 0,
      centerYMm: bottomMm + seatH * 0.32,
      widthMm: 18,
      heightMm: 18,
      depthMm: object.depthMm - inset * 2,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:rail-side-r`,
      localX: object.widthMm / 2 - inset,
      localY: 0,
      centerYMm: bottomMm + seatH * 0.32,
      widthMm: 18,
      heightMm: 18,
      depthMm: object.depthMm - inset * 2,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:seat`,
      localX: 0,
      localY: seatLocalY,
      centerYMm: bottomMm + seatH + seatT / 2,
      widthMm: seatW,
      heightMm: seatT,
      depthMm: seatD,
      color: colors.fabricFill,
      edgeColor: colors.fabricEdge,
    }),
    part(object, {
      id: `${object.id}:back`,
      localX: 0,
      localY: -object.depthMm / 2 + backT / 2,
      centerYMm: bottomMm + seatH + backH / 2,
      widthMm: object.widthMm,
      heightMm: backH,
      depthMm: backT,
      color: colors.fabricBack,
      edgeColor: colors.fabricEdge,
    }),
  ];
}

function officeChairToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const poleH = Math.min(480, heightMm * 0.42);
  const seatT = 70;
  const seatW = object.widthMm * 0.72;
  const seatD = object.depthMm * 0.55;
  const seatLocalY = object.depthMm * 0.06;
  const hubH = 36;
  const armLen = Math.min(object.widthMm, object.depthMm) * 0.4;
  const casterD = 72;
  const casterH = 26;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:hub`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + hubH / 2,
      widthMm: 110,
      heightMm: hubH,
      depthMm: 110,
      shape: "cylinder",
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:pole`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + poleH / 2,
      widthMm: 52,
      heightMm: poleH,
      depthMm: 52,
      shape: "cylinder",
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
  ];

  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const lx = Math.cos(angle) * (armLen / 2);
    const ly = Math.sin(angle) * (armLen / 2);
    boxes.push(
      part(object, {
        id: `${object.id}:star-${i}`,
        localX: lx,
        localY: ly,
        centerYMm: bottomMm + 28,
        widthMm: armLen,
        heightMm: 28,
        depthMm: 38,
        rotationYOffset: -angle,
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
      part(object, {
        id: `${object.id}:caster-${i}`,
        localX: Math.cos(angle) * armLen,
        localY: Math.sin(angle) * armLen,
        centerYMm: bottomMm + casterH / 2,
        widthMm: casterD,
        heightMm: casterH,
        depthMm: casterD,
        shape: "cylinder",
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
  }

  boxes.push(
    part(object, {
      id: `${object.id}:seat`,
      localX: 0,
      localY: seatLocalY,
      centerYMm: bottomMm + poleH + seatT / 2,
      widthMm: seatW,
      heightMm: seatT,
      depthMm: seatD,
      color: colors.fabricFill,
      edgeColor: colors.fabricEdge,
    }),
  );

  const backT = Math.min(80, object.depthMm * 0.16);
  const backH = Math.max(MIN_LINE_LENGTH_MM, heightMm - poleH);
  const backLocalY = seatLocalY - seatD / 2 - backT / 2 + 8;
  boxes.push(
    part(object, {
      id: `${object.id}:lumbar`,
      localX: 0,
      localY: backLocalY + 8,
      centerYMm: bottomMm + poleH + seatT + 90,
      widthMm: seatW * 0.78,
      heightMm: 140,
      depthMm: backT * 0.55,
      color: colors.fabricBack,
      edgeColor: colors.fabricEdge,
    }),
    part(object, {
      id: `${object.id}:back`,
      localX: 0,
      localY: backLocalY,
      centerYMm: bottomMm + poleH + seatT + backH * 0.38,
      widthMm: seatW * 0.7,
      heightMm: backH * 0.55,
      depthMm: backT,
      color: colors.fabricBack,
      edgeColor: colors.fabricEdge,
    }),
    part(object, {
      id: `${object.id}:headrest`,
      localX: 0,
      localY: backLocalY,
      centerYMm: bottomMm + heightMm - 70,
      widthMm: seatW * 0.58,
      heightMm: 110,
      depthMm: backT * 0.8,
      color: colors.fabricFill,
      edgeColor: colors.fabricEdge,
    }),
  );

  const armH = 210;
  const armPadT = 40;
  for (const side of [-1, 1] as const) {
    const ax = side * (seatW / 2 + 18);
    boxes.push(
      part(object, {
        id: `${object.id}:arm-post-${side}`,
        localX: ax,
        localY: seatLocalY,
        centerYMm: bottomMm + poleH + armH / 2,
        widthMm: 36,
        heightMm: armH,
        depthMm: 36,
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
      part(object, {
        id: `${object.id}:arm-pad-${side}`,
        localX: ax,
        localY: seatLocalY + 10,
        centerYMm: bottomMm + poleH + armH + armPadT / 2,
        widthMm: 70,
        heightMm: armPadT,
        depthMm: seatD * 0.72,
        color: colors.fabricFill,
        edgeColor: colors.fabricEdge,
      }),
    );
  }
  return boxes;
}

function couchCushionCount(kind: PlanCatalogKind): number {
  return kind === "couch-loveseat" ? 2 : 3;
}

function straightCouchToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const armW = Math.min(160, object.widthMm * 0.1);
  const backT = Math.min(180, object.depthMm * 0.22);
  const baseH = Math.min(180, heightMm * 0.22);
  const seatT = Math.min(160, heightMm * 0.22);
  const seatD = Math.max(MIN_LINE_LENGTH_MM, object.depthMm - backT - 24);
  const backH = Math.max(MIN_LINE_LENGTH_MM, heightMm - baseH);
  const seatLocalY = backT / 2 + 16;
  const cushions = couchCushionCount(object.kind);
  const innerW = Math.max(MIN_LINE_LENGTH_MM, object.widthMm - 2 * armW - 16);
  const gap = 16;
  const cushionW = (innerW - gap * (cushions - 1)) / cushions;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:base`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + baseH / 2,
      widthMm: object.widthMm,
      heightMm: baseH,
      depthMm: object.depthMm,
      color: colors.fabricBack,
      edgeColor: colors.fabricEdge,
    }),
    part(object, {
      id: `${object.id}:back`,
      localX: 0,
      localY: -object.depthMm / 2 + backT / 2,
      centerYMm: bottomMm + baseH + backH / 2,
      widthMm: object.widthMm,
      heightMm: backH,
      depthMm: backT,
      color: colors.fabricBack,
      edgeColor: colors.fabricEdge,
    }),
  ];
  for (const side of [-1, 1] as const) {
    boxes.push(
      part(object, {
        id: `${object.id}:arm-${side}`,
        localX: side * (object.widthMm / 2 - armW / 2),
        localY: seatLocalY,
        centerYMm: bottomMm + baseH + (backH * 0.62) / 2,
        widthMm: armW,
        heightMm: backH * 0.62,
        depthMm: object.depthMm - backT - 8,
        color: colors.fabricFill,
        edgeColor: colors.fabricEdge,
      }),
    );
  }
  for (let i = 0; i < cushions; i += 1) {
    const localX = -innerW / 2 + cushionW / 2 + i * (cushionW + gap);
    boxes.push(
      part(object, {
        id: `${object.id}:seat-${i}`,
        localX,
        localY: seatLocalY,
        centerYMm: bottomMm + baseH + 8 + seatT / 2,
        widthMm: cushionW,
        heightMm: seatT,
        depthMm: seatD,
        color: colors.fabricFill,
        edgeColor: colors.fabricEdge,
      }),
    );
  }
  return boxes;
}

function cornerCouchToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const cut = Math.min(object.widthMm, object.depthMm) * 0.38;
  const backT = Math.min(160, cut * 0.24);
  const baseH = Math.min(180, heightMm * 0.22);
  const seatT = Math.min(160, heightMm * 0.22);
  const backH = Math.max(MIN_LINE_LENGTH_MM, heightMm - baseH);
  const mainW = object.widthMm - cut;
  const returnD = object.depthMm - cut;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:run-a`,
      localX: -cut / 2,
      localY: 0,
      centerYMm: bottomMm + baseH / 2,
      widthMm: mainW,
      heightMm: baseH,
      depthMm: object.depthMm,
      color: colors.fabricBack,
      edgeColor: colors.fabricEdge,
    }),
    part(object, {
      id: `${object.id}:run-b`,
      localX: object.widthMm / 2 - cut / 2,
      localY: cut / 2,
      centerYMm: bottomMm + baseH / 2,
      widthMm: cut,
      heightMm: baseH,
      depthMm: returnD,
      color: colors.fabricBack,
      edgeColor: colors.fabricEdge,
    }),
    part(object, {
      id: `${object.id}:back-a`,
      localX: -cut / 2,
      localY: -object.depthMm / 2 + backT / 2,
      centerYMm: bottomMm + baseH + backH / 2,
      widthMm: mainW,
      heightMm: backH,
      depthMm: backT,
      color: colors.fabricBack,
      edgeColor: colors.fabricEdge,
    }),
    part(object, {
      id: `${object.id}:back-b`,
      localX: object.widthMm / 2 - backT / 2,
      localY: cut / 2,
      centerYMm: bottomMm + baseH + backH / 2,
      widthMm: backT,
      heightMm: backH,
      depthMm: returnD,
      color: colors.fabricBack,
      edgeColor: colors.fabricEdge,
    }),
    part(object, {
      id: `${object.id}:seat-a1`,
      localX: -cut / 2 - mainW * 0.22,
      localY: backT / 2 + 12,
      centerYMm: bottomMm + baseH + 8 + seatT / 2,
      widthMm: mainW * 0.42,
      heightMm: seatT,
      depthMm: object.depthMm - backT - 28,
      color: colors.fabricFill,
      edgeColor: colors.fabricEdge,
    }),
    part(object, {
      id: `${object.id}:seat-a2`,
      localX: -cut / 2 + mainW * 0.2,
      localY: backT / 2 + 12,
      centerYMm: bottomMm + baseH + 8 + seatT / 2,
      widthMm: mainW * 0.42,
      heightMm: seatT,
      depthMm: object.depthMm - backT - 28,
      color: colors.fabricFill,
      edgeColor: colors.fabricEdge,
    }),
    part(object, {
      id: `${object.id}:seat-b`,
      localX: object.widthMm / 2 - cut / 2 - 16,
      localY: cut / 2 + 12,
      centerYMm: bottomMm + baseH + 8 + seatT / 2,
      widthMm: cut - backT - 28,
      heightMm: seatT,
      depthMm: returnD - 36,
      color: colors.fabricFill,
      edgeColor: colors.fabricEdge,
    }),
    part(object, {
      id: `${object.id}:arm-l`,
      localX: -object.widthMm / 2 + 70,
      localY: backT / 2 + 12,
      centerYMm: bottomMm + baseH + (backH * 0.6) / 2,
      widthMm: 140,
      heightMm: backH * 0.6,
      depthMm: object.depthMm * 0.5,
      color: colors.fabricFill,
      edgeColor: colors.fabricEdge,
    }),
  ];
  return boxes;
}

function tableToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const topT = Math.min(50, heightMm * 0.12);
  const leg = Math.min(70, object.widthMm * 0.06, object.depthMm * 0.08);
  const inset = Math.min(80, object.widthMm * 0.08, object.depthMm * 0.1);
  const apronH = Math.min(70, heightMm * 0.12);
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:top`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm - topT / 2,
      widthMm: object.widthMm,
      heightMm: topT,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:apron-w`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm - topT - apronH / 2,
      widthMm: object.widthMm - inset,
      heightMm: apronH,
      depthMm: Math.max(24, object.depthMm - inset * 2),
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
  ];
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      boxes.push(
        part(object, {
          id: `${object.id}:leg-${sx}-${sy}`,
          localX: sx * (object.widthMm / 2 - inset),
          localY: sy * (object.depthMm / 2 - inset),
          centerYMm: bottomMm + (heightMm - topT) / 2,
          widthMm: leg,
          heightMm: heightMm - topT,
          depthMm: leg,
          color: colors.woodFill,
          edgeColor: colors.woodEdge,
        }),
      );
    }
  }
  return boxes;
}

function bedToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const child = object.kind === "bed-child";
  const double = object.kind === "bed-double";
  const frameH = Math.min(220, heightMm * 0.45);
  const mattressT = Math.max(MIN_LINE_LENGTH_MM, heightMm - frameH);
  const headT = Math.min(90, object.depthMm * 0.08);
  const footT = Math.min(50, object.depthMm * 0.05);
  const headH = Math.min(child ? 700 : 900, heightMm * (child ? 1.35 : 1.55));
  const footH = Math.min(headH * 0.55, heightMm * 0.95);
  const pillowD = Math.min(280, object.depthMm * 0.16);
  const pillowW = double ? object.widthMm * 0.38 : object.widthMm * 0.62;
  const woodFill = child ? colors.kidsWoodFill : colors.woodFill;
  const woodEdge = child ? colors.kidsWoodEdge : colors.woodEdge;
  const linenFill = child ? colors.kidsFabricFill : colors.linenFill;
  const linenEdge = child ? colors.kidsFabricEdge : colors.linenEdge;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:frame`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + frameH / 2,
      widthMm: object.widthMm,
      heightMm: frameH,
      depthMm: object.depthMm,
      color: woodFill,
      edgeColor: woodEdge,
    }),
    part(object, {
      id: `${object.id}:mattress`,
      localX: 0,
      localY: (headT - footT) / 2,
      centerYMm: bottomMm + frameH + mattressT / 2,
      widthMm: object.widthMm - 40,
      heightMm: mattressT,
      depthMm: object.depthMm - headT - footT - 16,
      color: linenFill,
      edgeColor: linenEdge,
    }),
    part(object, {
      id: `${object.id}:duvet`,
      localX: 0,
      localY: headT / 2 + pillowD * 0.35,
      centerYMm: bottomMm + frameH + mattressT + 18,
      widthMm: object.widthMm - 60,
      heightMm: 36,
      depthMm: Math.max(MIN_LINE_LENGTH_MM, object.depthMm - headT - pillowD - 80),
      color: child ? colors.kidsAccentFill : colors.linenFill,
      edgeColor: child ? colors.kidsAccentEdge : colors.linenEdge,
    }),
    part(object, {
      id: `${object.id}:head`,
      localX: 0,
      localY: -object.depthMm / 2 + headT / 2,
      centerYMm: bottomMm + headH / 2,
      widthMm: object.widthMm,
      heightMm: headH,
      depthMm: headT,
      color: woodFill,
      edgeColor: woodEdge,
    }),
    part(object, {
      id: `${object.id}:foot`,
      localX: 0,
      localY: object.depthMm / 2 - footT / 2,
      centerYMm: bottomMm + footH / 2,
      widthMm: object.widthMm,
      heightMm: footH,
      depthMm: footT,
      color: woodFill,
      edgeColor: woodEdge,
    }),
  ];
  if (double) {
    boxes.push(
      part(object, {
        id: `${object.id}:pillow-l`,
        localX: -object.widthMm * 0.22,
        localY: -object.depthMm / 2 + headT + pillowD / 2 + 20,
        centerYMm: bottomMm + frameH + mattressT + 40,
        widthMm: pillowW,
        heightMm: 80,
        depthMm: pillowD,
        color: colors.linenFill,
        edgeColor: colors.linenEdge,
      }),
      part(object, {
        id: `${object.id}:pillow-r`,
        localX: object.widthMm * 0.22,
        localY: -object.depthMm / 2 + headT + pillowD / 2 + 20,
        centerYMm: bottomMm + frameH + mattressT + 40,
        widthMm: pillowW,
        heightMm: 80,
        depthMm: pillowD,
        color: colors.linenFill,
        edgeColor: colors.linenEdge,
      }),
    );
  } else {
    boxes.push(
      part(object, {
        id: `${object.id}:pillow`,
        localX: 0,
        localY: -object.depthMm / 2 + headT + pillowD / 2 + 16,
        centerYMm: bottomMm + frameH + mattressT + 40,
        widthMm: pillowW,
        heightMm: child ? 70 : 80,
        depthMm: pillowD,
        color: linenFill,
        edgeColor: linenEdge,
      }),
    );
  }
  if (child) {
    const railH = Math.min(180, heightMm * 0.55);
    const railT = 28;
    for (const sx of [-1, 1] as const) {
      boxes.push(
        part(object, {
          id: `${object.id}:rail-${sx}`,
          localX: sx * (object.widthMm / 2 - railT / 2),
          localY: headT / 2,
          centerYMm: bottomMm + frameH + mattressT + railH / 2,
          widthMm: railT,
          heightMm: railH,
          depthMm: object.depthMm * 0.55,
          color: colors.kidsAccentFill,
          edgeColor: colors.kidsAccentEdge,
        }),
      );
    }
  }
  return boxes;
}

function showerToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const trayH = 70;
  const glassT = 24;
  const glassH = heightMm - trayH;
  const post = 40;
  const doorGap = Math.min(80, object.widthMm * 0.08);
  const glassY = bottomMm + trayH + glassH / 2;
  const halfW = object.widthMm / 2;
  const halfD = object.depthMm / 2;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:tray`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + trayH / 2,
      widthMm: object.widthMm,
      heightMm: trayH,
      depthMm: object.depthMm,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:glass-back`,
      localX: 0,
      localY: -halfD + glassT / 2,
      centerYMm: glassY,
      widthMm: object.widthMm - post,
      heightMm: glassH,
      depthMm: glassT,
      color: colors.glassFill,
      edgeColor: colors.glassEdge,
      material: "glass",
      opacity: 0.28,
    }),
    part(object, {
      id: `${object.id}:glass-l`,
      localX: -halfW + glassT / 2,
      localY: 0,
      centerYMm: glassY,
      widthMm: glassT,
      heightMm: glassH,
      depthMm: object.depthMm - post,
      color: colors.glassFill,
      edgeColor: colors.glassEdge,
      material: "glass",
      opacity: 0.28,
    }),
    part(object, {
      id: `${object.id}:glass-r`,
      localX: halfW - glassT / 2,
      localY: 0,
      centerYMm: glassY,
      widthMm: glassT,
      heightMm: glassH,
      depthMm: object.depthMm - post,
      color: colors.glassFill,
      edgeColor: colors.glassEdge,
      material: "glass",
      opacity: 0.28,
    }),
    part(object, {
      id: `${object.id}:glass-door`,
      localX: doorGap / 2,
      localY: halfD - glassT / 2,
      centerYMm: glassY,
      widthMm: object.widthMm - doorGap - post,
      heightMm: glassH,
      depthMm: glassT,
      color: colors.glassFill,
      edgeColor: colors.glassEdge,
      material: "glass",
      opacity: 0.22,
    }),
  ];
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      boxes.push(
        part(object, {
          id: `${object.id}:post-${sx}-${sy}`,
          localX: sx * (halfW - post / 2),
          localY: sy * (halfD - post / 2),
          centerYMm: glassY,
          widthMm: post,
          heightMm: glassH,
          depthMm: post,
          color: colors.metalFill,
          edgeColor: colors.metalEdge,
          material: "metal",
        }),
      );
    }
  }
  boxes.push(
    part(object, {
      id: `${object.id}:rail-n`,
      localX: 0,
      localY: -halfD + post / 2,
      centerYMm: bottomMm + heightMm - 12,
      widthMm: object.widthMm,
      heightMm: 24,
      depthMm: post,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:rail-s`,
      localX: 0,
      localY: halfD - post / 2,
      centerYMm: bottomMm + heightMm - 12,
      widthMm: object.widthMm,
      heightMm: 24,
      depthMm: post,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:rail-w`,
      localX: -halfW + post / 2,
      localY: 0,
      centerYMm: bottomMm + heightMm - 12,
      widthMm: post,
      heightMm: 24,
      depthMm: object.depthMm,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:rail-e`,
      localX: halfW - post / 2,
      localY: 0,
      centerYMm: bottomMm + heightMm - 12,
      widthMm: post,
      heightMm: 24,
      depthMm: object.depthMm,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:arm`,
      localX: 0,
      localY: -halfD + 180,
      centerYMm: bottomMm + heightMm - 160,
      widthMm: 28,
      heightMm: 28,
      depthMm: 280,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:head`,
      localX: 0,
      localY: -halfD + 300,
      centerYMm: bottomMm + heightMm - 190,
      widthMm: 180,
      heightMm: 24,
      depthMm: 180,
      shape: "cylinder",
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:handle`,
      localX: -object.widthMm / 2 + doorGap + 40,
      localY: halfD + 18,
      centerYMm: bottomMm + trayH + glassH * 0.45,
      widthMm: 18,
      heightMm: 280,
      depthMm: 18,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
  );
  return boxes;
}

function bathtubToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const wallT = Math.min(48, object.depthMm * 0.08);
  const rimT = 28;
  const floorH = 36;
  const innerW = object.widthMm - 2 * wallT;
  const innerD = object.depthMm - 2 * wallT;
  return [
    part(object, {
      id: `${object.id}:floor`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + floorH / 2,
      widthMm: innerW,
      heightMm: floorH,
      depthMm: innerD,
      color: "#c5d0d6",
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:water`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm * 0.38,
      widthMm: innerW - 24,
      heightMm: 20,
      depthMm: innerD - 24,
      color: colors.glassFill,
      edgeColor: colors.glassEdge,
      material: "glass",
      opacity: 0.4,
    }),
    part(object, {
      id: `${object.id}:rim-n`,
      localX: 0,
      localY: -object.depthMm / 2 + wallT / 2,
      centerYMm: bottomMm + heightMm - rimT / 2,
      widthMm: object.widthMm,
      heightMm: rimT,
      depthMm: wallT,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:rim-s`,
      localX: 0,
      localY: object.depthMm / 2 - wallT / 2,
      centerYMm: bottomMm + heightMm - rimT / 2,
      widthMm: object.widthMm,
      heightMm: rimT,
      depthMm: wallT,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:rim-w`,
      localX: -object.widthMm / 2 + wallT / 2,
      localY: 0,
      centerYMm: bottomMm + heightMm - rimT / 2,
      widthMm: wallT,
      heightMm: rimT,
      depthMm: innerD,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:rim-e`,
      localX: object.widthMm / 2 - wallT / 2,
      localY: 0,
      centerYMm: bottomMm + heightMm - rimT / 2,
      widthMm: wallT,
      heightMm: rimT,
      depthMm: innerD,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:wall-n`,
      localX: 0,
      localY: -object.depthMm / 2 + wallT / 2,
      centerYMm: bottomMm + heightMm / 2,
      widthMm: object.widthMm,
      heightMm: heightMm,
      depthMm: wallT,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:wall-s`,
      localX: 0,
      localY: object.depthMm / 2 - wallT / 2,
      centerYMm: bottomMm + heightMm / 2,
      widthMm: object.widthMm,
      heightMm: heightMm,
      depthMm: wallT,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:faucet`,
      localX: -object.widthMm / 2 + 80,
      localY: 0,
      centerYMm: bottomMm + heightMm + 70,
      widthMm: 32,
      heightMm: 140,
      depthMm: 32,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:spout`,
      localX: -object.widthMm / 2 + 140,
      localY: 0,
      centerYMm: bottomMm + heightMm + 120,
      widthMm: 90,
      heightMm: 22,
      depthMm: 22,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
  ];
}

function toiletToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const tankT = Math.min(180, object.depthMm * 0.32);
  const bowlD = object.depthMm - tankT;
  const bowlH = heightMm * 0.48;
  return [
    part(object, {
      id: `${object.id}:bowl`,
      localX: 0,
      localY: tankT / 2,
      centerYMm: bottomMm + bowlH / 2,
      widthMm: object.widthMm * 0.78,
      heightMm: bowlH,
      depthMm: bowlD,
      shape: "cylinder",
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:seat`,
      localX: 0,
      localY: tankT / 2,
      centerYMm: bottomMm + bowlH + 15,
      widthMm: object.widthMm * 0.82,
      heightMm: 30,
      depthMm: bowlD * 0.9,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
    part(object, {
      id: `${object.id}:tank`,
      localX: 0,
      localY: -object.depthMm / 2 + tankT / 2,
      centerYMm: bottomMm + heightMm / 2,
      widthMm: object.widthMm,
      heightMm: heightMm,
      depthMm: tankT,
      color: colors.ceramicFill,
      edgeColor: colors.ceramicEdge,
    }),
  ];
}

function plantToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const potH = heightMm * 0.28;
  const potD = Math.min(object.widthMm, object.depthMm) * 0.5;
  const canopyD = Math.min(object.widthMm, object.depthMm);
  const foliageH = heightMm - potH;
  return [
    part(object, {
      id: `${object.id}:pot`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + potH / 2,
      widthMm: potD,
      heightMm: potH,
      depthMm: potD,
      shape: "cylinder",
      color: colors.terracottaFill,
      edgeColor: colors.terracottaEdge,
    }),
    part(object, {
      id: `${object.id}:canopy`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + potH + foliageH * 0.45,
      widthMm: canopyD * 0.92,
      heightMm: foliageH * 0.7,
      depthMm: canopyD * 0.92,
      shape: "cylinder",
      color: colors.plantFill,
      edgeColor: colors.plantEdge,
    }),
    part(object, {
      id: `${object.id}:canopy-top`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + potH + foliageH * 0.82,
      widthMm: canopyD * 0.62,
      heightMm: foliageH * 0.36,
      depthMm: canopyD * 0.62,
      shape: "cylinder",
      color: colors.plantFill,
      edgeColor: colors.plantEdge,
    }),
  ];
}

function tvToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const screenT = Math.min(70, object.depthMm * 0.22);
  const stand = object.kind !== "tv-wall";
  const boxes: Plan3dBox[] = [];
  if (stand) {
    const standH = Math.min(380, heightMm * 0.4);
    const screenH = heightMm - standH - 20;
    boxes.push(
      part(object, {
        id: `${object.id}:stand`,
        localX: 0,
        localY: 20,
        centerYMm: bottomMm + standH / 2,
        widthMm: object.widthMm,
        heightMm: standH,
        depthMm: object.depthMm - 40,
        color: colors.woodFill,
        edgeColor: colors.woodEdge,
      }),
      part(object, {
        id: `${object.id}:bezel`,
        localX: 0,
        localY: -object.depthMm / 2 + screenT / 2 + 16,
        centerYMm: bottomMm + standH + 20 + screenH / 2,
        widthMm: object.widthMm * 0.92,
        heightMm: screenH,
        depthMm: screenT,
        color: colors.appliancePanel,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
      part(object, {
        id: `${object.id}:screen`,
        localX: 0,
        localY: -object.depthMm / 2 + screenT / 2 + 6,
        centerYMm: bottomMm + standH + 20 + screenH / 2,
        widthMm: object.widthMm * 0.84,
        heightMm: screenH * 0.86,
        depthMm: screenT * 0.5,
        color: colors.screenFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
  } else {
    boxes.push(
      part(object, {
        id: `${object.id}:bezel`,
        localX: 0,
        localY: 0,
        centerYMm: bottomMm + heightMm / 2,
        widthMm: object.widthMm,
        heightMm: heightMm,
        depthMm: Math.min(80, object.depthMm),
        color: colors.appliancePanel,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
      part(object, {
        id: `${object.id}:screen`,
        localX: 0,
        localY: -6,
        centerYMm: bottomMm + heightMm / 2,
        widthMm: object.widthMm * 0.9,
        heightMm: heightMm * 0.86,
        depthMm: Math.min(40, object.depthMm * 0.5),
        color: colors.screenFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
  }
  return boxes;
}

function nightStandToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const topT = 30;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:body`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + (heightMm - topT) / 2,
      widthMm: object.widthMm,
      heightMm: heightMm - topT,
      depthMm: object.depthMm,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
    part(object, {
      id: `${object.id}:top`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm - topT / 2,
      widthMm: object.widthMm + 16,
      heightMm: topT,
      depthMm: object.depthMm + 12,
      color: colors.woodFill,
      edgeColor: colors.woodEdge,
    }),
  ];
  for (const row of [0.32, 0.62] as const) {
    boxes.push(
      part(object, {
        id: `${object.id}:drawer-${row}`,
        localX: 0,
        localY: object.depthMm / 2 + 8,
        centerYMm: bottomMm + heightMm * row,
        widthMm: object.widthMm - 28,
        heightMm: heightMm * 0.22,
        depthMm: 16,
        color: colors.woodFill,
        edgeColor: colors.woodEdge,
      }),
      part(object, {
        id: `${object.id}:knob-${row}`,
        localX: 0,
        localY: object.depthMm / 2 + 22,
        centerYMm: bottomMm + heightMm * row,
        widthMm: 22,
        heightMm: 22,
        depthMm: 18,
        shape: "cylinder",
        color: colors.metalFill,
        edgeColor: colors.metalEdge,
        material: "metal",
      }),
    );
  }
  return boxes;
}

function bunkBedToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const post = 50;
  const mattressT = 140;
  const frameH = 80;
  const lowerY = bottomMm + 80;
  const upperY = bottomMm + heightMm - mattressT - 40;
  const pillowD = Math.min(240, object.depthMm * 0.14);
  const boxes: Plan3dBox[] = [];
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      boxes.push(
        part(object, {
          id: `${object.id}:post-${sx}-${sy}`,
          localX: sx * (object.widthMm / 2 - post / 2),
          localY: sy * (object.depthMm / 2 - post / 2),
          centerYMm: bottomMm + heightMm / 2,
          widthMm: post,
          heightMm: heightMm,
          depthMm: post,
          color: colors.kidsWoodFill,
          edgeColor: colors.kidsWoodEdge,
        }),
      );
    }
  }
  for (const [tag, deckY] of [
    ["lower", lowerY],
    ["upper", upperY],
  ] as const) {
    boxes.push(
      part(object, {
        id: `${object.id}:${tag}-frame`,
        localX: 0,
        localY: 0,
        centerYMm: deckY + frameH / 2,
        widthMm: object.widthMm - 8,
        heightMm: frameH,
        depthMm: object.depthMm - 8,
        color: colors.kidsWoodFill,
        edgeColor: colors.kidsWoodEdge,
      }),
      part(object, {
        id: `${object.id}:${tag}-mattress`,
        localX: 0,
        localY: 0,
        centerYMm: deckY + frameH + mattressT / 2,
        widthMm: object.widthMm - 40,
        heightMm: mattressT,
        depthMm: object.depthMm - 40,
        color: colors.kidsFabricFill,
        edgeColor: colors.kidsFabricEdge,
      }),
      part(object, {
        id: `${object.id}:${tag}-pillow`,
        localX: 0,
        localY: -object.depthMm / 2 + pillowD / 2 + 40,
        centerYMm: deckY + frameH + mattressT + 36,
        widthMm: object.widthMm * 0.55,
        heightMm: 70,
        depthMm: pillowD,
        color: colors.linenFill,
        edgeColor: colors.linenEdge,
      }),
    );
  }
  boxes.push(
    part(object, {
      id: `${object.id}:rail`,
      localX: 0,
      localY: object.depthMm / 2 - 24,
      centerYMm: upperY + frameH + mattressT + 70,
      widthMm: object.widthMm - post * 2,
      heightMm: 140,
      depthMm: 24,
      color: colors.kidsAccentFill,
      edgeColor: colors.kidsAccentEdge,
    }),
  );
  const ladderX = object.widthMm / 2 - 70;
  const ladderY = facingSign(object) * (object.depthMm / 2 + 20);
  boxes.push(
    part(object, {
      id: `${object.id}:ladder-a`,
      localX: ladderX - 40,
      localY: ladderY,
      centerYMm: bottomMm + heightMm * 0.52,
      widthMm: 28,
      heightMm: heightMm * 0.95,
      depthMm: 28,
      color: colors.kidsWoodFill,
      edgeColor: colors.kidsWoodEdge,
    }),
    part(object, {
      id: `${object.id}:ladder-b`,
      localX: ladderX + 40,
      localY: ladderY,
      centerYMm: bottomMm + heightMm * 0.52,
      widthMm: 28,
      heightMm: heightMm * 0.95,
      depthMm: 28,
      color: colors.kidsWoodFill,
      edgeColor: colors.kidsWoodEdge,
    }),
  );
  for (let i = 0; i < 5; i += 1) {
    boxes.push(
      part(object, {
        id: `${object.id}:rung-${i}`,
        localX: ladderX,
        localY: ladderY,
        centerYMm: bottomMm + 180 + i * 240,
        widthMm: 90,
        heightMm: 22,
        depthMm: 28,
        color: colors.kidsWoodFill,
        edgeColor: colors.kidsWoodEdge,
      }),
    );
  }
  return boxes;
}

function tableChildToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const topT = 36;
  const span = Math.min(object.widthMm, object.depthMm);
  return [
    part(object, {
      id: `${object.id}:pedestal`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + (heightMm - topT) / 2,
      widthMm: span * 0.28,
      heightMm: heightMm - topT,
      depthMm: span * 0.28,
      shape: "cylinder",
      color: colors.kidsWoodFill,
      edgeColor: colors.kidsWoodEdge,
    }),
    part(object, {
      id: `${object.id}:top`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm - topT / 2,
      widthMm: span,
      heightMm: topT,
      depthMm: span,
      shape: "cylinder",
      color: colors.kidsAccentFill,
      edgeColor: colors.kidsAccentEdge,
    }),
  ];
}

function chairChildToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const seatT = 36;
  const seatH = Math.min(280, heightMm * 0.42);
  const backT = 42;
  const backH = Math.max(220, heightMm - seatH);
  const leg = 26;
  const inset = 20;
  const boxes: Plan3dBox[] = [];
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      boxes.push(
        part(object, {
          id: `${object.id}:leg-${sx}-${sy}`,
          localX: sx * (object.widthMm / 2 - inset),
          localY: sy * (object.depthMm / 2 - inset),
          centerYMm: bottomMm + seatH / 2,
          widthMm: leg,
          heightMm: seatH,
          depthMm: leg,
          color: colors.kidsWoodFill,
          edgeColor: colors.kidsWoodEdge,
        }),
      );
    }
  }
  boxes.push(
    part(object, {
      id: `${object.id}:seat`,
      localX: 0,
      localY: backT * 0.35,
      centerYMm: bottomMm + seatH + seatT / 2,
      widthMm: object.widthMm * 0.86,
      heightMm: seatT,
      depthMm: object.depthMm * 0.62,
      color: colors.kidsFabricFill,
      edgeColor: colors.kidsFabricEdge,
    }),
    part(object, {
      id: `${object.id}:back`,
      localX: 0,
      localY: -object.depthMm / 2 + backT / 2,
      centerYMm: bottomMm + seatH + backH / 2,
      widthMm: object.widthMm * 0.78,
      heightMm: backH,
      depthMm: backT,
      color: colors.kidsAccentFill,
      edgeColor: colors.kidsAccentEdge,
    }),
  );
  return boxes;
}

function deskChildToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const topT = 36;
  const hutchH = Math.min(280, heightMm * 0.4);
  const hutchD = Math.min(120, object.depthMm * 0.22);
  const leg = Math.min(50, object.widthMm * 0.06, object.depthMm * 0.08);
  const inset = Math.min(70, object.widthMm * 0.08, object.depthMm * 0.1);
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:top`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + heightMm - topT / 2,
      widthMm: object.widthMm,
      heightMm: topT,
      depthMm: object.depthMm,
      color: colors.kidsWoodFill,
      edgeColor: colors.kidsWoodEdge,
    }),
    part(object, {
      id: `${object.id}:hutch`,
      localX: 0,
      localY: -object.depthMm / 2 + hutchD / 2,
      centerYMm: bottomMm + heightMm + hutchH / 2,
      widthMm: object.widthMm,
      heightMm: hutchH,
      depthMm: hutchD,
      color: colors.kidsWoodFill,
      edgeColor: colors.kidsWoodEdge,
    }),
    part(object, {
      id: `${object.id}:hutch-div`,
      localX: 0,
      localY: -object.depthMm / 2 + hutchD / 2,
      centerYMm: bottomMm + heightMm + hutchH / 2,
      widthMm: 16,
      heightMm: hutchH - 16,
      depthMm: hutchD - 8,
      color: colors.kidsAccentFill,
      edgeColor: colors.kidsAccentEdge,
    }),
    part(object, {
      id: `${object.id}:cubby-l`,
      localX: -object.widthMm * 0.22,
      localY: -object.depthMm / 2 + hutchD + 6,
      centerYMm: bottomMm + heightMm + hutchH * 0.48,
      widthMm: object.widthMm * 0.36,
      heightMm: hutchH * 0.62,
      depthMm: 12,
      color: colors.appliancePanel,
      edgeColor: colors.kidsWoodEdge,
    }),
    part(object, {
      id: `${object.id}:cubby-r`,
      localX: object.widthMm * 0.22,
      localY: -object.depthMm / 2 + hutchD + 6,
      centerYMm: bottomMm + heightMm + hutchH * 0.48,
      widthMm: object.widthMm * 0.36,
      heightMm: hutchH * 0.62,
      depthMm: 12,
      color: colors.appliancePanel,
      edgeColor: colors.kidsWoodEdge,
    }),
  ];
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      boxes.push(
        part(object, {
          id: `${object.id}:leg-${sx}-${sy}`,
          localX: sx * (object.widthMm / 2 - inset),
          localY: sy * (object.depthMm / 2 - inset),
          centerYMm: bottomMm + (heightMm - topT) / 2,
          widthMm: leg,
          heightMm: heightMm - topT,
          depthMm: leg,
          color: colors.kidsWoodFill,
          edgeColor: colors.kidsWoodEdge,
        }),
      );
    }
  }
  return boxes;
}

function toyChestToBoxes(object: PlanObject): Plan3dBox[] {
  const bottomMm = object3dBottomMm(object);
  const heightMm = objectBodyHeightMm(object);
  const colors = PLAN_3D_COLORS;
  const lidT = 28;
  const foot = 40;
  const bodyH = heightMm - lidT - foot;
  const boxes: Plan3dBox[] = [
    part(object, {
      id: `${object.id}:body`,
      localX: 0,
      localY: 0,
      centerYMm: bottomMm + foot + bodyH / 2,
      widthMm: object.widthMm,
      heightMm: bodyH,
      depthMm: object.depthMm,
      color: colors.kidsWoodFill,
      edgeColor: colors.kidsWoodEdge,
    }),
    part(object, {
      id: `${object.id}:lid`,
      localX: 0,
      localY: -object.depthMm * 0.18,
      centerYMm: bottomMm + foot + bodyH + lidT / 2 + 24,
      widthMm: object.widthMm + 16,
      heightMm: lidT,
      depthMm: object.depthMm + 20,
      rotationYOffset: 0.42,
      color: colors.kidsLidFill,
      edgeColor: colors.kidsWoodEdge,
    }),
    part(object, {
      id: `${object.id}:handle`,
      localX: 0,
      localY: object.depthMm / 2 + 12,
      centerYMm: bottomMm + foot + bodyH * 0.55,
      widthMm: 90,
      heightMm: 18,
      depthMm: 18,
      color: colors.metalFill,
      edgeColor: colors.metalEdge,
      material: "metal",
    }),
    part(object, {
      id: `${object.id}:toy`,
      localX: -object.widthMm * 0.12,
      localY: 0,
      centerYMm: bottomMm + foot + bodyH + 50,
      widthMm: 90,
      heightMm: 90,
      depthMm: 90,
      color: colors.kidsAccentFill,
      edgeColor: colors.kidsAccentEdge,
    }),
  ];
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      boxes.push(
        part(object, {
          id: `${object.id}:foot-${sx}-${sy}`,
          localX: sx * (object.widthMm / 2 - 30),
          localY: sy * (object.depthMm / 2 - 30),
          centerYMm: bottomMm + foot / 2,
          widthMm: 36,
          heightMm: foot,
          depthMm: 36,
          color: colors.kidsWoodFill,
          edgeColor: colors.kidsWoodEdge,
        }),
      );
    }
  }
  return boxes;
}

export function furnitureToBoxes(object: PlanObject): Plan3dBox[] {
  switch (object.kind) {
    case "chair":
      return chairToBoxes(object);
    case "office-chair":
      return officeChairToBoxes(object);
    case "chair-child":
      return chairChildToBoxes(object);
    case "couch":
    case "couch-loveseat":
      return straightCouchToBoxes(object);
    case "couch-corner":
      return cornerCouchToBoxes(object);
    case "table":
    case "coffee-table":
      return tableToBoxes(object);
    case "table-child":
      return tableChildToBoxes(object);
    case "desk-child":
      return deskChildToBoxes(object);
    case "night-stand":
      return nightStandToBoxes(object);
    case "toy-chest":
      return toyChestToBoxes(object);
    case "bed":
    case "bed-double":
    case "bed-child":
      return bedToBoxes(object);
    case "bunk-bed":
      return bunkBedToBoxes(object);
    case "shower":
      return showerToBoxes(object);
    case "bathtub":
      return bathtubToBoxes(object);
    case "toilet":
      return toiletToBoxes(object);
    case "plant":
      return plantToBoxes(object);
    case "tv-stand":
    case "tv-on-stand":
    case "tv-wall":
      return tvToBoxes(object);
    default:
      return [];
  }
}
