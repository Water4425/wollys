import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useNaturalWalk } from '../ui/settings.js';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { DOOR_X, FURNITURE, LOT_D, LOT_W, PLOT, RIVALS, STORE_START_W, STORE_Z0 } from './catalog.js';
import { LAUNCHER_POS } from './rivals.js';
import { BAY_W, BAY_Z, bayX } from './traffic.js';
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
  basket: mat('#e04848', { roughness: 0.6 }),
  dirt: mat('#a08060'),
  scaffold: mat('#d9a441', { metalness: 0.3 }),
  army: mat('#56613f'),
  tyre: mat('#222222'),
  missile: mat('#f2f2f2', { metalness: 0.3, roughness: 0.4 }),
  nose: mat('#c62828'),
  smoke: mat('#d8d8d8', { transparent: true, opacity: 0.55, depthWrite: false }),
  scorch: mat('#2b2622'),
  glass: mat('#2a3a4a', { metalness: 0.4, roughness: 0.15 }),
  doorGlass: mat('#cfe8f7', { transparent: true, opacity: 0.35, metalness: 0.2, roughness: 0.05, depthWrite: false }),
  lamp: mat('#fff6d0', { emissive: '#fff2b0', emissiveIntensity: 0.6 }),
  rear: mat('#b3261e', { emissive: '#7a0d08', emissiveIntensity: 0.5 }),
  paint: mat('#f4f4f4'),
  scanOk: mat('#3ddc84', { emissive: '#22c46a', emissiveIntensity: 1.6 }),
  signBlue: mat('#1f5fbf'),
  rubble: mat('#7b6f66'),
  zone: mat('#5aa9e6', { transparent: true, opacity: 0.3, depthWrite: false }),
  landOk: mat('#7ddf64', { transparent: true, opacity: 0.55, depthWrite: false }),
  landNo: mat('#e86a5a', { transparent: true, opacity: 0.5, depthWrite: false }),
  gate: mat('#dfe5ea', { metalness: 0.3, roughness: 0.35 }),
  alarmOff: mat('#7a8a96', { emissive: '#3a4650', emissiveIntensity: 0.4 }),
  alarmOn: mat('#ff3b3b', { emissive: '#ff2020', emissiveIntensity: 2 }),
  policeBlue: mat('#1f3a93'),
  sirenRed: mat('#ff3030', { emissive: '#ff1010', emissiveIntensity: 3 }),
  sirenBlue: mat('#3060ff', { emissive: '#1040ff', emissiveIntensity: 3 }),
  sirenOff: mat('#5a5f6a'),
  tape: mat('#ffd21f', { emissive: '#806600', emissiveIntensity: 0.3 }),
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
        g.fillStyle = 'rgba(255, 255, 255, 0.06)';
        g.fillRect(p.px * PLOT * px, p.pz * PLOT * px, PLOT * px, PLOT * px);
        g.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        g.setLineDash([14, 10]);
        g.lineWidth = 3;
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

/**
 * The lot. While placing furniture it reports the cell under the pointer; otherwise pointing at
 * grass that is for sale highlights it, and a click offers to buy it.
 */
/** Every plot in the rectangle between plots a and b. */
function plotsBetween(a, b) {
  const out = [];
  for (let px = Math.min(a.px, b.px); px <= Math.max(a.px, b.px); px++) {
    for (let pz = Math.min(a.pz, b.pz); pz <= Math.max(a.pz, b.pz); pz++) out.push({ px, pz });
  }
  return out;
}

function Floor({ game, width, depth, landKey, placing, onHover, onPlaceAt, onLandHover, onBuyLand, onArea }) {
  const tex = useFloorTexture(game, width, depth, landKey);
  useEffect(() => () => tex.dispose(), [tex]);
  // Shift + drag over the lot: select an area of land to buy in one go
  const controls = useThree((st) => st.controls);
  const area = useRef(null);
  useEffect(() => {
    const up = () => {
      const r = area.current;
      if (!r) return;
      area.current = null;
      if (controls) controls.enabled = true;
      onArea(null);
      onBuyLand({ area: plotsBetween(r.a, r.b) });
    };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, [controls, onArea, onBuyLand]);
  const cellOf = (e) => ({ x: Math.floor(e.point.x), z: Math.floor(e.point.z) });
  const landAt = (e) => {
    const p = game.plotAt(e.point.x, e.point.z);
    return game.plotStatus(p.px, p.pz) === 'buyable' ? p : null;
  };
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[width / 2, 0.001, depth / 2]}
      receiveShadow
      onPointerDown={(e) => {
        if (placing || !e.shiftKey || e.button !== 0) return;
        e.stopPropagation();
        const p = game.plotAt(e.point.x, e.point.z);
        area.current = { a: p, b: p };
        if (controls) controls.enabled = false; // the drag selects land instead of turning the view
        onArea(area.current);
      }}
      onPointerMove={(e) => {
        if (area.current) {
          const p = game.plotAt(e.point.x, e.point.z);
          if (p.px !== area.current.b.px || p.pz !== area.current.b.pz) {
            area.current = { a: area.current.a, b: p };
            onArea(area.current);
          }
          return;
        }
        if (placing) {
          onHover(cellOf(e));
          return;
        }
        const p = landAt(e);
        onLandHover(p);
        document.body.style.cursor = p ? 'pointer' : '';
      }}
      onPointerOut={() => {
        if (placing) onHover(null);
        onLandHover(null);
        document.body.style.cursor = '';
      }}
      onClick={(e) => {
        if (!isClick(e) || e.shiftKey) return; // a Shift-click is an area of one plot (see above)
        if (placing) {
          onPlaceAt(cellOf(e));
          return;
        }
        // something in front (a shelf, a person, the computer) handles its own click
        if (e.intersections[0]?.object !== e.object) return;
        const p = landAt(e);
        if (p) onBuyLand(p);
      }}
    >
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial map={tex} roughness={0.9} transparent alphaTest={0.01} />
    </mesh>
  );
}

/** The plots a click would buy: green when you can pay for them, red when not. */
/** Highlights the land a click (plot) or a Shift-drag (area: a list of plots) would buy. */
function LandHover({ game, plot, area }) {
  const list = area ?? (plot ? [plot] : null);
  const offer = list ? game.landOfferMany(list) : null;
  if (!offer) return null;
  const material = offer.cost <= game.s.cash ? M.landOk : M.landNo;
  return offer.plots.map((p) => (
    <mesh key={`${p.px}-${p.pz}`} geometry={box} material={material} raycast={() => null}
      position={[p.px * PLOT + PLOT / 2, 0.03, p.pz * PLOT + PLOT / 2]} scale={[PLOT - 0.08, 0.04, PLOT - 0.08]} />
  ));
}

function Outside({ width, depth }) {
  const span = width + 90;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[width / 2, -0.02, depth / 2 - 10]} receiveShadow material={M.grass}>
        <planeGeometry args={[span, depth + 80]} />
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
function WallX({ x0, x1, z, gaps = [], material = M.wall, trim = M.wallTrim }) {
  const parts = [];
  let start = x0;
  for (const [g0, g1] of [...gaps].sort((a, b) => a[0] - b[0])) {
    if (g0 > start) parts.push([start, g0]);
    start = Math.max(start, g1);
  }
  if (x1 > start) parts.push([start, x1]);
  return parts.map(([a, b]) => (
    <group key={`${a}-${b}`}>
      <Box material={material} position={[(a + b) / 2, WALL_H / 2, z]} scale={[b - a, WALL_H, WALL_T]} />
      <Box material={trim} position={[(a + b) / 2, WALL_H + 0.03, z]} scale={[b - a + 0.02, 0.06, WALL_T + 0.04]} />
    </group>
  ));
}

function WallZ({ z0, z1, x, material = M.wall, trim = M.wallTrim }) {
  return (
    <group>
      <Box material={material} position={[x, WALL_H / 2, (z0 + z1) / 2]} scale={[WALL_T, WALL_H, z1 - z0]} />
      <Box material={trim} position={[x, WALL_H + 0.03, (z0 + z1) / 2]} scale={[WALL_T + 0.04, 0.06, z1 - z0 + 0.02]} />
    </group>
  );
}

/**
 * Walls wherever land you own borders land you do not own, merged into straight runs.
 * The front door and the staff door to the home are left open.
 */
function wallRuns(game, width, depth) {
  const L = game.layout;
  return wallRunsOf((x, z) => game.ownsCell(x, z), width, depth,
    (x, z, dx, dz) => (dz === 1 && x === L.door.x && z === L.door.z)
      || (dz === -1 && x === L.staffDoor.x && z === L.staffDoor.z));
}

/**
 * Walls around the cells for which own(x, z) is true, merged into runs. isGap(x, z, dx, dz):
 * leave open the side (dx, dz) of cell (x, z).
 */
function wallRunsOf(own, width, depth, isGap) {
  const xRuns = []; // [x0, x1, z]
  for (let z = 0; z <= depth; z++) {
    let start = null;
    for (let x = 0; x <= width; x++) {
      // a wall on the line z between cell (x, z - 1) and (x, z)
      const above = own(x, z - 1);
      const below = own(x, z);
      const wall = x < width && above !== below
        && !(above && isGap(x, z - 1, 0, 1)) && !(below && isGap(x, z, 0, -1));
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
      const left = own(x - 1, z);
      const right = own(x, z);
      const wall = z < depth && left !== right
        && !(left && isGap(x - 1, z, 1, 0)) && !(right && isGap(x, z, -1, 0));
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
      <AutoDoor game={game} x={DOOR_X} z={depth} />
      <AutoDoor game={game} x={game.layout.staffDoor.x} z={STORE_Z0} />
    </group>
  );
}

/**
 * Sliding glass doors in the one-cell opening from (x, z) to (x + 1, z). They open by themselves
 * when anybody walks up and close again behind them (read from the game every frame).
 */
function AutoDoor({ game, x, z }) {
  const left = useRef();
  const right = useRef();
  const open = useRef(0);
  useFrame((_, delta) => {
    const cx = x + 0.5;
    const near = (p) => Math.abs(p.x - cx) < 1.1 && Math.abs(p.z - z) < 1.5;
    const rt = game.rt;
    const someone = rt.customers.some(near) || rt.staff.some(near) || (rt.rivalPeople ?? []).some(near);
    const target = someone ? 1 : 0;
    open.current += Math.sign(target - open.current) * Math.min(Math.abs(target - open.current), delta * 3);
    const slide = open.current * 0.46;
    if (left.current) left.current.position.x = x + 0.25 - slide;
    if (right.current) right.current.position.x = x + 0.75 + slide;
  });
  return (
    <group>
      <Box material={M.metal} position={[x + 0.5, 1.02, z]} scale={[1.05, 0.06, 0.12]} />
      <group ref={left} position={[x + 0.25, 0, z]}>
        <Box material={M.doorGlass} position={[0, 0.5, 0]} scale={[0.48, 0.96, 0.04]} />
        <Box material={M.metal} position={[0.22, 0.5, 0]} scale={[0.03, 0.96, 0.05]} />
      </group>
      <group ref={right} position={[x + 0.75, 0, z]}>
        <Box material={M.doorGlass} position={[0, 0.5, 0]} scale={[0.48, 0.96, 0.04]} />
        <Box material={M.metal} position={[-0.22, 0.5, 0]} scale={[0.03, 0.96, 0.05]} />
      </group>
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

/** The main register. Click: serve the customer waiting there, or else choose who works there. */
function Register({ game, waiting, label, serveLabel, onOpen }) {
  const { x, z } = game.layout.register;
  return (
    <group
      position={[x + 0.5, 0, z + 0.5]}
      onClick={(e) => {
        if (!isClick(e)) return;
        e.stopPropagation();
        if (!game.serveCustomer('main')) onOpen();
      }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      <Box material={M.counter} position={[0.1, 0.45, 0]} scale={[0.6, 0.9, 0.95]} />
      <Box material={M.wood} position={[0.1, 0.92, 0]} scale={[0.7, 0.05, 1]} />
      <Box material={M.metal} position={[0.15, 1.05, 0.1]} scale={[0.35, 0.2, 0.35]} />
      <Box material={M.screen} position={[0.15, 1.25, -0.05]} scale={[0.25, 0.16, 0.03]} rotation={[0, Math.PI / 2, 0]} />
      {waiting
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

/** A shopping basket: an open red box with a handle; bears (colours) inside. */
function Basket({ items = [], scale = 1 }) {
  return (
    <group scale={scale}>
      <Box material={M.basket} position={[0, 0.01, 0]} scale={[0.34, 0.02, 0.24]} />
      <Box material={M.basket} position={[0, 0.08, 0.115]} scale={[0.34, 0.16, 0.012]} />
      <Box material={M.basket} position={[0, 0.08, -0.115]} scale={[0.34, 0.16, 0.012]} />
      <Box material={M.basket} position={[0.165, 0.08, 0]} scale={[0.012, 0.16, 0.24]} />
      <Box material={M.basket} position={[-0.165, 0.08, 0]} scale={[0.012, 0.16, 0.24]} />
      <Box material={M.metal} position={[0, 0.25, 0]} scale={[0.012, 0.012, 0.22]} />
      {items.map((color, i) => (
        <Bear key={i} color={color} scale={0.13} position={[-0.11 + (i % 3) * 0.11, 0.05 + Math.floor(i / 3) * 0.06, i % 2 ? 0.03 : -0.03]} />
      ))}
    </group>
  );
}

/** A placed cash register: a counter with a till, facing +z (where the customers stand). */
function RegisterModel() {
  return (
    <group>
      <Box material={M.counter} position={[0, 0.45, -0.1]} scale={[0.95, 0.9, 0.6]} />
      <Box material={M.wood} position={[0, 0.92, -0.1]} scale={[1, 0.05, 0.7]} />
      <Box material={M.metal} position={[0.1, 1.05, -0.15]} scale={[0.35, 0.2, 0.35]} />
      <Box material={M.screen} position={[0.1, 1.25, -0.05]} scale={[0.25, 0.16, 0.03]} />
    </group>
  );
}

/** A self-scan kiosk: a slim stand with a tilted screen, a scanner and a bagging shelf, facing +z. */
function SelfCheckoutModel() {
  return (
    <group>
      <Box material={M.paint} position={[0, 0.45, -0.15]} scale={[0.55, 0.9, 0.4]} />
      <Box material={M.metal} position={[0, 0.93, -0.05]} scale={[0.6, 0.06, 0.6]} />
      <Box material={M.screen} position={[0, 1.25, -0.2]} scale={[0.42, 0.3, 0.03]} rotation={[-0.35, 0, 0]} />
      <Box material={M.alarmOn} position={[0.18, 0.97, 0.1]} scale={[0.14, 0.02, 0.14]} />
      <Box material={M.wood} position={[-0.42, 0.75, 0]} scale={[0.3, 0.04, 0.5]} />
    </group>
  );
}

/**
 * Signs over placed registers: "Serve" when a customer waits with no cashier, "Check" when a
 * self-scan customer needs a check and no guard is free. Click to do it yourself.
 */
function RegisterSigns({ game, serveLabel, checkLabel }) {
  const sign = (f, label, onClick) => (
    <group key={f.id} position={[f.x + 0.5, 0, f.z + 0.5]}
      onClick={(e) => { if (isClick(e)) { e.stopPropagation(); onClick(); } }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}>
      <Label text={label} position={[0, 1.8, 0]} height={0.5} bg="#e05780" fg="#ffffff" bounce />
    </group>
  );
  return game.s.furniture.map((f) => {
    if (f.type === 'register' && game.waitingAt(f.id)) return sign(f, `❗ ${serveLabel}`, () => game.serveCustomer(f.id));
    if (f.type === 'selfcheckout' && game.checkWaitingAt(f.id)) return sign(f, `🛡️ ${checkLabel}`, () => game.playerCheck(f.id));
    return null;
  });
}

/** The basket stand by the entrance: a low stand with a stack of baskets. */
function BasketStand() {
  return (
    <group>
      <Box material={M.metal} position={[0, 0.05, 0]} scale={[0.5, 0.1, 0.4]} />
      {[0, 1, 2, 3, 4].map((i) => (
        <group key={i} position={[0, 0.1 + i * 0.07, 0]} rotation={[0, i % 2 ? 0.08 : -0.05, 0]}>
          <Basket scale={1.2} />
        </group>
      ))}
    </group>
  );
}

/** While placing a basket stand: the cells near the door where it may go. */
function DoorZone({ game }) {
  const cells = game.ownedCells().filter((c) => game.nearDoor(c.x, c.z) && !game.isReserved(c.x, c.z));
  return cells.map((c) => (
    <mesh key={`${c.x}-${c.z}`} geometry={box} material={M.zone} raycast={() => null}
      position={[c.x + 0.5, 0.02, c.z + 0.5]} scale={[0.92, 0.02, 0.92]} />
  ));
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
  const minute = game.absMinute;
  return game.s.furniture.filter((f) => f.type === 'checkpoint').map((f) => {
    const on = game.alarmOn(f.id);
    const blink = on && Math.floor(minute * 4) % 2 === 0;
    const scanned = !on && game.scanOk(f.id); // green: scanned, all fine
    return (
      <mesh key={f.id} geometry={sphere} position={[f.x + 0.5, 1.33, f.z + 0.5]} scale={0.08}
        material={blink ? M.alarmOn : scanned ? M.scanOk : M.alarmOff} />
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
      {f.type === 'baskets' && <BasketStand />}
      {f.type === 'register' && <RegisterModel />}
      {f.type === 'selfcheckout' && <SelfCheckoutModel />}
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
      {/* an arrow pointing out of the front, turned the same way as the furniture (+z at rot 0) */}
      <group rotation={[0, (placing.rot * Math.PI) / 2, 0]}>
        <mesh position={[0, 0.62, FURNITURE[placing.type].d / 2 - 0.15]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.14, 0.35, 3]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        {FURNITURE[placing.type].register && (
          // where the queue will stand
          <mesh position={[0, 0.02, 1]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.9, 0.9]} />
            <meshBasicMaterial color={ok ? '#4caf50' : '#e53935'} transparent opacity={0.3} depthWrite={false} />
          </mesh>
        )}
      </group>
    </group>
  );
}

// ---------- people ----------

function Person({ who, shirt, skin, carrying, basket = false, items = '', cap = false }) {
  const naturalWalk = useNaturalWalk();
  const ref = useRef();
  const legs = useRef([]);
  const arms = useRef([]);
  const last = useRef({ x: who.x, z: who.z, phase: 0 });
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    g.position.set(who.x, 0, who.z);
    const heading = who.heading ?? 0;
    if (naturalWalk) {
      // turn smoothly towards the walking direction (the shortest way round)
      const diff = Math.atan2(Math.sin(heading - g.rotation.y), Math.cos(heading - g.rotation.y));
      g.rotation.y += diff * Math.min(1, dt * 10);
    } else {
      g.rotation.y = heading;
    }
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
      const holding = carrying && !basket; // a bear in both hands; a basket hangs from the right one
      arm.rotation.x = holding ? -0.95 : (i ? swing : -swing) * (basket && i ? 0.3 : 0.8);
      arm.rotation.z = holding ? (i ? 0.25 : -0.25) : (i ? -0.06 : 0.06);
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
          {basket && i === 1 && (
            <group position={[0.04, -0.7, 0]} rotation={[0, Math.PI / 2, 0]}>
              <Basket items={items ? items.split(',') : []} />
            </group>
          )}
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
      {carrying && !basket && <Bear color={carrying} position={[0, 0.72, 0.2]} scale={0.3} />}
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
        <Person key={`c${c.id}`} who={c} shirt={c.shirt} skin={c.skin} carrying={c.carrying} basket={c.basket}
          items={(c.items ?? []).map((it) => it.color).join(',')} />
      ))}
      {game.rt.staff.map((st) => (
        <Person key={`s${st.id}`} who={st} shirt={STAFF_SHIRT[st.role] ?? M.staffShirt} skin="#f1c27d"
          carrying={null} cap={st.role === 'guard'} />
      ))}
    </>
  );
}


// ---------- rivals, the launcher, missiles ----------

function useTextTexture(text, color) {
  const tex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const g = canvas.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = color;
    g.lineWidth = 12;
    g.strokeRect(6, 6, 500, 116);
    g.fillStyle = color;
    let size = 64;
    g.font = `bold ${size}px "Trebuchet MS", system-ui, sans-serif`;
    while (size > 24 && g.measureText(text).width > 470) g.font = `bold ${--size}px "Trebuchet MS", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 68);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [text, color]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

/** A rival bear store: scaffolding while it is built, then walls, shelves and a sign. Click it. */
function RivalStore({ game, r, onRival }) {
  const key = r.plots.join(',');
  const cells = useMemo(() => r.plots.flatMap((id) => {
    const px = id % (LOT_W / PLOT);
    const pz = Math.floor(id / (LOT_W / PLOT));
    const out = [];
    for (let j = 0; j < PLOT; j++) for (let i = 0; i < PLOT; i++) out.push({ x: px * PLOT + i, z: pz * PLOT + j });
    return out;
  }), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const door = r.door;
  const runs = useMemo(() => {
    const set = new Set(cells.map((c) => `${c.x},${c.z}`));
    return wallRunsOf((x, z) => set.has(`${x},${z}`), LOT_W, LOT_D,
      (x, z, dx, dz) => x === door.x && z === door.z && dx === door.dx && dz === door.dz);
  }, [cells, door.x, door.z, door.dx, door.dz]);
  const wallMat = useMemo(() => mat('#f2ede6'), []);
  const trimMat = useMemo(() => mat(r.color), [r.color]);
  const floorMat = useMemo(() => mat(new THREE.Color(r.color).lerp(new THREE.Color('#ffffff'), 0.78)), [r.color]);
  const sign = useTextTexture(r.name, r.color);
  const built = r.status === 'building' ? Math.min(1, r.progress / (RIVALS.buildHours * 60)) : 1;
  const done = r.status !== 'building'; // open, or closed by a police raid
  // the shelf goes on the cell farthest from the door
  const far = cells.reduce((a, c) => (Math.hypot(c.x - door.x, c.z - door.z) > Math.hypot(a.x - door.x, a.z - door.z) ? c : a), cells[0]);
  const signAt = { x: door.x + 0.5 + door.dx * 0.55, z: door.z + 0.5 + door.dz * 0.55 };
  return (
    <group
      onClick={(e) => {
        if (!isClick(e)) return;
        e.stopPropagation();
        onRival(r.id);
      }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      {cells.map((c) => (
        <Box key={`${c.x}-${c.z}`} material={done ? floorMat : M.dirt}
          position={[c.x + 0.5, 0.012, c.z + 0.5]} scale={[1, 0.02, 1]} />
      ))}
      <group scale={[1, Math.max(0.04, built), 1]}>
        {runs.xRuns.map(([x0, x1, z]) => <WallX key={`x${x0}-${z}`} x0={x0} x1={x1} z={z} material={wallMat} trim={trimMat} />)}
        {runs.zRuns.map(([z0, z1, x]) => <WallZ key={`z${z0}-${x}`} x={x} z0={z0} z1={z1} material={wallMat} trim={trimMat} />)}
      </group>
      {r.status === 'building' && cells.filter((c, i) => i % 3 === 0).map((c) => (
        <group key={`s${c.x}-${c.z}`} position={[c.x + 0.5, 0, c.z + 0.5]}>
          <Box material={M.scaffold} position={[-0.4, 0.75, -0.4]} scale={[0.05, 1.5, 0.05]} />
          <Box material={M.scaffold} position={[0.4, 0.75, 0.4]} scale={[0.05, 1.5, 0.05]} />
          <Box material={M.scaffold} position={[0, 1.2, 0]} scale={[1.1, 0.04, 0.04]} rotation={[0, Math.PI / 4, 0]} />
        </group>
      ))}
      {r.status === 'raided' && <PoliceRaid door={door} />}
      {done && (
        <>
          <group position={[far.x + 0.5, 0, far.z + 0.5]}>
            <Box material={M.wood} position={[0, 0.45, 0]} scale={[0.8, 0.9, 0.5]} />
            {['white', 'pink', 'blue', 'brown'].map((col, i) => (
              <Bear key={i} color={col} position={[-0.27 + i * 0.18, 0.92, 0]} scale={0.22} />
            ))}
          </group>
          <mesh position={[signAt.x, WALL_H + 0.32, signAt.z]} rotation={[0, Math.atan2(door.dx, door.dz), 0]}>
            <planeGeometry args={[1.8, 0.45]} />
            <meshStandardMaterial map={sign} side={THREE.DoubleSide} />
          </mesh>
        </>
      )}
    </group>
  );
}

/**
 * A police raid at a rival store: a police car with flashing lights outside the door, two officers
 * and tape across the entrance.
 */
function PoliceRaid({ door }) {
  const red = useRef();
  const blue = useRef();
  useFrame(({ clock }) => {
    const on = Math.floor(clock.elapsedTime * 4) % 2 === 0;
    if (red.current) red.current.material = on ? M.sirenRed : M.sirenOff;
    if (blue.current) blue.current.material = on ? M.sirenOff : M.sirenBlue;
  });
  const out = { x: door.x + 0.5 + door.dx * 2.2, z: door.z + 0.5 + door.dz * 2.2 };
  const along = Math.atan2(door.dx, door.dz) + Math.PI / 2; // parked along the wall
  const officers = [-0.45, 0.45].map((k) => ({
    x: door.x + 0.5 + door.dx * 0.95 + door.dz * k,
    z: door.z + 0.5 + door.dz * 0.95 - door.dx * k,
    heading: Math.atan2(door.dx, door.dz),
  }));
  const tape = { x: door.x + 0.5 + door.dx * 0.52, z: door.z + 0.5 + door.dz * 0.52 };
  return (
    <group>
      <group position={[out.x, 0, out.z]} rotation={[0, along, 0]}>
        <Car car={{ x: 0, z: 0, heading: 0, color: '#f4f6fb' }} />
        <Box material={M.policeBlue} position={[0, 0.5, 0]} scale={[1.12, 0.12, 1.6]} />
        <Box material={M.sirenOff} position={[0, 1.02, -0.12]} scale={[0.6, 0.08, 0.2]} />
        <mesh ref={red} geometry={box} material={M.sirenRed} position={[-0.18, 1.1, -0.12]} scale={[0.22, 0.1, 0.18]} />
        <mesh ref={blue} geometry={box} material={M.sirenBlue} position={[0.18, 1.1, -0.12]} scale={[0.22, 0.1, 0.18]} />
      </group>
      {officers.map((o, i) => (
        <Person key={i} who={o} shirt={M.policeBlue} skin={i ? '#c68642' : '#f1c27d'} carrying={null} cap />
      ))}
      <Box material={M.tape} position={[tape.x, 0.75, tape.z]} rotation={[0, Math.atan2(door.dx, door.dz) + Math.PI / 2, 0.08]}
        scale={[1.05, 0.08, 0.02]} />
      <Box material={M.tape} position={[tape.x, 0.45, tape.z]} rotation={[0, Math.atan2(door.dx, door.dz) + Math.PI / 2, -0.08]}
        scale={[1.05, 0.08, 0.02]} />
    </group>
  );
}

/** The missile launcher on the grass left of the store. Click it to choose a target. */
/**
 * The HIMARS: a six-wheeled truck with an armoured cab in front (+z) and a raised box of six rocket
 * tubes on the back, aimed up and over the lot. Click it to pick a target.
 */
function Launcher({ onClick }) {
  return (
    <group position={[LAUNCHER_POS.x, 0, LAUNCHER_POS.z]}
      onClick={(e) => { if (isClick(e)) { e.stopPropagation(); onClick(); } }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}>
      <Box material={M.army} position={[0, 0.42, 0]} scale={[1.3, 0.22, 3.4]} />
      {[-0.62, 0.62].map((x) => [-1.15, -0.35, 1.15].map((z) => (
        <mesh key={`${x}${z}`} geometry={cylinder} material={M.tyre} position={[x, 0.3, z]}
          rotation={[0, 0, Math.PI / 2]} scale={[0.3, 0.22, 0.3]} />
      )))}
      <Box material={M.army} position={[0, 0.95, 1.25]} scale={[1.3, 0.85, 0.9]} />
      <Box material={M.glass} position={[0, 1.12, 1.71]} scale={[1.1, 0.3, 0.02]} />
      <Box material={M.glass} position={[0.66, 1.12, 1.3]} scale={[0.02, 0.3, 0.5]} />
      <Box material={M.glass} position={[-0.66, 1.12, 1.3]} scale={[0.02, 0.3, 0.5]} />
      <mesh geometry={cylinder} material={M.metal} position={[0, 0.6, -0.55]} scale={[0.5, 0.12, 0.5]} />
      <group position={[0, 0.75, -0.2]} rotation={[0.55, 0, 0]}>
        <Box material={M.army} position={[0, 0.35, -0.9]} scale={[1.05, 0.7, 2.1]} />
        {[-0.3, 0, 0.3].map((x) => [0.17, 0.52].map((y) => (
          <mesh key={`${x}${y}`} geometry={cylinder} material={M.tyre} position={[x, y, -1.96]}
            rotation={[Math.PI / 2, 0, 0]} scale={[0.11, 0.02, 0.11]} />
        )))}
      </group>
    </group>
  );
}

/** A missile along +z: white body, red nose, fins. */
function MissileBody(props) {
  return (
    <group {...props}>
      <mesh geometry={cylinder} material={M.missile} rotation={[Math.PI / 2, 0, 0]} scale={[0.14, 1.6, 0.14]} castShadow />
      <mesh material={M.nose} position={[0, 0, 0.95]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.14, 0.32, 16]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <Box key={i} material={M.nose} position={[Math.cos((i * Math.PI) / 2) * 0.16, Math.sin((i * Math.PI) / 2) * 0.16, -0.7]}
          rotation={[0, 0, (i * Math.PI) / 2]} scale={[0.2, 0.02, 0.25]} />
      ))}
    </group>
  );
}

const ARC_HEIGHT = 7; // a low, fast arc that stays in view
function arcPoint(m, t) {
  return new THREE.Vector3(
    m.from.x + (m.to.x - m.from.x) * t,
    1.2 + ARC_HEIGHT * 4 * t * (1 - t),
    m.from.z + (m.to.z - m.from.z) * t,
  );
}

/** A missile in flight, with a smoke trail. Moves every frame from the game's flight time. */
function Missile({ m }) {
  const ref = useRef();
  const trail = useRef([]);
  useFrame(() => {
    const outer = ref.current?.parent;
    if (outer) outer.visible = m.t >= 0; // still in the pod
    const t = Math.min(Math.max(m.t, 0), 0.999);
    const p = arcPoint(m, t);
    const ahead = arcPoint(m, Math.min(1, t + 0.01));
    const g = ref.current;
    if (g) {
      g.position.copy(p);
      g.lookAt(ahead);
    }
    trail.current.forEach((puff, i) => {
      if (!puff) return;
      const tt = Math.max(0, t - (i + 1) * 0.025);
      puff.position.copy(arcPoint(m, tt));
      puff.scale.setScalar(0.18 + i * 0.07);
    });
  });
  return (
    <group>
      <group ref={ref}><MissileBody scale={0.55} /></group>
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} ref={(el) => { trail.current[i] = el; }} geometry={sphere} material={M.smoke} />
      ))}
    </group>
  );
}

/** A blast: a fireball that grows and fades, smoke rising, and a flash of light. */
function Explosion({ e }) {
  const fire = useRef();
  const smoke = useRef();
  const light = useRef();
  useFrame(() => {
    const t = e.t;
    if (fire.current) {
      fire.current.scale.setScalar(0.5 + 4.5 * Math.sqrt(t));
      fire.current.material.opacity = Math.max(0, 1 - t * 1.4);
    }
    if (smoke.current) {
      smoke.current.scale.setScalar(1 + 5 * t);
      smoke.current.position.y = 1 + 6 * t;
      smoke.current.material.opacity = Math.max(0, 0.7 - t * 0.7);
    }
    if (light.current) light.current.intensity = Math.max(0, 80 * (1 - t * 2));
  });
  const fireMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, depthWrite: false }), []);
  const smokeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#555555', transparent: true, depthWrite: false }), []);
  return (
    <group position={[e.x, 0, e.z]}>
      <mesh ref={fire} geometry={sphere} material={fireMat} position={[0, 0.8, 0]} />
      <mesh ref={smoke} geometry={sphere} material={smokeMat} />
      <pointLight ref={light} color="#ff9040" distance={30} position={[0, 3, 0]} />
    </group>
  );
}

/** Where a rival store stood: scorched ground and rubble, until the next day. */
function Crater({ k }) {
  return (
    <group>
      {k.cells.map((c, i) => (
        <group key={`${c.x}-${c.z}`}>
          <Box material={M.scorch} position={[c.x + 0.5, 0.008, c.z + 0.5]} scale={[1, 0.01, 1]} />
          {i % 2 === 0 && (
            <Box material={M.rubble} position={[c.x + 0.3 + (i % 3) * 0.2, 0.08, c.z + 0.6]} scale={[0.35, 0.16, 0.25]}
              rotation={[0, i, 0.3]} />
          )}
        </group>
      ))}
    </group>
  );
}

// ---------- cars and parking ----------

const carMats = new Map();
function carMat(color) {
  if (!carMats.has(color)) carMats.set(color, mat(color, { metalness: 0.35, roughness: 0.35 }));
  return carMats.get(color);
}

/** A small car, nose towards +z; follows the game's car every frame. */
function Car({ car }) {
  const ref = useRef();
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    g.position.set(car.x, 0, car.z);
    g.rotation.y = car.heading;
  });
  const body = carMat(car.color);
  return (
    <group ref={ref} position={[car.x, 0, car.z]} rotation={[0, car.heading, 0]}>
      <Box material={body} position={[0, 0.42, 0]} scale={[1.1, 0.42, 2.3]} />
      <Box material={body} position={[0, 0.8, -0.12]} scale={[0.98, 0.36, 1.25]} />
      <Box material={M.glass} position={[0, 0.8, -0.12]} scale={[1.0, 0.28, 1.1]} />
      <Box material={M.lamp} position={[0.35, 0.45, 1.16]} scale={[0.22, 0.1, 0.03]} />
      <Box material={M.lamp} position={[-0.35, 0.45, 1.16]} scale={[0.22, 0.1, 0.03]} />
      <Box material={M.rear} position={[0.38, 0.47, -1.16]} scale={[0.2, 0.1, 0.03]} />
      <Box material={M.rear} position={[-0.38, 0.47, -1.16]} scale={[0.2, 0.1, 0.03]} />
      {[-0.55, 0.55].map((x) => [-0.75, 0.75].map((z) => (
        <mesh key={`${x}${z}`} geometry={cylinder} material={M.tyre} position={[x, 0.22, z]}
          rotation={[0, 0, Math.PI / 2]} scale={[0.22, 0.16, 0.22]} />
      )))}
    </group>
  );
}

/** Painted parking bays along the curb, and a blue P sign on the sidewalk. */
function Parking({ count }) {
  if (!count) return null;
  const x0 = bayX(0) - BAY_W / 2;
  const x1 = bayX(count - 1) + BAY_W / 2;
  return (
    <group>
      {Array.from({ length: count + 1 }, (_, i) => (
        <Box key={i} material={M.paint} position={[x0 + i * BAY_W, 0.003, BAY_Z]} scale={[0.08, 0.01, 1.3]} />
      ))}
      <Box material={M.paint} position={[(x0 + x1) / 2, 0.003, BAY_Z + 0.65]} scale={[x1 - x0, 0.01, 0.08]} />
      <group position={[x0 + 0.3, 0, BAY_Z - 1.05]}>
        <mesh geometry={cylinder} material={M.metal} position={[0, 0.8, 0]} scale={[0.04, 1.6, 0.04]} />
        <Box material={M.signBlue} position={[0, 1.6, 0.03]} scale={[0.5, 0.5, 0.04]} />
        <mesh position={[0, 1.6, 0.06]}>
          <planeGeometry args={[0.42, 0.42]} />
          <meshBasicMaterial map={pTexture()} transparent />
        </mesh>
      </group>
    </group>
  );
}

let pTex = null;
function pTexture() {
  if (pTex) return pTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffffff';
  g.font = 'bold 104px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('P', 64, 70);
  pTex = new THREE.CanvasTexture(canvas);
  pTex.colorSpace = THREE.SRGBColorSpace;
  return pTex;
}

// ---------- weather ----------

const RAIN_DROPS = 1400;

/** Rain: thin streaks falling over the whole area, reset at the top when they hit the ground. */
function Rain() {
  const ref = useRef();
  const drops = useMemo(() => Array.from({ length: RAIN_DROPS }, () => ({
    x: -12 + Math.random() * (LOT_W + 24),
    z: -8 + Math.random() * (LOT_D + 22),
    y: Math.random() * 14,
    v: 11 + Math.random() * 4,
  })), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const geometry = useMemo(() => new THREE.BoxGeometry(0.012, 0.42, 0.012), []);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: '#c8d8ea', transparent: true, opacity: 0.6 }), []);
  useFrame((_, dt) => {
    const mesh = ref.current;
    if (!mesh) return;
    const step = Math.min(dt, 0.05);
    drops.forEach((d, i) => {
      d.y -= d.v * step;
      if (d.y < 0) d.y += 14;
      dummy.position.set(d.x + d.y * 0.03, d.y, d.z);
      dummy.rotation.z = 0.03;
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geometry, material, RAIN_DROPS]} frustumCulled={false} raycast={() => null} />;
}

// ---------- the whole scene ----------

function Ticker({ game }) {
  useFrame((_, dt) => game.tick(dt));
  return null;
}

export default function Scene({ game, t, placing, onPlaceAt, onOpenFurniture, onOpenComputer, onBuyLand, onRival, onOpenRegister }) {
  const raining = game.s.event?.key === 'rain';
  const { width, depth } = game.s;
  const [hoverCell, setHoverCell] = useState(null);
  const [landHover, setLandHover] = useState(null);
  const [landArea, setLandArea] = useState(null); // {a, b}: Shift-dragging over the lot
  const setLandHoverIfNew = useCallback((p) => {
    setLandHover((old) => (old?.px === p?.px && old?.pz === p?.pz ? old : p));
  }, []);
  useEffect(() => {
    if (!placing) setHoverCell(null);
    else setLandHover(null);
  }, [placing]);
  const packages = game.arrivedPackages();
  // look at the starting store; the rest of the lot is a scroll or a drag away
  const target = useMemo(() => [STORE_START_W / 2 + 2, 0, LOT_D - 1], []);
  const landKey = game.s.land.length;

  return (
    <Canvas
      shadows="percentage"
      camera={{ position: [STORE_START_W / 2 + 2, 11.5, LOT_D + 12], fov: 45, near: 0.1, far: 200 }}
      onPointerMissed={() => { document.body.style.cursor = ''; }}
    >
      <color attach="background" args={[raining ? '#8c98a6' : '#cfe8f7']} />
      <fog attach="fog" args={raining ? ['#8c98a6', 22, 75] : ['#cfe8f7', 40, 110]} />
      <hemisphereLight args={[raining ? '#c9d2dc' : '#fff4e6', '#8fb07a', raining ? 0.75 : 0.9]} />
      {raining && <Rain />}
      <directionalLight
        position={[LOT_W / 2 + 6, 16, LOT_D + 6]}
        intensity={raining ? 0.7 : 1.6}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-near={1}
        shadow-camera-far={120}
        shadow-bias={-0.0005}
      />
      <OrbitControls
        target={target}
        enableDamping
        maxPolarAngle={1.35}
        minDistance={4}
        maxDistance={70}
        makeDefault
      />
      <Ticker game={game} />

      <Outside width={width} depth={depth} />
      <Floor game={game} width={width} depth={depth} landKey={landKey} placing={!!placing} onHover={setHoverCell}
        onPlaceAt={onPlaceAt} onLandHover={setLandHoverIfNew} onBuyLand={onBuyLand} onArea={setLandArea} />
      {!placing && <LandHover game={game} plot={landHover} area={landArea && plotsBetween(landArea.a, landArea.b)} />}
      <Walls game={game} width={width} depth={depth} landKey={landKey} />
      <StoreSign text={t('scene.sign')} game={game} depth={depth} landKey={landKey} />
      <group position={[0, 0, STORE_Z0]}>
        <Home onOpenComputer={onOpenComputer} label={t('scene.home')} computerLabel={t('scene.computer')} />
      </group>
      <Register game={game} waiting={game.waitingAt('main')} label={t('scene.register')} serveLabel={t('scene.serve')} onOpen={onOpenRegister} />
      <Packages game={game} packages={packages} label={t('scene.package')} />

      {game.s.furniture.map((f) => (
        <Furniture key={f.id} f={f} rev={f.rev} x={f.x} z={f.z} rot={f.rot}
          onOpen={onOpenFurniture} disabled={!!placing} />
      ))}
      {placing && <Ghost game={game} placing={placing} cell={hoverCell} />}
      {placing?.type === 'baskets' && <DoorZone game={game} />}
      <Alarms game={game} />
      {game.s.rivals.map((r) => <RivalStore key={r.id} game={game} r={r} onRival={onRival} />)}
      {game.rt.craters.map((k) => <Crater key={k.id} k={k} />)}
      {game.s.launcher && <Launcher onClick={() => onRival(null)} />}
      {game.rt.missiles.map((m) => <Missile key={m.id} m={m} />)}
      <Parking count={game.s.parking} />
      <RegisterSigns game={game} serveLabel={t('scene.serve')} checkLabel={t('scene.check')} />
      {game.rt.cars.map((car) => <Car key={car.id} car={car} />)}
      {game.rt.explosions.map((e) => <Explosion key={e.id} e={e} />)}
      {game.rt.rivalPeople.map((p) => (
        <Person key={p.id} who={p} shirt={p.shirt} skin="#e0ac69" carrying={null} />
      ))}
      <Litter game={game} items={game.s.litter} />
      <People game={game} />
    </Canvas>
  );
}
