"use client";

import { Edges, OrbitControls, useTexture, type EdgesRef } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Material,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
  type Mesh,
  type Object3D,
} from "three";

import {
  coveringImageUrl,
  type FloorCovering,
} from "@/lib/floor-coverings";
import {
  closestDistanceToBoxM,
  drawingTo3dBoxes,
  MM_TO_M,
  PLAN_3D_COLORS,
  type Plan3dBox,
  type Plan3dDisplayMode,
  type Plan3dWedgeHighZ,
  wallOpacityFromDistanceM,
} from "@/lib/plan-3d-scene";
import type { PlanDrawingDocument } from "@/lib/plan-drawing";
import { resolveRooms, type ResolvedPlanRoom } from "@/lib/plan-rooms";

type Plan3dViewportProps = {
  drawing: PlanDrawingDocument;
  mode: Plan3dDisplayMode;
  groundColor: string;
  coverings?: readonly FloorCovering[];
  onWebGLError?: (message: string) => void;
};

const ROOM_FLOOR_Y_M = 2 * MM_TO_M;

type SceneFocus = {
  target: [number, number, number];
  groundSize: number;
  cameraPosition: [number, number, number];
};

function focusFromBoxes(boxes: Plan3dBox[]): SceneFocus {
  const fallback: SceneFocus = {
    target: [0, 1.25, 0],
    groundSize: 20,
    cameraPosition: [8, 6, 8],
  };
  if (boxes.length === 0) {
    return fallback;
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const box of boxes) {
    const cos = Math.abs(Math.cos(box.rotationY));
    const sin = Math.abs(Math.sin(box.rotationY));
    const halfX = (cos * box.size.x + sin * box.size.z) / 2;
    const halfZ = (sin * box.size.x + cos * box.size.z) / 2;
    const halfY = box.size.y / 2;
    minX = Math.min(minX, box.position.x - halfX);
    maxX = Math.max(maxX, box.position.x + halfX);
    minY = Math.min(minY, box.position.y - halfY);
    maxY = Math.max(maxY, box.position.y + halfY);
    minZ = Math.min(minZ, box.position.z - halfZ);
    maxZ = Math.max(maxZ, box.position.z + halfZ);
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  const span = Math.max(maxX - minX, maxZ - minZ, 4);
  const dist = span * 1.1;

  return {
    target: [cx, cy, cz],
    groundSize: Math.max(span * 1.4, 10),
    cameraPosition: [
      cx + dist * 0.65,
      Math.max(cy + dist * 0.45, 2),
      cz + dist * 0.65,
    ],
  };
}

function WebGLContextGuard({
  onWebGLError,
}: {
  onWebGLError?: (message: string) => void;
}) {
  const { gl } = useThree();

  React.useEffect(() => {
    const canvas = gl.domElement;
    const onLost = (event: Event) => {
      event.preventDefault();
      onWebGLError?.(
        "WebGL context was lost. Close the 3D view and try again.",
      );
    };
    canvas.addEventListener("webglcontextlost", onLost);
    return () => {
      canvas.removeEventListener("webglcontextlost", onLost);
    };
  }, [gl, onWebGLError]);

  return null;
}

function CameraRig({ focus }: { focus: SceneFocus }) {
  const { camera } = useThree();

  React.useLayoutEffect(() => {
    camera.position.set(...focus.cameraPosition);
    camera.lookAt(...focus.target);
    camera.updateProjectionMatrix();
  }, [camera, focus]);

  return null;
}

function createWedgeGeometry(
  width: number,
  height: number,
  depth: number,
  highZ: Plan3dWedgeHighZ,
): BufferGeometry {
  const hx = width / 2;
  const hy = height / 2;
  const hz = depth / 2;
  const zHigh = highZ === "pos" ? hz : -hz;
  const zLow = -zHigh;

  const positions = new Float32Array([
    -hx,
    -hy,
    zLow,
    hx,
    -hy,
    zLow,
    -hx,
    -hy,
    zHigh,
    hx,
    -hy,
    zHigh,
    -hx,
    hy,
    zHigh,
    hx,
    hy,
    zHigh,
  ]);

  const highPos = highZ === "pos";
  const indices = highPos
    ? [0, 2, 3, 0, 3, 1, 2, 3, 5, 2, 5, 4, 0, 1, 5, 0, 5, 4, 0, 4, 2, 1, 3, 5]
    : [0, 3, 2, 0, 1, 3, 3, 2, 4, 3, 4, 5, 1, 0, 4, 1, 4, 5, 0, 2, 4, 1, 5, 3];

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function applyWallFadeOpacity(
  target: Object3D,
  material: Material,
  opacity: number,
) {
  if (opacity <= 0) {
    target.visible = false;
    return;
  }
  target.visible = true;
  material.opacity = opacity;
  if (opacity >= 1) {
    material.transparent = false;
    material.depthWrite = true;
  } else {
    material.transparent = true;
    material.depthWrite = false;
  }
}

function SceneBox({ box, mode }: { box: Plan3dBox; mode: Plan3dDisplayMode }) {
  const isWall = box.source === "wall";
  const isGlass = box.material === "glass";
  const fill =
    box.color ??
    (isWall ? PLAN_3D_COLORS.wallFill : PLAN_3D_COLORS.objectFill);
  const edge =
    box.edgeColor ??
    (isWall ? PLAN_3D_COLORS.wallEdge : PLAN_3D_COLORS.objectEdge);
  const meshRef = React.useRef<Mesh>(null);
  const edgesRef = React.useRef<EdgesRef>(null);
  const isWedge = box.shape === "wedge";
  const isCylinder = box.shape === "cylinder";
  const wedgeGeometry = React.useMemo(() => {
    if (!isWedge) {
      return null;
    }
    return createWedgeGeometry(
      box.size.x,
      box.size.y,
      box.size.z,
      box.wedgeHighZ === "neg" ? "neg" : "pos",
    );
  }, [isWedge, box.size.x, box.size.y, box.size.z, box.wedgeHighZ]);

  React.useEffect(() => {
    return () => {
      wedgeGeometry?.dispose();
    };
  }, [wedgeGeometry]);

  useFrame(({ camera }) => {
    if (mode !== "filled" || !isWall) {
      return;
    }
    const mesh = meshRef.current;
    if (!mesh || !(mesh.material instanceof Material)) {
      return;
    }
    const opacity = wallOpacityFromDistanceM(
      closestDistanceToBoxM(camera.position, box),
    );
    applyWallFadeOpacity(mesh, mesh.material, opacity);
    const edges = edgesRef.current;
    if (edges && edges.material instanceof Material) {
      applyWallFadeOpacity(edges, edges.material, opacity);
    }
  });

  const geometry = isWedge ? (
    wedgeGeometry ? (
      <primitive object={wedgeGeometry} attach="geometry" />
    ) : null
  ) : isCylinder ? (
    <cylinderGeometry
      args={[box.size.x / 2, box.size.x / 2, box.size.y, 16]}
    />
  ) : (
    <boxGeometry args={[box.size.x, box.size.y, box.size.z]} />
  );

  const glassOpacity = box.opacity ?? 0.28;

  if (mode === "wireframe") {
    return (
      <mesh
        position={[box.position.x, box.position.y, box.position.z]}
        rotation={[0, box.rotationY, 0]}
      >
        {geometry}
        <meshBasicMaterial color={fill} wireframe />
      </mesh>
    );
  }

  return (
    <mesh
      ref={meshRef}
      position={[box.position.x, box.position.y, box.position.z]}
      rotation={[0, box.rotationY, 0]}
      renderOrder={isGlass ? 4 : isWall ? 2 : 1}
    >
      {geometry}
      <meshLambertMaterial
        color={fill}
        transparent={isGlass}
        opacity={isGlass ? glassOpacity : 1}
        depthWrite={!isGlass}
        side={isWall || isWedge || isGlass ? DoubleSide : undefined}
      />
      <Edges ref={edgesRef} color={edge} />
    </mesh>
  );
}

function flipIndexWinding(geometry: BufferGeometry) {
  const index = geometry.getIndex();
  if (index === null) {
    return;
  }
  const next = Array.from(index.array);
  for (let i = 0; i < next.length; i += 3) {
    const b = next[i + 1];
    const c = next[i + 2];
    if (b === undefined || c === undefined) {
      continue;
    }
    next[i + 1] = c;
    next[i + 2] = b;
  }
  geometry.setIndex(next);
}

function createRoomFloorGeometry(
  polygon: readonly { x: number; y: number }[],
  tileWidthMm: number,
  tileHeightMm: number,
): BufferGeometry | null {
  if (polygon.length < 3) {
    return null;
  }
  const first = polygon[0];
  if (first === undefined) {
    return null;
  }
  const shape = new Shape();
  shape.moveTo(first.x, first.y);
  for (let index = 1; index < polygon.length; index += 1) {
    const point = polygon[index];
    if (point === undefined) {
      continue;
    }
    shape.lineTo(point.x, point.y);
  }
  shape.closePath();
  const geometry = new ShapeGeometry(shape);
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  if (position === undefined || uv === undefined) {
    geometry.dispose();
    return null;
  }
  const tileW = Math.max(tileWidthMm, 1);
  const tileH = Math.max(tileHeightMm, 1);
  for (let index = 0; index < position.count; index += 1) {
    const px = position.getX(index);
    const py = position.getY(index);
    position.setXYZ(index, px * MM_TO_M, ROOM_FLOOR_Y_M, py * MM_TO_M);
    uv.setXY(index, px / tileW, py / tileH);
  }
  position.needsUpdate = true;
  uv.needsUpdate = true;
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute("normal");
  if (normals !== undefined) {
    let sumY = 0;
    for (let index = 0; index < normals.count; index += 1) {
      sumY += normals.getY(index);
    }
    if (sumY < 0) {
      flipIndexWinding(geometry);
      geometry.computeVertexNormals();
    }
  }
  return geometry;
}

function TexturedRoomFloorMesh({
  geometry,
  url,
}: {
  geometry: BufferGeometry;
  url: string;
}) {
  const texture = useTexture(url);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  return (
    <mesh geometry={geometry} renderOrder={0}>
      <meshLambertMaterial
        key={url}
        color="#ffffff"
        map={texture}
        side={DoubleSide}
      />
    </mesh>
  );
}

function RoomFloorMesh({
  room,
  covering,
  mode,
  groundColor,
}: {
  room: ResolvedPlanRoom;
  covering: FloorCovering | null;
  mode: Plan3dDisplayMode;
  groundColor: string;
}) {
  const tileWidthMm = covering?.tileWidthMm ?? 1200;
  const tileHeightMm = covering?.tileHeightMm ?? 200;
  const geometry = React.useMemo(() => {
    if (room.polygon === null) {
      return null;
    }
    return createRoomFloorGeometry(room.polygon, tileWidthMm, tileHeightMm);
  }, [room.polygon, tileWidthMm, tileHeightMm]);

  React.useEffect(() => {
    return () => {
      geometry?.dispose();
    };
  }, [geometry]);

  if (geometry === null) {
    return null;
  }

  const fillColor = covering === null ? groundColor : PLAN_3D_COLORS.groundFill;

  if (mode === "wireframe") {
    return (
      <mesh geometry={geometry} renderOrder={0}>
        <meshBasicMaterial color={PLAN_3D_COLORS.groundWire} wireframe />
      </mesh>
    );
  }

  if (covering === null) {
    return (
      <mesh geometry={geometry} renderOrder={0}>
        <meshLambertMaterial color={fillColor} side={DoubleSide} />
      </mesh>
    );
  }

  return (
    <React.Suspense
      fallback={
        <mesh geometry={geometry} renderOrder={0}>
          <meshLambertMaterial color={fillColor} side={DoubleSide} />
        </mesh>
      }
    >
      <TexturedRoomFloorMesh
        geometry={geometry}
        url={coveringImageUrl(covering.id)}
      />
    </React.Suspense>
  );
}

function RoomFloors({
  rooms,
  coverings,
  mode,
  groundColor,
}: {
  rooms: readonly ResolvedPlanRoom[];
  coverings: readonly FloorCovering[];
  mode: Plan3dDisplayMode;
  groundColor: string;
}) {
  const coveringById = React.useMemo(() => {
    const map = new Map<number, FloorCovering>();
    for (const covering of coverings) {
      map.set(covering.id, covering);
    }
    return map;
  }, [coverings]);

  return (
    <>
      {rooms.map((room) => {
        if (room.polygon === null) {
          return null;
        }
        const covering =
          room.coveringId !== null
            ? (coveringById.get(room.coveringId) ?? null)
            : null;
        return (
          <RoomFloorMesh
            key={room.id}
            room={room}
            covering={covering}
            mode={mode}
            groundColor={groundColor}
          />
        );
      })}
    </>
  );
}

function GroundPlane({
  focus,
  mode,
  groundColor,
}: {
  focus: SceneFocus;
  mode: Plan3dDisplayMode;
  groundColor: string;
}) {
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[focus.target[0], 0, focus.target[2]]}
    >
      <planeGeometry args={[focus.groundSize, focus.groundSize]} />
      {mode === "wireframe" ? (
        <meshBasicMaterial color={PLAN_3D_COLORS.groundWire} wireframe />
      ) : (
        <meshLambertMaterial color={groundColor} />
      )}
    </mesh>
  );
}

function Scene({
  boxes,
  focus,
  mode,
  groundColor,
  rooms,
  coverings,
  onWebGLError,
}: {
  boxes: Plan3dBox[];
  focus: SceneFocus;
  mode: Plan3dDisplayMode;
  groundColor: string;
  rooms: readonly ResolvedPlanRoom[];
  coverings: readonly FloorCovering[];
  onWebGLError?: (message: string) => void;
}) {
  return (
    <>
      <WebGLContextGuard onWebGLError={onWebGLError} />
      <CameraRig focus={focus} />
      {mode === "filled" ? (
        <>
          <ambientLight intensity={0.55} />
          <directionalLight position={[8, 12, 6]} intensity={0.85} />
        </>
      ) : null}
      <GroundPlane focus={focus} mode={mode} groundColor={groundColor} />
      <RoomFloors
        rooms={rooms}
        coverings={coverings}
        mode={mode}
        groundColor={groundColor}
      />
      {boxes.map((box) => (
        <SceneBox key={box.id} box={box} mode={mode} />
      ))}
      <OrbitControls
        makeDefault
        target={focus.target}
        minPolarAngle={0.12}
        maxPolarAngle={Math.PI / 2 - 0.04}
      />
    </>
  );
}

const SCENE_BUILD_FAILED_MESSAGE =
  "Could not build the 3D scene from this floor plan.";

export function Plan3dViewport({
  drawing,
  mode,
  groundColor,
  coverings = [],
  onWebGLError,
}: Plan3dViewportProps) {
  const sceneBuild = React.useMemo(() => {
    try {
      return { boxes: drawingTo3dBoxes(drawing), error: null };
    } catch (error) {
      console.error("plan3d:", error);
      return { boxes: [] as Plan3dBox[], error: SCENE_BUILD_FAILED_MESSAGE };
    }
  }, [drawing]);

  React.useEffect(() => {
    if (sceneBuild.error !== null) {
      onWebGLError?.(sceneBuild.error);
    }
  }, [onWebGLError, sceneBuild.error]);

  const boxes = sceneBuild.boxes;
  const focus = React.useMemo(() => focusFromBoxes(boxes), [boxes]);
  const rooms = React.useMemo(
    () => resolveRooms(drawing.rooms ?? [], drawing.lines),
    [drawing.rooms, drawing.lines],
  );

  return (
    <Canvas
      className="h-full w-full"
      gl={{ alpha: true, antialias: true }}
      camera={{ fov: 50, near: 0.1, far: 500 }}
    >
      <Scene
        boxes={boxes}
        focus={focus}
        mode={mode}
        groundColor={groundColor}
        rooms={rooms}
        coverings={coverings}
        onWebGLError={onWebGLError}
      />
    </Canvas>
  );
}
