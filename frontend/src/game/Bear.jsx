import { memo, Suspense, useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { BEAR_COLORS, BEAR_MODEL_URL } from './catalog.js';

// Shared geometries and materials: there can be hundreds of bears on screen.
const sphere = new THREE.SphereGeometry(1, 20, 16);
const torus = new THREE.TorusGeometry(0.2, 0.045, 8, 24);
const dark = new THREE.MeshStandardMaterial({ color: '#1d1b1e', roughness: 0.35 });
const ribbon = new THREE.MeshStandardMaterial({ color: '#d7263d', roughness: 0.5 });
const tag = new THREE.MeshStandardMaterial({ color: '#e9c46a', metalness: 0.6, roughness: 0.3 });

const materialCache = new Map();
function furMaterials(color) {
  if (!materialCache.has(color)) {
    const base = new THREE.Color(BEAR_COLORS[color]?.hex ?? '#ffffff');
    const light = base.clone().lerp(new THREE.Color('#ffffff'), 0.45);
    const inner = base.clone().lerp(new THREE.Color('#f4b6b6'), 0.35);
    materialCache.set(color, {
      fur: new THREE.MeshStandardMaterial({ color: base, roughness: 0.95 }),
      light: new THREE.MeshStandardMaterial({ color: light, roughness: 0.95 }),
      inner: new THREE.MeshStandardMaterial({ color: inner, roughness: 0.95 }),
    });
  }
  return materialCache.get(color);
}

function Blob({ material, position, scale }) {
  return <mesh geometry={sphere} material={material} position={position} scale={scale} castShadow />;
}

/** A plush bear built from spheres, about 1.15 units tall, facing +Z. */
function ProceduralBear({ color }) {
  const m = furMaterials(color);
  const original = BEAR_COLORS[color]?.original;
  return (
    <group>
      {/* body and belly */}
      <Blob material={m.fur} position={[0, 0.38, 0]} scale={[0.3, 0.34, 0.27]} />
      <Blob material={m.light} position={[0, 0.36, 0.13]} scale={[0.19, 0.22, 0.15]} />
      {/* legs */}
      <Blob material={m.fur} position={[-0.16, 0.1, 0.1]} scale={[0.11, 0.1, 0.14]} />
      <Blob material={m.fur} position={[0.16, 0.1, 0.1]} scale={[0.11, 0.1, 0.14]} />
      <Blob material={m.light} position={[-0.16, 0.09, 0.22]} scale={[0.07, 0.07, 0.03]} />
      <Blob material={m.light} position={[0.16, 0.09, 0.22]} scale={[0.07, 0.07, 0.03]} />
      {/* arms */}
      <Blob material={m.fur} position={[-0.28, 0.45, 0.06]} scale={[0.09, 0.16, 0.09]} />
      <Blob material={m.fur} position={[0.28, 0.45, 0.06]} scale={[0.09, 0.16, 0.09]} />
      {/* head */}
      <Blob material={m.fur} position={[0, 0.85, 0]} scale={[0.26, 0.24, 0.23]} />
      <Blob material={m.light} position={[0, 0.8, 0.19]} scale={[0.11, 0.08, 0.08]} />
      <Blob material={dark} position={[0, 0.84, 0.265]} scale={[0.04, 0.03, 0.025]} />
      <Blob material={dark} position={[-0.09, 0.9, 0.2]} scale={[0.028, 0.032, 0.02]} />
      <Blob material={dark} position={[0.09, 0.9, 0.2]} scale={[0.028, 0.032, 0.02]} />
      {/* ears */}
      <Blob material={m.fur} position={[-0.18, 1.05, -0.02]} scale={[0.085, 0.085, 0.05]} />
      <Blob material={m.fur} position={[0.18, 1.05, -0.02]} scale={[0.085, 0.085, 0.05]} />
      <Blob material={m.inner} position={[-0.18, 1.05, 0.015]} scale={[0.05, 0.05, 0.025]} />
      <Blob material={m.inner} position={[0.18, 1.05, 0.015]} scale={[0.05, 0.05, 0.025]} />
      {original && (
        <>
          {/* the real Wolly has a red ribbon and a gold ear tag */}
          <mesh geometry={torus} material={ribbon} position={[0, 0.64, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.6]} />
          <Blob material={ribbon} position={[-0.06, 0.64, 0.2]} scale={[0.06, 0.045, 0.03]} />
          <Blob material={ribbon} position={[0.06, 0.64, 0.2]} scale={[0.06, 0.045, 0.03]} />
          <Blob material={tag} position={[0.24, 1.0, 0.02]} scale={[0.03, 0.03, 0.012]} />
        </>
      )}
    </group>
  );
}

/** Loads the user's mesh (BEAR_MODEL_URL) and tints it per color. */
function MeshBear({ color }) {
  const { scene } = useGLTF(BEAR_MODEL_URL);
  const clone = useMemo(() => {
    const c = scene.clone(true);
    const tint = new THREE.Color(BEAR_COLORS[color]?.hex ?? '#ffffff');
    c.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.material = o.material.clone();
        if (o.material.color) o.material.color.multiply(tint);
      }
    });
    return c;
  }, [scene, color]);
  return <primitive object={clone} />;
}

export const Bear = memo(function Bear({ color, ...props }) {
  return (
    <group {...props}>
      {BEAR_MODEL_URL ? (
        <Suspense fallback={<ProceduralBear color={color} />}>
          <MeshBear color={color} />
        </Suspense>
      ) : (
        <ProceduralBear color={color} />
      )}
    </group>
  );
});
