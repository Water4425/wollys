import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { DOOR_X, FURNITURE, PLOT, STORE_Z0 } from './catalog.js';
import { footprint } from './engine.js';
import { Bear } from './Bear.jsx';

// World units are metres; one grid cell is 1 × 1. The lot spans x 0..width, z 0..depth; the store
// is the land you own on it. The front wall with the door is at z = depth (the street side); the
// home is at the back left, behind z = STORE_Z0.

const WALL_H = 0.7;
const WALL_T = 0.1;
const HOME = { x0: 0, x1: 4.5, z0: -4, z1: 0 };
const CLICK_SLOP = 5; // pixels a pointer may move and still count as a click (not a camera drag)

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
const M = {
  wood: mat('#c89f73'),
  woodDark: mat('#8a5f3c'),
  wall: mat('#f4e9dc'),
  wallTrim: mat('#d9a5a0'),
  homeFloor: mat('#b98d63'),
  grass: mat('#9cc47f', { roughness: 1 }),
  sidewalk: mat('#cfcac2', { roughness: 1 }),
  street: mat('#4b4d55', { roughness: 1 }),
  stripe: mat('#f2f0e6'),
  counter: mat('#e8b4bc'),
  metal: mat('#5d6470', { metalness: 0.4, roughness: 0.4 }),
  screen: mat('#9fd8ff', { emissive: '#4fa8e0', emissiveIntensity: 0.6 }),
  screenHover: mat('#d8f2ff', { emissive: '#8fd0ff', emissiveIntensity: 1.2 }),
  bedding: mat('#f3c6d3'),
  pillow: mat('#ffffff'),
  cardboard: mat('#c79a5b'),
  tape: mat('#e9d8a6'),
  pot: mat('#c2643c'),
  leaf: mat('#4f9a55'),
  leafLight: mat('#6dbb6a'),
  staffShirt: mat('#e05780'),
  guardShirt: mat('#26324a'),
  cleanerShirt: mat('#3f9b7a'),
  paper: mat('#f4f1e8'),
  gate: mat('#dfe5ea', { metalness: 0.3, roughness: 0.35 }),
  alarmOff: mat('#7a8a96', { emissive: '#3a4650', emissiveIntensity: 0.4 }),
  alarmOn: mat('#ff3b3b', { emissive: '#ff2020', emissiveIntensity: 2 }),
  wrapper: mat('#e9a23b'),
  pants: mat('#3b4252'),
  hair: mat('#4a3426'),
  tableTop: mat('#f6e7d8'),
};

const box = new THREE.BoxGeometry(1, 1, 1);
const sphere = new THREE.SphereGeometry(1, 16, 12);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);

function Box({ material, position, scale, ...rest }) {
  return <mesh geometry={box} material={material} position={position} scale={scale} castShadow receiveShadow {...rest} />;
}

/** True when a pointer event was a click and not the end of a camera drag. */
const isClick = (e) => (e.delta ?? 0) <= CLICK_SLOP;

// ---------- labels ----------

/**
 * A text label that always faces the camera: a sprite with a canvas texture.
 * (drei <Html> would mount a separate React root per label, which breaks under StrictMode.)
 */
function Label({ text, position, height = 0.42, bg = 'rgba(255,250,244,0.94)', fg = '#3d2c29', bounce = false }) {
  const ref = useRef();
  const { tex, aspect } = useMemo(() => {
    const px = 64;
    const font = `bold ${Math.round(px * 0.55)}px "Trebuchet MS", system-ui, sans-serif`;
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d');
    g.font = font;
    const w = Math.ceil(g.measureText(text).width + px * 0.8);
    canvas.width = w;
    canvas.height = px;
    g.font = font;
    g.fillStyle = bg;
    g.strokeStyle = 'rgba(120, 90, 60, 0.35)';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(2, 2, w - 4, px - 4, (px - 4) / 2);
    g.fill();
    g.stroke();
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, px / 2 + 2);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return { tex: t, aspect: w / px };
  }, [text, bg, fg]);
  useEffect(() => () => tex.dispose(), [tex]);
  useFrame(({ clock }) => {
    if (bounce && ref.current) ref.current.position.y = position[1] + Math.abs(Math.sin(clock.elapsedTime * 5)) * 0.15;
  });
  return (
    <sprite ref={ref} position={position} scale={[height * aspect, height, 1]} renderOrder={10}>
      <spriteMaterial map={tex} depthTest={false} transparent toneMapped={false} />
    </sprite>
  );
}

// ---------- floor ----------

/**
 * The whole lot as one canvas texture: checker tiles on land you own (reserved cells in yellow),
 * a dashed outline on plots for sale next to the store, and nothing (grass shows through) elsewhere.
 */
function useFloorTexture(game, width, depth, landKey) {
  return useMemo(() => {
    const px = 64;
    const canvas = document.createElement('canvas');
    canvas.width = width * px;
    canvas.height = depth * px;
    const g = canvas.getContext('2d');
    for (const row of game.plotsGrid()) {
      for (const p of row) {
        if (p.status !== 'buyable') continue;
        g.fillStyle = 'rgba(255, 255, 255, 0.18)';
        g.fillRect(p.px * PLOT * px, p.pz * PLOT * px, PLOT * px, PLOT * px);
        g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        g.setLineDash([14, 10]);
        g.lineWidth = 4;
        g.strokeRect(p.px * PLOT * px + 4, p.pz * PLOT * px + 4, PLOT * px - 8, PLOT * px - 8);
        g.setLineDash([]);
      }
    }
    for (let x = 0; x < width; x++) {
      for (let z = 0; z < depth; z++) {
        if (!game.ownsCell(x, z)) continue;
        g.fillStyle = game.isReserved(x, z) ? '#f5d76e' : (x + z) % 2 ? '#efe3d3' : '#e6d6c3';
        g.fillRect(x * px, z * px, px, px);
        if (game.isReserved(x, z)) {
          g.strokeStyle = 'rgba(180, 140, 20, 0.35)';
          g.lineWidth = 6;
          for (let k = -px; k < px; k += 16) {
            g.beginPath();
            g.moveTo(x * px + k, z * px);
            g.lineTo(x * px + k + px, z * px + px);
            g.stroke();
          }
        }
      }
    }
    g.strokeStyle = 'rgba(120, 90, 60, 0.25)';
    g.lineWidth = 2;
    for (let x = 0; x < width; x++) {
      for (let z = 0; z < depth; z++) {
        if (game.ownsCell(x, z)) g.strokeRect(x * px, z * px, px, px);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
    // landKey: redraw when land is bought
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, width, depth, landKey]);
}

function Floor({ game, width, depth, landKey, placing, onHover, onPlaceAt }) {
  const tex = useFloorTexture(game, width, depth, landKey);
  useEffect(() => () => tex.dispose(), [tex]);
  const cellOf = (e) => ({ x: Math.floor(e.point.x), z: Math.floor(e.point.z) });
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[width / 2, 0.001, depth / 2]}
      receiveShadow
      onPointerMove={(e) => placing && onHover(cellOf(e))}
      onPointerOut={() => placing && onHover(null)}
      onClick={(e) => {
        if (placing && isClick(e)) onPlaceAt(cellOf(e));
      }}
    >
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial map={tex} roughness={0.9} transparent alphaTest={0.01} />
    </mesh>
  );
}

function Outside({ width, depth }) {
  const span = width + 40;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[width / 2, -0.02, depth / 2]} receiveShadow material={M.grass}>
        <planeGeometry args={[span, 60]} />
      </mesh>
      <Box material={M.sidewalk} position={[width / 2, -0.01, depth + 1.4]} scale={[span, 0.02, 2.8]} />
      <Box material={M.street} position={[width / 2, -0.012, depth + 5.3]} scale={[span, 0.02, 5]} />
      {Array.from({ length: Math.ceil(span / 3) }, (_, i) => (
        <Box key={i} material={M.stripe} position={[width / 2 - span / 2 + i * 3 + 1, 0, depth + 5.3]} scale={[1.4, 0.01, 0.15]} />
      ))}
    </group>
  );
}

// ---------- walls, home, sign ----------

/** A wall along x from x0 to x1 at z, skipping the given gaps ([from, to] pairs). */
function WallX({ x0, x1, z, gaps = [] }) {
  const parts = [];
  let start = x0;
  for (const [g0, g1] of [...gaps].sort((a, b) => a[0] - b[0])) {
    if (g0 > start) parts.push([start, g0]);
    start = Math.max(start, g1);
  }
  if (x1 > start) parts.push([start, x1]);
  return parts.map(([a, b]) => (
    <group key={`${a}-${b}`}>
      <Box material={M.wall} position={[(a + b) / 2, WALL_H / 2, z]} scale={[b - a, WALL_H, WALL_T]} />
      <Box material={M.wallTrim} position={[(a + b) / 2, WALL_H + 0.03, z]} scale={[b - a + 0.02, 0.06, WALL_T + 0.04]} />
    </group>
  ));
}

function WallZ({ z0, z1, x }) {
  return (
    <group>
      <Box material={M.wall} position={[x, WALL_H / 2, (z0 + z1) / 2]} scale={[WALL_T, WALL_H, z1 - z0]} />
      <Box material={M.wallTrim} position={[x, WALL_H + 0.03, (z0 + z1) / 2]} scale={[WALL_T + 0.04, 0.06, z1 - z0 + 0.02]} />
    </group>
  );
}

/**
 * Walls wherever land you own borders land you do not own, merged into straight runs.
 * The front door and the staff door to the home are left open.
 */
function wallRuns(game, width, depth) {
  const L = game.layout;
  const own = (x, z) => game.ownsCell(x, z);
  const isGap = (x, z, side) => (side === 'front' && x === L.door.x && z === L.door.z)
    || (side === 'back' && x === L.staffDoor.x && z === L.staffDoor.z);
  const xRuns = []; // [x0, x1, z]
  for (let z = 0; z <= depth; z++) {
    let start = null;
    for (let x = 0; x <= width; x++) {
      // a wall on the line z between cell (x, z - 1) and (x, z)
      const above = own(x, z - 1);
      const below = own(x, z);
      const wall = x < width && above !== below
        && !(above && isGap(x, z - 1, 'front')) && !(below && isGap(x, z, 'back'));
      if (wall && start === null) start = x;
      if (!wall && start !== null) {
        xRuns.push([start, x, z]);
        start = null;
      }
    }
  }
  const zRuns = []; // [z0, z1, x]
  for (let x = 0; x <= width; x++) {
    let start = null;
    for (let z = 0; z <= depth; z++) {
      const wall = z < depth && own(x - 1, z) !== own(x, z);
      if (wall && start === null) start = z;
      if (!wall && start !== null) {
        zRuns.push([start, z, x]);
        start = null;
      }
    }
  }
  return { xRuns, zRuns };
}

function Walls({ game, width, depth, landKey }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { xRuns, zRuns } = useMemo(() => wallRuns(game, width, depth), [game, width, depth, landKey]);
  return (
    <group>
      {xRuns.map(([x0, x1, z]) => <WallX key={`x${x0}-${z}`} x0={x0} x1={x1} z={z} />)}
      {zRuns.map(([z0, z1, x]) => <WallZ key={`z${z0}-${x}`} x={x} z0={z0} z1={z1} />)}
      {/* door frame */}
      <Box material={M.woodDark} position={[DOOR_X, 0.5, depth]} scale={[0.12, 1, 0.14]} />
      <Box material={M.woodDark} position={[DOOR_X + 1, 0.5, depth]} scale={[0.12, 1, 0.14]} />
    </group>
  );
}

function StoreSign({ text, game, depth, landKey }) {
  const tex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 192;
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff6ef';
    g.fillRect(0, 0, 1024, 192);
    g.strokeStyle = '#e05780';
    g.lineWidth = 14;
    g.strokeRect(10, 10, 1004, 172);
    g.fillStyle = '#c2185b';
    // shrink the font until the text fits inside the frame (longer in some languages)
    let size = 104;
    const font = (px) => `bold ${px}px "Trebuchet MS", "Comic Sans MS", system-ui, sans-serif`;
    g.font = font(size);
    while (size > 40 && g.measureText(`🧸 ${text}`).width > 940) g.font = font(--size);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`🧸 ${text}`, 512, 100);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [text]);
  useEffect(() => () => tex.dispose(), [tex]);
  // on the outside of the front wall, right of the door, so it never hides the shop floor
  let free = 0;
  while (game.ownsCell(DOOR_X + 1 + free, depth - 1)) free++;
  void landKey;
  const w = Math.min(3.2, free - 0.3);
  return (
    <mesh position={[DOOR_X + 1 + free / 2, WALL_H / 2, depth + WALL_T / 2 + 0.01]}>
      <planeGeometry args={[w, w * 0.1875 > WALL_H - 0.1 ? WALL_H - 0.1 : w * 0.1875]} />
      <meshStandardMaterial map={tex} />
    </mesh>
  );
}

function Home({ onOpenComputer, label, computerLabel }) {
  const [hover, setHover] = useState(false);
  useEffect(() => {
    document.body.style.cursor = hover ? 'pointer' : '';
  }, [hover]);
  const { x0, x1, z0, z1 } = HOME;
  return (
    <group>
      <Box material={M.homeFloor} position={[(x0 + x1) / 2, -0.005, (z0 + z1) / 2]} scale={[x1 - x0, 0.01, z1 - z0]} />
      <WallX x0={x0} x1={x1} z={z0} />
      <WallZ x={x0} z0={z0} z1={z1} />
      <WallZ x={x1} z0={z0} z1={z1} />
      {/* bed */}
      <Box material={M.woodDark} position={[3.75, 0.2, -2.9]} scale={[1.2, 0.4, 2]} />
      <Box material={M.bedding} position={[3.75, 0.45, -2.75]} scale={[1.1, 0.14, 1.6]} />
      <Box material={M.pillow} position={[3.75, 0.52, -3.65]} scale={[0.8, 0.12, 0.35]} />
      {/* desk with the computer */}
      <Box material={M.wood} position={[1, 0.72, -3.55]} scale={[1.6, 0.06, 0.7]} />
      {[[-0.72, -0.28], [0.72, -0.28], [-0.72, 0.28], [0.72, 0.28]].map(([dx, dz]) => (
        <Box key={`${dx}${dz}`} material={M.woodDark} position={[1 + dx, 0.36, -3.55 + dz]} scale={[0.06, 0.72, 0.06]} />
      ))}
      <group
        position={[1, 0.75, -3.6]}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); }}
        onPointerOut={() => setHover(false)}
        onClick={(e) => {
          if (!isClick(e)) return;
          e.stopPropagation();
          onOpenComputer();
        }}
      >
        <Box material={M.metal} position={[0, 0.05, 0]} scale={[0.3, 0.04, 0.2]} />
        <Box material={M.metal} position={[0, 0.2, 0]} scale={[0.06, 0.3, 0.06]} />
        <Box material={M.metal} position={[0, 0.48, 0]} scale={[0.75, 0.48, 0.05]} />
        <mesh geometry={box} material={hover ? M.screenHover : M.screen} position={[0, 0.48, 0.03]} scale={[0.68, 0.41, 0.01]} />
        <Box material={M.metal} position={[0, 0.02, 0.3]} scale={[0.55, 0.03, 0.18]} />
        <Label text={`💻 ${computerLabel}`} position={[0, 1.05, 0]}
          bg={hover ? '#e05780' : undefined} fg={hover ? '#ffffff' : undefined} bounce={!hover} />
      </group>
      {/* chair */}
      <Box material={M.counter} position={[1, 0.45, -2.9]} scale={[0.5, 0.08, 0.5]} />
      <Box material={M.counter} position={[1, 0.75, -2.65]} scale={[0.5, 0.55, 0.06]} />
      <Box material={M.metal} position={[1, 0.22, -2.9]} scale={[0.06, 0.45, 0.06]} />
      <Label text={`🏠 ${label}`} position={[2.25, 0.35, -0.6]} height={0.36} />
    </group>
  );
}

// ---------- register and packages ----------

function Register({ game, waiting, hasCashier, label, serveLabel }) {
  const { x, z } = game.layout.register;
  return (
    <group
      position={[x + 0.5, 0, z + 0.5]}
      onClick={(e) => {
        if (!isClick(e)) return;
        e.stopPropagation();
        game.serveCustomer();
      }}
      onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      <Box material={M.counter} position={[0.1, 0.45, 0]} scale={[0.6, 0.9, 0.95]} />
      <Box material={M.wood} position={[0.1, 0.92, 0]} scale={[0.7, 0.05, 1]} />
      <Box material={M.metal} position={[0.15, 1.05, 0.1]} scale={[0.35, 0.2, 0.35]} />
      <Box material={M.screen} position={[0.15, 1.25, -0.05]} scale={[0.25, 0.16, 0.03]} rotation={[0, Math.PI / 2, 0]} />
      {waiting && !hasCashier
        ? <Label text={`❗ ${serveLabel}`} position={[0, 1.8, 0]} height={0.5} bg="#e05780" fg="#ffffff" bounce />
        : <Label text={`🛒 ${label}`} position={[0, 1.6, 0]} height={0.36} />}
    </group>
  );
}

function Packages({ game, packages, label }) {
  const { x, z } = game.layout.deliverySpot;
  return (
    <group position={[x, 0, z]}>
      {packages.map((p, i) => (
        <group
          key={p.id}
          position={[(i % 3) * 0.5 - 0.5, 0.2 + Math.floor(i / 3) * 0.4, ((i * 7) % 3) * 0.05]}
          rotation={[0, (i % 4) * 0.2, 0]}
          onClick={(e) => {
            if (!isClick(e)) return;
            e.stopPropagation();
            game.unpack(p.id);
          }}
          onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
          onPointerOut={() => { document.body.style.cursor = ''; }}
        >
          <Box material={M.cardboard} scale={[0.45, 0.4, 0.45]} />
          <Box material={M.tape} position={[0, 0.201, 0]} scale={[0.46, 0.005, 0.08]} />
        </group>
      ))}
      {packages.length > 0 && (
        <Label text={`📦 ${label} ×${packages.length}`} position={[0, 0.9 + Math.floor((packages.length - 1) / 3) * 0.4, 0]} height={0.38} />
      )}
    </group>
  );
}

// ---------- furniture ----------

/** Where the bears sit on each kind of furniture, in its unrotated frame (centred on the footprint). */
function slotPositions(type) {
  switch (type) {
    case 'shelf_small':
      return [[-0.22, 0.08], [0.22, 0.08], [-0.22, 0.6], [0.22, 0.6]].map(([x, y]) => [x, y, 0.05]);
    case 'shelf_large': {
      const out = [];
      for (const y of [0.08, 0.6]) for (let i = 0; i < 5; i++) out.push([-0.76 + i * 0.38, y, 0.05]);
      return out;
    }
    case 'table': {
      const out = [];
      for (const z of [-0.35, 0.35]) for (const x of [-0.55, 0, 0.55]) out.push([x, 0.6, z]);
      return out;
    }
    default:
      return [];
  }
}

function ShelfFrame({ w }) {
  const h = 1.15;
  return (
    <group>
      <Box material={M.wood} position={[0, 0.03, 0]} scale={[w - 0.08, 0.06, 0.8]} />
      <Box material={M.wood} position={[0, 0.55, 0]} scale={[w - 0.08, 0.05, 0.8]} />
      <Box material={M.wood} position={[0, h, 0]} scale={[w - 0.04, 0.05, 0.84]} />
      <Box material={M.woodDark} position={[-(w - 0.08) / 2, h / 2, 0]} scale={[0.05, h, 0.84]} />
      <Box material={M.woodDark} position={[(w - 0.08) / 2, h / 2, 0]} scale={[0.05, h, 0.84]} />
      <Box material={M.woodDark} position={[0, h / 2, -0.38]} scale={[w - 0.08, h, 0.03]} />
    </group>
  );
}

function TableFrame() {
  return (
    <group>
      <Box material={M.tableTop} position={[0, 0.56, 0]} scale={[1.8, 0.08, 1.6]} />
      <Box material={M.wallTrim} position={[0, 0.5, 0]} scale={[1.82, 0.06, 1.62]} />
      {[[-0.8, -0.7], [0.8, -0.7], [-0.8, 0.7], [0.8, 0.7]].map(([x, z]) => (
        <Box key={`${x}${z}`} material={M.woodDark} position={[x, 0.26, z]} scale={[0.08, 0.52, 0.08]} />
      ))}
    </group>
  );
}

/** A security gate: two posts with sensors and a light on top that flashes red on an alarm. */
function Checkpoint() {
  return (
    <group>
      {[-0.34, 0.34].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <Box material={M.metal} position={[0, 0.03, 0]} scale={[0.22, 0.06, 0.5]} />
          <Box material={M.gate} position={[0, 0.62, 0]} scale={[0.07, 1.2, 0.4]} />
        </group>
      ))}
      <Box material={M.metal} position={[0, 1.24, 0]} scale={[0.75, 0.05, 0.08]} />
    </group>
  );
}

function Alarms({ game }) {
  const minute = game.s.minute;
  return game.s.furniture.filter((f) => f.type === 'checkpoint').map((f) => {
    const on = (game.rt.alarms[f.id] ?? 0) > minute;
    const blink = on && Math.floor(minute * 4) % 2 === 0;
    return (
      <mesh key={f.id} geometry={sphere} position={[f.x + 0.5, 1.33, f.z + 0.5]} scale={0.08}
        material={blink ? M.alarmOn : M.alarmOff} />
    );
  });
}

function Plant() {
  return (
    <group>
      <mesh geometry={cylinder} material={M.pot} position={[0, 0.2, 0]} scale={[0.25, 0.4, 0.25]} castShadow />
      <mesh geometry={sphere} material={M.leaf} position={[0, 0.65, 0]} scale={[0.35, 0.4, 0.35]} castShadow />
      <mesh geometry={sphere} material={M.leafLight} position={[0.15, 0.85, 0.1]} scale={[0.22, 0.25, 0.22]} castShadow />
      <mesh geometry={sphere} material={M.leafLight} position={[-0.15, 0.9, -0.08]} scale={[0.2, 0.24, 0.2]} castShadow />
    </group>
  );
}

const Furniture = memo(function Furniture({ f, onOpen, disabled }) {
  const { w, d } = footprint(f.type, f.rot);
  const def = FURNITURE[f.type];
  const slots = slotPositions(f.type);
  const scale = f.type === 'table' ? 0.38 : 0.36;
  return (
    <group
      position={[f.x + w / 2, 0, f.z + d / 2]}
      rotation={[0, (f.rot * Math.PI) / 2, 0]}
      onClick={(e) => {
        if (disabled || !isClick(e)) return;
        e.stopPropagation();
        onOpen(f.id);
      }}
      onPointerOver={(e) => {
        if (disabled) return;
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      {f.type === 'shelf_small' && <ShelfFrame w={1} />}
      {f.type === 'shelf_large' && <ShelfFrame w={2} />}
      {f.type === 'table' && <TableFrame />}
      {f.type === 'plant' && <Plant />}
      {f.type === 'checkpoint' && <Checkpoint />}
      {def.slots > 0 && f.slots.map((color, i) => color && (
        <Bear key={i} color={color} position={slots[i]} scale={scale} />
      ))}
    </group>
  );
}, (a, b) => a.rev === b.rev && a.x === b.x && a.z === b.z && a.rot === b.rot && a.f === b.f && a.disabled === b.disabled
  && a.onOpen === b.onOpen);

function Ghost({ game, placing, cell }) {
  if (!cell) return null;
  const { w, d } = footprint(placing.type, placing.rot);
  const ok = game.canPlace(placing.type, cell.x, cell.z, placing.rot, placing.moveId ?? null);
  return (
    <group position={[cell.x + w / 2, 0, cell.z + d / 2]}>
      <mesh geometry={box} position={[0, 0.3, 0]} scale={[w - 0.04, 0.6, d - 0.04]}>
        <meshStandardMaterial color={ok ? '#4caf50' : '#e53935'} transparent opacity={0.45} depthWrite={false} />
      </mesh>
      {/* arrow showing the front (local +z before rotation) */}
      <mesh position={[0, 0.62, 0]} rotation={[-Math.PI / 2, 0, -(placing.rot * Math.PI) / 2]}>
        <coneGeometry args={[0.14, 0.35, 3]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

// ---------- people ----------

function Person({ who, shirt, skin, carrying, cap = false }) {
  const ref = useRef();
  const legs = useRef([]);
  const arms = useRef([]);
  const last = useRef({ x: who.x, z: who.z, phase: 0 });
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    g.position.set(who.x, 0, who.z);
    g.rotation.y = who.heading ?? 0;
    const moved = Math.hypot(who.x - last.current.x, who.z - last.current.z);
    last.current.x = who.x;
    last.current.z = who.z;
    if (moved > 1e-4) last.current.phase += dt * 10;
    const swing = moved > 1e-4 ? Math.sin(last.current.phase) * 0.5 : 0;
    if (legs.current[0]) legs.current[0].rotation.x = swing;
    if (legs.current[1]) legs.current[1].rotation.x = -swing;
    // arms swing against the leg on the same side; someone carrying a bear holds it in front
    for (let i = 0; i < 2; i++) {
      const arm = arms.current[i];
      if (!arm) continue;
      arm.rotation.x = carrying ? -0.95 : (i ? swing : -swing) * 0.8;
      arm.rotation.z = carrying ? (i ? 0.25 : -0.25) : (i ? -0.06 : 0.06);
    }
  });
  const shirtMat = useMemo(() => (typeof shirt === 'string' ? mat(shirt) : shirt), [shirt]);
  const skinMat = useMemo(() => mat(skin), [skin]);
  return (
    <group ref={ref}>
      {[-0.09, 0.09].map((x, i) => (
        <group key={x} position={[x, 0.5, 0]} ref={(el) => { legs.current[i] = el; }}>
          <Box material={M.pants} position={[0, -0.25, 0]} scale={[0.12, 0.5, 0.14]} />
        </group>
      ))}
      <mesh geometry={cylinder} material={shirtMat} position={[0, 0.8, 0]} scale={[0.2, 0.6, 0.15]} castShadow />
      {/* arms: pivot at the shoulder; a sleeve in the shirt colour, then the forearm and hand */}
      {[-0.24, 0.24].map((x, i) => (
        <group key={x} position={[x, 1.03, 0]} ref={(el) => { arms.current[i] = el; }}>
          <mesh geometry={cylinder} material={shirtMat} position={[0, -0.11, 0]} scale={[0.06, 0.24, 0.06]} castShadow />
          <mesh geometry={cylinder} material={skinMat} position={[0, -0.3, 0]} scale={[0.045, 0.18, 0.045]} castShadow />
          <mesh geometry={sphere} material={skinMat} position={[0, -0.41, 0]} scale={0.055} />
        </group>
      ))}
      <mesh geometry={sphere} material={skinMat} position={[0, 1.26, 0]} scale={0.17} castShadow />
      <mesh geometry={sphere} material={M.hair} position={[0, 1.33, -0.03]} scale={[0.175, 0.12, 0.17]} />
      {cap && (
        <>
          <mesh geometry={cylinder} material={M.guardShirt} position={[0, 1.42, 0]} scale={[0.18, 0.08, 0.18]} />
          <Box material={M.guardShirt} position={[0, 1.39, 0.15]} scale={[0.2, 0.02, 0.12]} />
        </>
      )}
      {carrying && <Bear color={carrying} position={[0, 0.72, 0.2]} scale={0.3} />}
    </group>
  );
}

const STAFF_SHIRT = { guard: M.guardShirt, cleaner: M.cleanerShirt };

/** Litter on the floor: click a piece to clean it up. */
function Litter({ game, items }) {
  return items.map((l, i) => (
    <group
      key={l.id}
      position={[l.x, 0.04, l.z]}
      rotation={[0, l.rot ?? 0, 0]}
      onClick={(e) => {
        if (!isClick(e)) return;
        e.stopPropagation();
        game.cleanLitter(l.id);
      }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      <mesh geometry={sphere} material={i % 2 ? M.wrapper : M.paper} scale={[0.09, 0.05, 0.07]} castShadow />
      <mesh geometry={sphere} material={M.paper} position={[0.07, 0, 0.03]} scale={[0.05, 0.04, 0.04]} />
      {/* an invisible, bigger target so small pieces are easy to click */}
      <mesh geometry={box} scale={[0.45, 0.2, 0.45]} visible={false} />
    </group>
  ));
}

function People({ game }) {
  return (
    <>
      {game.rt.customers.map((c) => (
        <Person key={`c${c.id}`} who={c} shirt={c.shirt} skin={c.skin} carrying={c.carrying} />
      ))}
      {game.rt.staff.map((st) => (
        <Person key={`s${st.id}`} who={st} shirt={STAFF_SHIRT[st.role] ?? M.staffShirt} skin="#f1c27d"
          carrying={null} cap={st.role === 'guard'} />
      ))}
    </>
  );
}

// ---------- the whole scene ----------

function Ticker({ game }) {
  useFrame((_, dt) => game.tick(dt));
  return null;
}

export default function Scene({ game, t, placing, onPlaceAt, onOpenFurniture, onOpenComputer }) {
  const { width, depth } = game.s;
  const [hoverCell, setHoverCell] = useState(null);
  useEffect(() => {
    if (!placing) setHoverCell(null);
  }, [placing]);
  const packages = game.arrivedPackages();
  const waiting = game.customerWaiting();
  const target = useMemo(() => [width / 2, 0, depth / 2 - 0.5], [width, depth]);
  const landKey = game.s.land.length;

  return (
    <Canvas
      shadows="percentage"
      camera={{ position: [width / 2, 9.5, depth + 8.5], fov: 45, near: 0.1, far: 200 }}
      onPointerMissed={() => { document.body.style.cursor = ''; }}
    >
      <color attach="background" args={['#cfe8f7']} />
      <fog attach="fog" args={['#cfe8f7', 30, 70]} />
      <hemisphereLight args={['#fff4e6', '#8fb07a', 0.9]} />
      <directionalLight
        position={[width / 2 + 6, 14, depth + 6]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={1}
        shadow-camera-far={50}
        shadow-bias={-0.0005}
      />
      <OrbitControls
        target={target}
        enableDamping
        maxPolarAngle={1.35}
        minDistance={4}
        maxDistance={32}
        makeDefault
      />
      <Ticker game={game} />

      <Outside width={width} depth={depth} />
      <Floor game={game} width={width} depth={depth} landKey={landKey} placing={!!placing} onHover={setHoverCell}
        onPlaceAt={onPlaceAt} />
      <Walls game={game} width={width} depth={depth} landKey={landKey} />
      <StoreSign text={t('scene.sign')} game={game} depth={depth} landKey={landKey} />
      <group position={[0, 0, STORE_Z0]}>
        <Home onOpenComputer={onOpenComputer} label={t('scene.home')} computerLabel={t('scene.computer')} />
      </group>
      <Register game={game} waiting={waiting} hasCashier={game.hasCashier()} label={t('scene.register')} serveLabel={t('scene.serve')} />
      <Packages game={game} packages={packages} label={t('scene.package')} />

      {game.s.furniture.map((f) => (
        <Furniture key={f.id} f={f} rev={f.rev} x={f.x} z={f.z} rot={f.rot}
          onOpen={onOpenFurniture} disabled={!!placing} />
      ))}
      {placing && <Ghost game={game} placing={placing} cell={hoverCell} />}
      <Alarms game={game} />
      <Litter game={game} items={game.s.litter} />
      <People game={game} />
    </Canvas>
  );
}
