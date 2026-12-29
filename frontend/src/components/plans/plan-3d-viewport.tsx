"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import * as React from "react";

import { drawingTo3dBoxes, type Plan3dBox } from "@/lib/plan-3d-scene";
import type { PlanDrawingDocument } from "@/lib/plan-drawing";

type Plan3dViewportProps = {
  drawing: PlanDrawingDocument;
  onWebGLError?: (message: string) => void;
};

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

function WireframeBox({ box }: { box: Plan3dBox }) {
  const color = box.source === "wall" ? "#94a3b8" : "#cbd5e1";

  return (
    <mesh
      position={[box.position.x, box.position.y, box.position.z]}
      rotation={[0, box.rotationY, 0]}
    >
      <boxGeometry args={[box.size.x, box.size.y, box.size.z]} />
      <meshBasicMaterial color={color} wireframe />
    </mesh>
  );
}

function Scene({
  boxes,
  focus,
  onWebGLError,
}: {
  boxes: Plan3dBox[];
  focus: SceneFocus;
  onWebGLError?: (message: string) => void;
}) {
  return (
    <>
      <WebGLContextGuard onWebGLError={onWebGLError} />
      <CameraRig focus={focus} />
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[focus.target[0], 0, focus.target[2]]}
      >
        <planeGeometry args={[focus.groundSize, focus.groundSize]} />
        <meshBasicMaterial color="#475569" wireframe />
      </mesh>
      {boxes.map((box) => (
        <WireframeBox key={box.id} box={box} />
      ))}
      <OrbitControls makeDefault target={focus.target} />
    </>
  );
}

export function Plan3dViewport({ drawing, onWebGLError }: Plan3dViewportProps) {
  const boxes = React.useMemo(() => drawingTo3dBoxes(drawing), [drawing]);
  const focus = React.useMemo(() => focusFromBoxes(boxes), [boxes]);

  return (
    <Canvas className="h-full w-full" camera={{ fov: 50 }}>
      <Scene boxes={boxes} focus={focus} onWebGLError={onWebGLError} />
    </Canvas>
  );
}
