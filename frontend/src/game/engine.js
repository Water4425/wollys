// The game simulation. Plain JavaScript with no React or Three.js, so it can be unit tested.
//
// `game.s` is the saved state (plain JSON). `game.rt` holds runtime-only things such as
// customers walking around; those are not saved (closing time clears them anyway).

import {
  BANKRUPT_LIMIT, BASKETS, PARKING, SCAN_MINUTES, SELL_BACK, SELF_CHECK, SKILL, BEAR_BOXES, BEAR_COLORS, BEAR_KEYS, COSTS, DAYS_PER_WEEK, DAY_END, DAY_START,
  DELIVERY_MINUTES, DOOR_X, EMPLOYEES, EMPLOYEE_NAMES, FURNITURE, HOME_D, HOME_W, LAND, LOT_D, LOT_W, PLOT,
  FURNITURE_KEYS, GAME_MINUTES_PER_SECOND, HOUR_CURVE, LAST_ENTRY, MAX_APPEAL, PEAK_CUSTOMERS_PER_HOUR,
  QUEUE_PATIENCE, START_CASH, START_REPUTATION, STORE_START_W, STORE_Z0, THEFT, WALK_SPEED,
  DAILY_EVENTS, GOALS, LITTER, LOANS, MARKETING, SPECIAL_ORDERS,
} from './catalog.js';
import { rivalMethods } from './rivals.js';
import { BAY_Z, trafficMethods } from './traffic.js';

export const SAVE_VERSION = 4;
const PLOTS_W = LOT_W / PLOT;
const PLOTS_D = LOT_D / PLOT;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** The way a piece of furniture faces (its local +z) for rot 0..3. */
/** advanceTime() runs at most this many minutes (30 days) at a time. */
const ADVANCE_MAX = 30 * 24 * 60;

/** How many cells a register's queue can take; more customers wait on the last one. */
const QUEUE_CELLS = 6;

export const FRONT = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }];

/** Index i with probability weights[i] (weights add up to 1), for a random number r in [0, 1). */
function pickIndex(weights, r) {
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** Plot numbers are pz * PLOTS_W + px. */
export function plotId(px, pz) {
  return pz * PLOTS_W + px;
}

/** The home stands on these plots; they can never be bought. */
export function isHomePlot(px, pz) {
  return px * PLOT < HOME_W && pz * PLOT >= STORE_Z0 - HOME_D && pz * PLOT < STORE_Z0;
}

/** The plots of the starting store. */
function startLand() {
  const out = [];
  for (let pz = STORE_Z0 / PLOT; pz < PLOTS_D; pz++) {
    for (let px = 0; px < STORE_START_W / PLOT; px++) out.push(plotId(px, pz));
  }
  return out;
}
const START_PLOTS = startLand().length;
const round2 = (n) => Math.round(n * 100) / 100;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function emptyTotals() {
  return { sales: 0, revenue: 0, caught: 0, ordersDone: 0 };
}

function emptyStats() {
  return {
    revenue: 0, cogs: 0, sales: 0, customers: 0, noStock: 0, tooExpensive: 0, walkedOut: 0,
    stolen: 0, stolenValue: 0, caught: 0,
  };
}

export function newState() {
  const bears = {};
  for (const k of BEAR_KEYS) bears[k] = 0;
  const furniture = {};
  for (const k of FURNITURE_KEYS) furniture[k] = 0;
  furniture.shelf_small = 1; // a starter shelf, still to be placed
  return {
    version: SAVE_VERSION,
    cash: START_CASH,
    day: 1,
    minute: DAY_START,
    width: LOT_W, // the whole lot; what you own is in `land`
    depth: LOT_D,
    land: startLand(),
    prices: {}, // shelf price per colour (the suggested price when not set)
    reputation: START_REPUTATION,
    furniture: [],
    inventory: { bears, furniture },
    packages: [],
    employees: [],
    dayStats: emptyStats(),
    weekStats: emptyStats(),
    reports: [],
    ledger: [],
    summary: null,
    gameOver: false,
    nextId: 1,
    event: null, // today's special event: {key, color?}
    campaigns: [], // running ads: {type, untilDay}
    specialOrders: [], // {id, color, qty, reward, dueDay, offerUntil, status: 'offer' | 'accepted'}
    litter: [], // {id, x, z}
    loan: 0,
    goalsDone: [],
    totals: emptyTotals(), // lifetime numbers, for goals
    rivals: [], // rival stores: {id, name, color, plots, status: 'building' | 'open', progress, door}
    nextRivalId: 1,
    launcher: false,
    parking: 0, // parking spaces built along the curb
    lot: { w: LOT_W, d: LOT_D }, // the lot size this save was made for
  };
}

/** Fill in fields that older saves may lack. */
function migrate(saved) {
  saved = { ...saved };
  if (saved.land && (saved.version ?? 2) < 3) {
    // version 2: a 16 × 10 lot (8 plots wide) with the store from z = 4. The lot grew backwards
    // and to the right, so everything moves back by the difference.
    const dz = STORE_Z0 - 4;
    saved.land = saved.land.map((id) => plotId(id % 8, Math.floor(id / 8) + dz / PLOT));
    saved.furniture = (saved.furniture ?? []).map((f) => ({ ...f, z: f.z + dz }));
    saved.litter = (saved.litter ?? []).map((l) => ({ ...l, z: l.z + dz }));
  } else if (saved.land) {
    // version 3 and later: the lot may have grown since (it grows backwards and to the right, the
    // street stays in front). Move everything back by the extra depth and renumber the plots.
    const old = saved.lot ?? { w: 24, d: 16 };
    if (old.w !== LOT_W || old.d !== LOT_D) {
      const oldPW = old.w / PLOT;
      const dz = LOT_D - old.d;
      const plot = (id) => plotId(id % oldPW, Math.floor(id / oldPW) + dz / PLOT);
      saved.land = saved.land.map(plot);
      saved.furniture = (saved.furniture ?? []).map((f) => ({ ...f, z: f.z + dz }));
      saved.litter = (saved.litter ?? []).map((l) => ({ ...l, z: l.z + dz }));
      saved.rivals = (saved.rivals ?? []).map((r) => ({
        ...r, plots: r.plots.map(plot), door: r.door && { ...r.door, z: r.door.z + dz },
      }));
    }
  } else {
    // version 1: a rectangle of `width` × 6 from z = 0, grown by `expansions` of two columns.
    // It becomes the front of the new lot; everything inside moves back by STORE_Z0.
    const oldWidth = saved.width ?? STORE_START_W;
    const land = [];
    for (let pz = STORE_Z0 / PLOT; pz < PLOTS_D; pz++) {
      for (let px = 0; px < Math.min(oldWidth, LOT_W) / PLOT; px++) land.push(plotId(px, pz));
    }
    saved.land = land;
    saved.furniture = (saved.furniture ?? []).map((f) => ({ ...f, z: f.z + STORE_Z0 }));
    saved.litter = (saved.litter ?? []).map((l) => ({ ...l, z: l.z + STORE_Z0 }));
    // one price per colour now: keep the first shelf price set for each colour
    const prices = {};
    for (const f of saved.furniture) for (const [k, p] of Object.entries(f.prices ?? {})) prices[k] ??= p;
    saved.prices = { ...prices, ...(saved.prices ?? {}) };
    saved.goalsDone = (saved.goalsDone ?? []).map((g) => ({ expand1: 'land1', expand4: 'land12' }[g] ?? g));
    delete saved.expansions;
  }
  // the prison and the space rockets are gone
  delete saved.prison;
  delete saved.spacePad;
  saved.width = LOT_W;
  saved.depth = LOT_D;
  saved.lot = { w: LOT_W, d: LOT_D };
  saved.version = SAVE_VERSION;
  const s = { ...newState(), ...saved };
  s.inventory = {
    bears: { ...newState().inventory.bears, ...(saved.inventory?.bears ?? {}) },
    furniture: { ...Object.fromEntries(FURNITURE_KEYS.map((k) => [k, 0])), ...(saved.inventory?.furniture ?? {}) },
  };
  s.dayStats = { ...emptyStats(), ...(saved.dayStats ?? {}) };
  s.weekStats = { ...emptyStats(), ...(saved.weekStats ?? {}) };
  s.totals = { ...emptyTotals(), ...(saved.totals ?? {}) };
  for (const f of s.furniture) {
    delete f.prices;
    f.rev ??= 0;
    f.slots ??= new Array(FURNITURE[f.type].slots).fill(null);
  }
  return s;
}

export function footprint(type, rot) {
  const def = FURNITURE[type];
  return rot % 2 === 0 ? { w: def.w, d: def.d } : { w: def.d, d: def.w };
}

export function weekday(day) {
  return (day - 1) % DAYS_PER_WEEK; // 0 = Monday
}

export class Game {
  constructor(saved, { random = Math.random } = {}) {
    this.s = saved ? migrate(saved) : newState();
    this.random = random;
    this.rt = {
      customers: [], queue: [], staff: [], nextCid: 1, alarms: {},
      rivalPeople: [], missiles: [], explosions: [], craters: [], cars: [], scans: {},
    };
    this.listeners = new Set();
    this.events = [];
    this.version = 0;
    this.dirty = false;
    this.paused = false;
    this.emitTimer = 0;
    this.syncStaff();
    this.syncRivals();
  }

  // ---------- subscription (for React) ----------

  subscribe = (fn) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getVersion = () => this.version;

  emit() {
    this.version++;
    for (const fn of this.listeners) fn();
  }

  changed() {
    this.dirty = true;
    this.emit();
  }

  /** Something to show the player as a notification; `key` is an i18n key. */
  notify(key, vars = {}, kind = 'info') {
    this.events.push({ id: `${Date.now()}-${Math.random()}`, key, vars, kind });
    if (this.events.length > 20) this.events.shift();
  }

  log(key, amount, vars = {}) {
    this.s.ledger.unshift({ day: this.s.day, minute: Math.floor(this.s.minute), key, amount: round2(amount), vars });
    if (this.s.ledger.length > 60) this.s.ledger.length = 60;
  }

  serialize() {
    return JSON.stringify(this.s);
  }

  // ---------- time ----------

  get absMinute() {
    return (this.s.day - 1) * 1440 + this.s.minute;
  }

  /** Whether checkpoint `id` is sounding its alarm (it flashes red). */
  alarmOn(id) {
    return (this.rt.alarms[id] ?? 0) > this.absMinute;
  }

  /** Whether checkpoint `id` just let a paying customer through (it shows green). */
  scanOk(id) {
    return (this.rt.scans[id] ?? 0) > this.absMinute;
  }

  get isOpen() {
    return !this.s.summary && !this.s.gameOver;
  }

  // ---------- layout ----------

  get layout() {
    const d = this.s.depth;
    return {
      door: { x: DOOR_X, z: d - 1 },
      register: { x: 0, z: d - 2 },
      checkout: { x: 1, z: d - 2 },
      queueLane: [{ x: 1, z: d - 2 }, { x: 1, z: d - 3 }, { x: 1, z: d - 4 }],
      staffDoor: { x: 1, z: STORE_Z0 },
      outsideDoor: { x: DOOR_X + 0.5, z: d + 0.9 },
      deliverySpot: { x: DOOR_X + 2.4, z: d + 1.1 },
      homeSpot: { x: 1.5, z: STORE_Z0 - 1.2 },
    };
  }

  // ---------- land ----------

  /**
   * Owned cells as a width × depth grid (1 = part of the store). Cached until land changes: buying
   * land always puts a new array in s.land, so comparing the array itself is enough (and cheap; this
   * is called thousands of times per game minute).
   */
  ownedGrid() {
    const key = this.s.land;
    if (this._ownedKey !== key || this._ownedLen !== key.length) {
      this._ownedLen = key.length;
      const g = new Uint8Array(LOT_W * LOT_D);
      for (const id of this.s.land) {
        const px = id % PLOTS_W;
        const pz = (id - px) / PLOTS_W;
        for (let i = 0; i < PLOT; i++) for (let j = 0; j < PLOT; j++) g[(pz * PLOT + j) * LOT_W + px * PLOT + i] = 1;
      }
      this._owned = g;
      this._ownedKey = key;
    }
    return this._owned;
  }

  ownsCell(x, z) {
    return x >= 0 && z >= 0 && x < LOT_W && z < LOT_D && this.ownedGrid()[z * LOT_W + x] === 1;
  }

  ownedCells() {
    const g = this.ownedGrid();
    const out = [];
    for (let i = 0; i < g.length; i++) if (g[i]) out.push({ x: i % LOT_W, z: Math.floor(i / LOT_W) });
    return out;
  }

  plotsBought() {
    return Math.max(0, this.s.land.length - START_PLOTS);
  }

  landPrice() {
    return LAND.base + LAND.step * this.plotsBought();
  }

  /** 'owned', 'home' or 'buyable'. */
  plotStatus(px, pz) {
    if (px < 0 || pz < 0 || px >= PLOTS_W || pz >= PLOTS_D) return 'outside';
    if (this.s.land.includes(plotId(px, pz))) return 'owned';
    if (isHomePlot(px, pz)) return 'home';
    if (this.rivalOfPlot(plotId(px, pz))) return 'rival';
    return 'buyable';
  }

  /** The plot of a cell (or of any point on the lot). */
  plotAt(x, z) {
    return { px: Math.floor(x / PLOT), pz: Math.floor(z / PLOT) };
  }

  /**
   * What buying plot (px, pz) takes: that plot plus the fewest plots that connect it to the store
   * (never through the home), and what they cost together. Null when it cannot be bought.
   */
  landOffer(px, pz) {
    return this.landOfferMany([{ px, pz }]);
  }

  /**
   * One offer for several plots (an area dragged over the grass): every buyable plot in the list,
   * each joined to the store, or to plots already in the offer, by the fewest plots in between.
   * Null when none of them can be bought.
   */
  landOfferMany(list) {
    const planned = new Set();
    const isMine = (id) => planned.has(id) || this.s.land.includes(id);
    const targets = list.filter((p) => this.plotStatus(p.px, p.pz) === 'buyable');
    if (!targets.length) return null;
    // the plots nearest to the store first, so the rest can join onto them
    const dist = (p) => Math.min(...this.s.land.map((id) => Math.abs(id % PLOTS_W - p.px) + Math.abs(Math.floor(id / PLOTS_W) - p.pz)));
    targets.sort((m, n) => dist(m) - dist(n));
    for (const t of targets) {
      const start = plotId(t.px, t.pz);
      if (planned.has(start)) continue;
      // breadth-first search from the plot to the nearest land that is (or will be) yours
      const prev = new Map([[start, null]]);
      const todo = [[t.px, t.pz]];
      let reached = null;
      for (let i = 0; i < todo.length && reached === null; i++) {
        const [x, z] = todo[i];
        for (const [dx, dz] of DIRS) {
          const nx = x + dx;
          const nz = z + dz;
          const id = plotId(nx, nz);
          if (nx < 0 || nz < 0 || nx >= PLOTS_W || nz >= PLOTS_D || prev.has(id)) continue;
          if (isMine(id)) {
            reached = plotId(x, z);
            break;
          }
          if (this.plotStatus(nx, nz) !== 'buyable') continue;
          prev.set(id, plotId(x, z));
          todo.push([nx, nz]);
        }
      }
      if (reached === null) continue; // walled in: cannot be joined to the store
      for (let id = reached; id !== null; id = prev.get(id)) planned.add(id);
    }
    if (!planned.size) return null;
    const plots = [...planned].map((id) => ({ px: id % PLOTS_W, pz: Math.floor(id / PLOTS_W) }));
    const bought = this.plotsBought();
    let cost = 0;
    for (let i = 0; i < plots.length; i++) cost += LAND.base + LAND.step * (bought + i);
    return { plots, cost };
  }

  plotsGrid() {
    const rows = [];
    for (let pz = 0; pz < PLOTS_D; pz++) {
      rows.push(Array.from({ length: PLOTS_W }, (_, px) => ({ px, pz, status: this.plotStatus(px, pz) })));
    }
    return rows;
  }

  /** Buy plot (px, pz), with the plots that connect it to the store (see landOffer). */
  buyLand(px, pz) {
    return this.buyLandMany([{ px, pz }]);
  }

  /** Buy several plots at once (see landOfferMany). */
  buyLandMany(list) {
    const offer = this.landOfferMany(list);
    if (!this.isOpen || !offer) return false;
    const cost = offer.cost;
    if (this.s.cash < cost) {
      this.notify('toast.noCash', {}, 'bad');
      return false;
    }
    this.s.cash = round2(this.s.cash - cost);
    this.s.land = [...this.s.land, ...offer.plots.map((p) => plotId(p.px, p.pz))];
    this.log('ledger.land', -cost);
    this.notify('toast.landBought');
    this.rerouteAll();
    this.changed();
    return true;
  }

  isReserved(x, z) {
    const L = this.layout;
    const same = (c) => c.x === x && c.z === z;
    if (same(L.door) || same(L.register) || same(L.staffDoor) || L.queueLane.some(same)) return true;
    // the queue in front of a placed register stays free
    for (const f of this.s.furniture) {
      if (!FURNITURE[f.type].register) continue;
      const d = FRONT[f.rot % 4];
      if ((x === f.x + d.x && z === f.z + d.z) || (x === f.x + 2 * d.x && z === f.z + 2 * d.z)) return true;
    }
    return false;
  }

  /** Is cell (x, z) close enough to the door for the basket stand? */
  nearDoor(x, z) {
    const L = this.layout;
    return Math.hypot(x - L.door.x, z - L.door.z) <= BASKETS.range;
  }

  /** Is (x, z) a cell of the store (land you own)? */
  inBounds(x, z) {
    return this.ownsCell(x, z);
  }

  cellsOf(type, x, z, rot) {
    const { w, d } = footprint(type, rot);
    const cells = [];
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) cells.push({ x: x + i, z: z + j });
    return cells;
  }

  /** Grid of blocked cells: land you do not own, the register and furniture. */
  blockedGrid(extra = null, ignoreId = null) {
    const { width, depth } = this.s;
    const owned = this.ownedGrid();
    const g = new Uint8Array(width * depth);
    for (let i = 0; i < g.length; i++) g[i] = owned[i] ? 0 : 1;
    const L = this.layout;
    g[L.register.z * width + L.register.x] = 1;
    const mark = (f) => {
      for (const c of this.cellsOf(f.type, f.x, f.z, f.rot)) if (this.inBounds(c.x, c.z)) g[c.z * width + c.x] = 1;
    };
    for (const f of this.s.furniture) if (f.id !== ignoreId && !FURNITURE[f.type].walkThrough) mark(f);
    if (extra && !FURNITURE[extra.type].walkThrough) mark(extra);
    return g;
  }

  /** Breadth-first search over walkable cells; returns the list of cells from start to the first goal. */
  findPath(start, isGoal, grid = this.blockedGrid()) {
    const { width, depth } = this.s;
    const sx = clamp(Math.floor(start.x), 0, width - 1);
    const sz = clamp(Math.floor(start.z), 0, depth - 1);
    const prev = new Int32Array(width * depth).fill(-2);
    const q = [sz * width + sx];
    prev[q[0]] = -1;
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi];
      const cx = cur % width;
      const cz = (cur - cx) / width;
      if (isGoal(cx, cz)) {
        const path = [];
        for (let c = cur; c !== -1; c = prev[c]) path.push({ x: c % width, z: Math.floor(c / width) });
        return path.reverse();
      }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= width || nz >= depth) continue;
        const n = nz * width + nx;
        if (prev[n] !== -2 || grid[n]) continue;
        prev[n] = cur;
        q.push(n);
      }
    }
    return null;
  }

  isAdjacentTo(f, x, z) {
    return this.cellsOf(f.type, f.x, f.z, f.rot).some((c) => Math.abs(c.x - x) + Math.abs(c.z - z) === 1);
  }

  /** Can `type` be placed with its corner at (x, z)? Everything must stay reachable from the door. */
  canPlace(type, x, z, rot, ignoreId = null) {
    const cells = this.cellsOf(type, x, z, rot);
    if (type === 'baskets' && !this.nearDoor(x, z)) return false; // baskets go at the entrance
    if (FURNITURE[type].register) {
      // a register needs a free cell in front of it for the queue
      const d = FRONT[rot % 4];
      const fx = x + d.x;
      const fz = z + d.z;
      if (!this.inBounds(fx, fz) || this.isReserved(fx, fz)
        || this.s.furniture.some((f) => f.id !== ignoreId && this.cellsOf(f.type, f.x, f.z, f.rot).some((c) => c.x === fx && c.z === fz))) return false;
    }
    const grid = this.blockedGrid(null, ignoreId);
    const { width } = this.s;
    const L0 = this.layout;
    // a walk-through gate may stand in the doorway; nothing else may stand on a reserved cell
    const walk = FURNITURE[type].walkThrough;
    const taken = new Set();
    for (const f of this.s.furniture) {
      if (f.id !== ignoreId) for (const c of this.cellsOf(f.type, f.x, f.z, f.rot)) taken.add(c.z * width + c.x);
    }
    for (const c of cells) {
      const reserved = this.isReserved(c.x, c.z) && !(walk && c.x === L0.door.x && c.z === L0.door.z);
      if (!this.inBounds(c.x, c.z) || reserved || grid[c.z * width + c.x] || taken.has(c.z * width + c.x)) return false;
    }
    const candidate = { type, x, z, rot, id: '__new' };
    const full = this.blockedGrid(candidate, ignoreId);
    // flood fill from the door
    const reach = new Uint8Array(full.length);
    const L = this.layout;
    const stack = [L.door.z * width + L.door.x];
    reach[stack[0]] = 1;
    while (stack.length) {
      const cur = stack.pop();
      const cx = cur % width;
      const cz = (cur - cx) / width;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!this.inBounds(nx, nz)) continue;
        const n = nz * width + nx;
        if (reach[n] || full[n]) continue;
        reach[n] = 1;
        stack.push(n);
      }
    }
    const reachable = (c) => reach[c.z * width + c.x] === 1;
    if (!reachable(L.checkout) || !reachable(L.staffDoor)) return false;
    // every register's queue must stay reachable too
    for (const f of [...this.s.furniture.filter((p) => p.id !== ignoreId), candidate]) {
      if (!FURNITURE[f.type].register) continue;
      const d = FRONT[f.rot % 4];
      if (!reachable({ x: f.x + d.x, z: f.z + d.z })) return false;
    }
    const pieces = [...this.s.furniture.filter((f) => f.id !== ignoreId), candidate];
    return pieces.every((f) => {
      if (FURNITURE[f.type].slots === 0) return true; // plants need no access
      return this.cellsOf(f.type, f.x, f.z, f.rot).some((c) =>
        [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => {
          const n = { x: c.x + dx, z: c.z + dz };
          return this.inBounds(n.x, n.z) && reachable(n);
        }),
      );
    });
  }

  // ---------- derived numbers ----------

  bearsOnDisplay() {
    let n = 0;
    for (const f of this.s.furniture) for (const c of f.slots) if (c) n++;
    return n;
  }

  appeal() {
    let a = 0;
    for (const f of this.s.furniture) a += FURNITURE[f.type].appeal;
    return Math.min(MAX_APPEAL, a);
  }

  weeklyCosts() {
    const s = this.s;
    const rent = COSTS.rentBase + COSTS.rentPerPlot * this.plotsBought();
    let power = COSTS.electricityBase + COSTS.electricityPerTile * s.land.length * PLOT * PLOT
      + COSTS.electricityPerEmployee * s.employees.length;
    for (const f of s.furniture) power += FURNITURE[f.type].power;
    const wages = s.employees.reduce((sum, e) => sum + EMPLOYEES[e.role].wage, 0);
    const interest = round2(s.loan * LOANS.weeklyRate);
    return {
      rent: round2(rent), electricity: round2(power), wages: round2(wages), interest,
      total: round2(rent + power + wages + interest),
    };
  }

  /** The shelf price of a colour; the same on every shelf. (`f` is accepted for older callers.) */
  priceOf(f, color) {
    if (typeof f === 'string') color = f;
    return this.s.prices[color] ?? BEAR_COLORS[color].suggested;
  }

  // ---------- player actions ----------

  bearBoxPrice(color, qty) {
    const box = BEAR_BOXES.find((b) => b.qty === qty);
    return round2(BEAR_COLORS[color].cost * qty * (1 - (box?.discount ?? 0)) * (1 - this.saleDiscount(color)));
  }

  /** Today's supplier discount on a colour (0 when there is no sale). */
  saleDiscount(color) {
    const e = this.s.event;
    return e?.key === 'sale' && e.color === color ? DAILY_EVENTS.sale.discount : 0;
  }

  orderBears(color, qty) {
    if (!BEAR_COLORS[color] || !BEAR_BOXES.some((b) => b.qty === qty)) return false;
    return this.order({ kind: 'bear', key: color, qty }, this.bearBoxPrice(color, qty));
  }

  orderFurniture(type) {
    if (!FURNITURE[type]) return false;
    return this.order({ kind: 'furniture', key: type, qty: 1 }, FURNITURE[type].price);
  }

  order(item, price) {
    if (!this.isOpen) {
      this.notify('toast.closed', {}, 'bad');
      return false;
    }
    if (this.s.cash < price) {
      this.notify('toast.noCash', {}, 'bad');
      return false;
    }
    this.s.cash = round2(this.s.cash - price);
    this.s.packages.push({ id: this.s.nextId++, item, arrivesAt: this.absMinute + DELIVERY_MINUTES });
    this.log(item.kind === 'bear' ? 'ledger.orderBears' : 'ledger.orderFurniture', -price, { key: item.key, qty: item.qty });
    this.notify('toast.ordered', { minutes: DELIVERY_MINUTES });
    this.changed();
    return true;
  }

  arrivedPackages() {
    return this.s.packages.filter((p) => p.arrivesAt <= this.absMinute);
  }

  unpack(id) {
    const p = this.s.packages.find((x) => x.id === id && x.arrivesAt <= this.absMinute);
    if (!p) return false;
    this.s.packages = this.s.packages.filter((x) => x !== p);
    const inv = p.item.kind === 'bear' ? this.s.inventory.bears : this.s.inventory.furniture;
    inv[p.item.key] = (inv[p.item.key] ?? 0) + p.item.qty;
    this.changed();
    return true;
  }

  unpackAll() {
    for (const p of this.arrivedPackages()) this.unpack(p.id);
  }

  place(type, x, z, rot) {
    if (!this.isOpen || (this.s.inventory.furniture[type] ?? 0) < 1 || !this.canPlace(type, x, z, rot)) return null;
    this.s.inventory.furniture[type]--;
    const f = {
      id: this.s.nextId++, type, x, z, rot,
      slots: new Array(FURNITURE[type].slots).fill(null), restock: null, rev: 0,
    };
    this.s.furniture.push(f);
    this.rerouteAll();
    this.changed();
    return f;
  }

  /** Move placed furniture; bears, prices and restock settings come along. */
  moveFurniture(id, x, z, rot) {
    const f = this.findFurniture(id);
    if (!f || !this.isOpen || !this.canPlace(f.type, x, z, rot, id)) return false;
    Object.assign(f, { x, z, rot });
    f.rev++;
    this.rerouteAll();
    this.changed();
    return true;
  }

  /** Take furniture back into the stockroom; any bears on it go back too. */
  pickUp(id) {
    const f = this.findFurniture(id);
    if (!f) return false;
    // customers holding a bear from it keep it; customers walking to it look elsewhere
    for (const c of f.slots) if (c) this.s.inventory.bears[c]++;
    this.s.furniture = this.s.furniture.filter((x) => x !== f);
    this.s.inventory.furniture[f.type]++;
    for (const e of this.s.employees) if (e.register === id) e.register = 'main';
    for (const c of this.rt.queue) if (c.reg === id) c.reg = 'main';
    for (const c of this.rt.customers) if (c.target === id && c.state !== 'queue' && c.state !== 'steal') this.leave(c);
    this.rerouteAll();
    this.changed();
    return true;
  }

  findFurniture(id) {
    return this.s.furniture.find((f) => f.id === id);
  }

  addBear(id, slot, color) {
    const f = this.findFurniture(id);
    if (!f || f.slots[slot] !== null || slot < 0 || slot >= f.slots.length || !(this.s.inventory.bears[color] > 0)) return false;
    this.s.inventory.bears[color]--;
    f.slots[slot] = color;
    f.lastColor = color;
    f.rev++;
    this.changed();
    return true;
  }

  removeBear(id, slot) {
    const f = this.findFurniture(id);
    const color = f?.slots[slot];
    if (!color) return false;
    f.slots[slot] = null;
    this.s.inventory.bears[color]++;
    f.rev++;
    this.changed();
    return true;
  }

  /** Put `color` in every empty slot, as far as stock allows. Returns how many were placed. */
  fillShelf(id, color) {
    const f = this.findFurniture(id);
    if (!f) return 0;
    let n = 0;
    for (let i = 0; i < f.slots.length; i++) {
      if (f.slots[i] === null && this.s.inventory.bears[color] > 0) {
        f.slots[i] = color;
        this.s.inventory.bears[color]--;
        n++;
      }
    }
    if (n) {
      f.lastColor = color;
      f.rev++;
      this.changed();
    }
    return n;
  }

  clearShelf(id) {
    const f = this.findFurniture(id);
    if (!f) return;
    for (let i = 0; i < f.slots.length; i++) if (f.slots[i]) this.removeBear(id, i);
  }

  /** Set the shelf price of a colour, for every shelf. */
  setPrice(color, price) {
    const p = round2(Number(price));
    if (!BEAR_COLORS[color] || !Number.isFinite(p) || p < 0 || p > 9999) return false;
    this.s.prices = { ...this.s.prices, [color]: p };
    this.changed();
    return true;
  }

  setRestock(id, color) {
    const f = this.findFurniture(id);
    if (!f) return;
    f.restock = color && BEAR_COLORS[color] ? color : null;
    this.changed();
  }

  hire(role) {
    const def = EMPLOYEES[role];
    if (!def || !this.isOpen) return false;
    if (this.s.employees.filter((e) => e.role === role).length >= def.max) return false;
    if (this.s.cash < def.hireFee) {
      this.notify('toast.noCash', {}, 'bad');
      return false;
    }
    const used = new Set(this.s.employees.map((e) => e.name));
    let free = EMPLOYEE_NAMES.filter((n) => !used.has(n));
    // with many staff the names get a number: Sanne 2, Daan 2, ...
    for (let k = 2; !free.length; k++) free = EMPLOYEE_NAMES.map((n) => `${n} ${k}`).filter((n) => !used.has(n));
    const name = free[Math.floor(this.random() * free.length)];
    this.s.cash = round2(this.s.cash - def.hireFee);
    const e = { id: this.s.nextId++, role, name, hiredDay: this.s.day, xp: 0 };
    if (role === 'cashier') {
      // the first register without a cashier
      const taken = new Set(this.s.employees.filter((x) => x.role === 'cashier').map((x) => x.register ?? 'main'));
      e.register = this.registers().find((r) => !r.self && !taken.has(r.id))?.id ?? 'main';
    }
    this.s.employees.push(e);
    this.log('ledger.hireFee', -def.hireFee, { name });
    this.notify('toast.hired', { name });
    this.syncStaff();
    this.changed();
    return true;
  }

  fire(id) {
    const e = this.s.employees.find((x) => x.id === id);
    if (!e) return false;
    this.s.employees = this.s.employees.filter((x) => x !== e);
    this.syncStaff();
    this.changed();
    return true;
  }

  // ---------- skill ----------

  /** 1..5: employees get better the longer they work here. */
  level(e) {
    return 1 + SKILL.levels.filter((t) => (e?.xp ?? 0) >= t).length;
  }

  /** Progress to the next level, 0..1 (1 at the top level). */
  levelProgress(e) {
    const lv = this.level(e);
    if (lv > SKILL.levels.length) return 1;
    const from = SKILL.levels[lv - 2] ?? 0;
    return ((e.xp ?? 0) - from) / (SKILL.levels[lv - 1] - from);
  }

  employee(id) {
    return this.s.employees.find((e) => e.id === id);
  }

  /** How much faster than a beginner this employee (or staff member on the floor) works. */
  speedOf(st) {
    return 1 + SKILL.speed * (this.level(this.employee(st.id)) - 1);
  }

  // ---------- cash registers ----------

  /**
   * Every register: the main one by the door and any you placed. `front` is where the first
   * customer stands, `dir` the way the queue grows, `lane` the cells kept free for it.
   */
  registers() {
    const L = this.layout;
    const out = [{
      id: 'main', x: L.register.x, z: L.register.z, front: L.checkout, dir: { x: 0, z: -1 }, lane: L.queueLane,
      face: -Math.PI / 2, staffAt: { x: L.register.x + 0.3, z: L.register.z + 0.5, heading: Math.PI / 2 },
    }];
    for (const f of this.s.furniture) {
      if (!FURNITURE[f.type].register) continue;
      const d = FRONT[f.rot % 4];
      const front = { x: f.x + d.x, z: f.z + d.z };
      out.push({
        id: f.id, self: !!FURNITURE[f.type].self, x: f.x, z: f.z, front, dir: d, lane: [front, { x: front.x + d.x, z: front.z + d.z }],
        face: Math.atan2(-d.x, -d.z),
        staffAt: { x: f.x + 0.5 - d.x * 0.55, z: f.z + 0.5 - d.z * 0.55, heading: Math.atan2(d.x, d.z) },
      });
    }
    return out;
  }

  register(id) {
    return this.registers().find((r) => r.id === (id ?? 'main')) ?? null;
  }

  /** The cashier working at a register (the first one assigned), or null. */
  cashierAt(regId) {
    const id = regId ?? 'main';
    const e = this.s.employees.find((x) => x.role === 'cashier' && (x.register ?? 'main') === id);
    return e ? this.rt.staff.find((st) => st.id === e.id) ?? null : null;
  }

  /** Send a cashier to another register. */
  assignCashier(empId, regId) {
    const e = this.employee(empId);
    if (!e || e.role !== 'cashier' || !this.register(regId) || this.register(regId).self) return false;
    e.register = regId;
    this.changed();
    return true;
  }

  /**
   * The cells the queue of register `reg` stands on, first in line first: straight out from the
   * front of the register while the floor is free, then winding into the nearest free cells (never
   * into shelves, walls or another register's queue). At most QUEUE_CELLS.
   */
  queueCells(reg) {
    const width = this.s.width;
    const grid = this.blockedGrid();
    const others = new Set();
    for (const r of this.registers()) {
      if (r.id !== reg.id) for (const c of r.lane) others.add(c.z * width + c.x);
    }
    const free = (x, z) => this.ownsCell(x, z) && !grid[z * width + x] && !others.has(z * width + x);
    const cells = [reg.front];
    const used = new Set([reg.front.z * width + reg.front.x]);
    let cur = reg.front;
    while (cells.length < QUEUE_CELLS) {
      const next = { x: cur.x + reg.dir.x, z: cur.z + reg.dir.z };
      if (!free(next.x, next.z)) break;
      cells.push(next);
      used.add(next.z * width + next.x);
      cur = next;
    }
    // no room to go straight on: the nearest free cells from the end of the line
    const todo = [cur];
    for (let i = 0; i < todo.length && cells.length < QUEUE_CELLS; i++) {
      for (const [dx, dz] of [[reg.dir.x, reg.dir.z], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = { x: todo[i].x + dx, z: todo[i].z + dz };
        const k = n.z * width + n.x;
        if (used.has(k) || !free(n.x, n.z)) continue;
        used.add(k);
        cells.push(n);
        todo.push(n);
        if (cells.length >= QUEUE_CELLS) break;
      }
    }
    return cells;
  }

  /** Where a customer of register `reg` stands when `i` people are in front of them. */
  queueSpot(i, reg = this.register('main')) {
    const cells = this.queueCells(reg);
    return center(cells[Math.min(i, cells.length - 1)]);
  }

  queueIndex(c) {
    const reg = c.reg ?? 'main';
    return this.rt.queue.filter((q) => (q.reg ?? 'main') === reg).indexOf(c);
  }

  // ---------- selling stock ----------

  /** Sell bears (or rabbits) from the stockroom for SELL_BACK of the wholesale price. */
  sellBears(color, n = 1) {
    const inv = this.s.inventory.bears;
    const k = Math.min(Math.floor(n), inv[color] ?? 0);
    if (!this.isOpen || !BEAR_COLORS[color] || k < 1) return false;
    const pay = round2(k * BEAR_COLORS[color].cost * SELL_BACK);
    inv[color] -= k;
    this.s.cash = round2(this.s.cash + pay);
    this.log('ledger.sold', pay);
    this.notify('toast.sold', { money: pay });
    this.changed();
    return true;
  }

  /** Sell a piece of furniture from the stockroom. */
  sellFurniture(type) {
    const inv = this.s.inventory.furniture;
    if (!this.isOpen || !FURNITURE[type] || !(inv[type] > 0)) return false;
    const pay = round2(FURNITURE[type].price * SELL_BACK);
    inv[type]--;
    this.s.cash = round2(this.s.cash + pay);
    this.log('ledger.sold', pay);
    this.notify('toast.sold', { money: pay });
    this.changed();
    return true;
  }

  /** Sell a placed piece: its bears go back to the stockroom first. */
  sellPlaced(id) {
    const f = this.findFurniture(id);
    if (!f || !this.isOpen) return false;
    this.pickUp(id);
    return this.sellFurniture(f.type);
  }

  /** Cheat: add (or with a negative amount, remove) cash. Available as addMoney(n) in the browser console. */
  addMoney(amount) {
    const n = round2(Number(amount));
    if (!Number.isFinite(n) || n === 0) return false;
    this.s.cash = round2(this.s.cash + n);
    this.log('ledger.cheat', n);
    this.changed();
    return true;
  }

  // ---------- marketing ----------

  activeCampaigns() {
    return this.s.campaigns.filter((c) => c.untilDay >= this.s.day);
  }

  /** Extra share of customers from running ads (0.3 = +30%). */
  marketingBoost() {
    return this.activeCampaigns().reduce((sum, c) => sum + MARKETING[c.type].boost, 0);
  }

  startCampaign(type) {
    const def = MARKETING[type];
    if (!def) return false;
    if (!this.isOpen) {
      this.notify('toast.closed', {}, 'bad');
      return false;
    }
    if (this.activeCampaigns().some((c) => c.type === type)) return false;
    if (this.s.cash < def.price) {
      this.notify('toast.noCash', {}, 'bad');
      return false;
    }
    this.s.cash = round2(this.s.cash - def.price);
    this.s.campaigns = [...this.activeCampaigns(), { type, untilDay: this.s.day + def.days - 1 }];
    this.log('ledger.marketing', -def.price, { type });
    this.notify('toast.campaign', { type });
    this.changed();
    return true;
  }

  // ---------- special orders ----------

  offerSpecialOrder() {
    const so = SPECIAL_ORDERS;
    const color = this.pickWantedColor(false);
    const qty = so.sizes[Math.floor(this.random() * so.sizes.length)];
    const reward = Math.round((qty * BEAR_COLORS[color].suggested * so.premium) / 5) * 5;
    const dueDay = this.s.day + so.minDays + Math.floor(this.random() * (so.maxDays - so.minDays + 1));
    const order = { id: this.s.nextId++, color, qty, reward, dueDay, offerUntil: this.s.day + so.offerDays - 1, status: 'offer' };
    this.s.specialOrders.push(order);
    this.notify('toast.newOrder', { qty, color });
    return order;
  }

  findOrder(id) {
    return this.s.specialOrders.find((o) => o.id === id);
  }

  acceptOrder(id) {
    const o = this.findOrder(id);
    if (!o || o.status !== 'offer') return false;
    o.status = 'accepted';
    this.changed();
    return true;
  }

  declineOrder(id) {
    const o = this.findOrder(id);
    if (!o || o.status !== 'offer') return false;
    this.s.specialOrders = this.s.specialOrders.filter((x) => x !== o);
    this.changed();
    return true;
  }

  /** Hand over an accepted order from the stockroom. */
  deliverOrder(id) {
    const o = this.findOrder(id);
    const s = this.s;
    if (!o || o.status !== 'accepted' || !this.isOpen || s.inventory.bears[o.color] < o.qty) return false;
    s.inventory.bears[o.color] -= o.qty;
    s.cash = round2(s.cash + o.reward);
    const cogs = BEAR_COLORS[o.color].cost * o.qty;
    for (const st of [s.dayStats, s.weekStats]) {
      st.revenue = round2(st.revenue + o.reward);
      st.cogs = round2(st.cogs + cogs);
      st.sales += o.qty;
    }
    s.totals.sales += o.qty;
    s.totals.revenue = round2(s.totals.revenue + o.reward);
    s.totals.ordersDone++;
    s.reputation = clamp(s.reputation + 2, 0, 100);
    s.specialOrders = s.specialOrders.filter((x) => x !== o);
    this.log('ledger.specialOrder', o.reward, { qty: o.qty, key: o.color });
    this.notify('toast.orderDone', { reward: o.reward });
    this.checkGoals();
    this.changed();
    return true;
  }

  /** Morning bookkeeping: drop old offers, fail overdue orders, maybe offer a new one. */
  updateSpecialOrders() {
    const s = this.s;
    const keep = [];
    for (const o of s.specialOrders) {
      if (o.status === 'offer' && o.offerUntil < s.day) continue;
      if (o.status === 'accepted' && o.dueDay < s.day) {
        s.reputation = clamp(s.reputation - SPECIAL_ORDERS.failReputation, 0, 100);
        this.notify('toast.orderFailed', { qty: o.qty, color: o.color }, 'bad');
        continue;
      }
      keep.push(o);
    }
    s.specialOrders = keep;
    if (keep.length < SPECIAL_ORDERS.maxOpen && this.random() < SPECIAL_ORDERS.chance) this.offerSpecialOrder();
  }

  // ---------- litter ----------

  /** Share of customers lost to a dirty store (0..maxPenalty). */
  litterPenalty() {
    return Math.min(LITTER.maxPenalty, this.s.litter.length * LITTER.customerPenalty);
  }

  dropLitter(c) {
    const s = this.s;
    if (c.z >= s.depth || s.litter.length >= LITTER.max || this.random() >= LITTER.chance) return;
    const x = clamp(Math.floor(c.x), 0, s.width - 1);
    const z = clamp(Math.floor(c.z), 0, s.depth - 1);
    if (this.blockedGrid()[z * s.width + x]) return;
    s.litter.push({ id: s.nextId++, x: x + 0.2 + this.random() * 0.6, z: z + 0.2 + this.random() * 0.6, rot: this.random() * 6.28 });
    this.dirty = true;
  }

  cleanLitter(id) {
    const before = this.s.litter.length;
    this.s.litter = this.s.litter.filter((l) => l.id !== id);
    if (this.s.litter.length === before) return false;
    this.changed();
    return true;
  }

  // ---------- bank ----------

  borrow(amount) {
    if (!LOANS.amounts.includes(amount) || this.s.loan + amount > LOANS.max || !this.isOpen) return false;
    this.s.loan += amount;
    this.s.cash = round2(this.s.cash + amount);
    this.log('ledger.loan', amount);
    this.changed();
    return true;
  }

  /** Pay back as much of `amount` as the loan and the cash allow. Returns what was paid. */
  repay(amount) {
    const n = round2(Math.min(Number(amount) || 0, this.s.loan, this.s.cash));
    if (n <= 0) return 0;
    this.s.loan = round2(this.s.loan - n);
    this.s.cash = round2(this.s.cash - n);
    this.log('ledger.repay', -n);
    this.changed();
    return n;
  }

  // ---------- goals ----------

  goalProgress(goal) {
    const s = this.s;
    switch (goal.kind) {
      case 'sales': return s.totals.sales;
      case 'reputation': return Math.floor(s.reputation);
      case 'orders': return s.totals.ordersDone;
      case 'staff': return s.employees.length;
      case 'caught': return s.totals.caught;
      case 'land': return this.plotsBought();
      case 'weekProfit': return Math.max(0, ...s.reports.map((r) => r.profit));
      default: return 0;
    }
  }

  checkGoals() {
    for (const g of GOALS) {
      if (this.s.goalsDone.includes(g.id) || this.goalProgress(g) < g.target) continue;
      this.s.goalsDone.push(g.id);
      this.s.cash = round2(this.s.cash + g.reward);
      this.log('ledger.goal', g.reward, { goal: g.id });
      this.notify('toast.goal', { goal: g.id, reward: g.reward });
      this.dirty = true;
    }
  }

  hasGuard() {
    return this.s.employees.some((e) => e.role === 'guard');
  }

  /** Chance that a new customer is a shoplifter. */
  theftChance() {
    return THEFT.base + THEFT.perPlot * this.plotsBought();
  }

  /** Is there a cashier at the main register? */
  hasCashier() {
    return !!this.cashierAt('main');
  }

  /** Is someone waiting at the front of the queue to be helped? */
  /** The first customer waiting at a register without a cashier (the player serves them). */
  waitingCustomer() {
    return this.rt.queue.find((c) => c.state === 'queue' && c.arrived && this.queueIndex(c) === 0 && !this.cashierAt(c.reg)
      && !this.register(c.reg)?.self) ?? null;
  }

  customerWaiting() {
    return !!this.waitingCustomer();
  }

  /** Is a customer waiting at register `regId` with nobody to serve them? */
  waitingAt(regId) {
    const c = this.waitingCustomer();
    return !!c && (c.reg ?? 'main') === (regId ?? 'main');
  }

  // ---------- cheats: items ----------

  /** Everything that can be in the stockroom: numbered, with its key, kind and how many you have. */
  itemList() {
    const inv = this.s.inventory;
    return [
      ...BEAR_KEYS.map((k) => ({ key: k, kind: BEAR_COLORS[k].kind === 'rabbit' ? 'rabbit' : 'bear', have: inv.bears[k] ?? 0 })),
      ...FURNITURE_KEYS.map((k) => ({ key: k, kind: 'furniture', have: inv.furniture[k] ?? 0 })),
    ].map((it, i) => ({ id: i + 1, ...it }));
  }

  /** Cheat: put `n` of item `id` (its number or key from itemList) in the stockroom. */
  addItem(id, n = 1) {
    const it = this.itemList().find((x) => x.id === Number(id) || x.key === id);
    const k = Math.floor(Number(n));
    if (!it || !Number.isFinite(k) || k < 1 || k > 100000) return null;
    const inv = it.kind === 'furniture' ? this.s.inventory.furniture : this.s.inventory.bears;
    inv[it.key] = (inv[it.key] ?? 0) + k;
    this.changed();
    return { ...it, have: inv[it.key] };
  }

  // ---------- self-scan checks ----------

  /** The nearest guard who is not checking already walks to the self-scan checkout. */
  callGuardToCheck(c, reg) {
    let best = null;
    for (const st of this.rt.staff) {
      if (st.role !== 'guard' || st.check) continue;
      const d = Math.hypot(st.x - c.x, st.z - c.z);
      if (!best || d < best.d) best = { st, d };
    }
    if (!best) {
      c.waitingPlayer = true; // no guard free: the player has to come and look
      return;
    }
    c.waitingPlayer = false;
    const st = best.st;
    st.check = c.id;
    st.timer = 0;
    const tx = reg.front.x;
    const tz = reg.front.z;
    const path = this.findPath(st, (x, z) => Math.abs(x - tx) + Math.abs(z - tz) === 1 && !(x === reg.x && z === reg.z));
    st.path = (path ?? []).slice(1).map(center);
  }

  /** A guard at a self-scan checkout: walk over, look for a moment, back to patrolling. */
  updateCheck(st, dt) {
    const c = this.rt.customers.find((x) => x.id === st.check && x.state === 'check');
    if (!c) {
      st.check = null;
      return;
    }
    if (st.path.length) {
      this.move(st, dt * this.speedOf(st));
      return;
    }
    st.heading = Math.atan2(c.x - st.x, c.z - st.z);
    st.timer += dt * this.speedOf(st);
    if (st.timer >= SELF_CHECK.checkMinutes) this.passCheck(c);
  }

  /** The purchase is fine: the customer scans and pays. */
  passCheck(c) {
    this.releaseChecker(c);
    c.state = 'pay';
    c.timer = SELF_CHECK.scanMinutes;
    c.waitingPlayer = false;
  }

  releaseChecker(c) {
    for (const st of this.rt.staff) if (st.check === c.id) st.check = null;
  }

  /** A customer at self-scan checkout `regId` waiting for the player to check them, if any. */
  checkWaitingAt(regId) {
    return this.rt.customers.find((c) => c.state === 'check' && c.checkFor === regId && c.waitingPlayer) ?? null;
  }

  /** The player checks the purchase at a self-scan checkout. */
  playerCheck(regId) {
    const c = this.checkWaitingAt(regId);
    if (!c) return false;
    this.passCheck(c);
    return true;
  }

  /** The player serves the customer waiting at register `regId` (any register when not given). */
  serveCustomer(regId = null) {
    const c = regId === null
      ? this.waitingCustomer()
      : this.rt.queue.find((q) => q.state === 'queue' && q.arrived && this.queueIndex(q) === 0
        && (q.reg ?? 'main') === regId && !this.cashierAt(regId)) ?? null;
    if (!c) return false;
    c.state = 'pay';
    c.timer = 0.5;
    return true;
  }

  // ---------- simulation ----------

  /** Advance the game by `realSeconds` of wall clock time. */
  tick(realSeconds) {
    if (this.paused || !this.isOpen) return;
    const dt = Math.min(realSeconds, 0.25) * GAME_MINUTES_PER_SECOND;
    const before = this.arrivedPackages().length;
    this.s.minute += dt;

    this.spawnCustomers(dt);
    for (const c of [...this.rt.customers]) this.updateCustomer(c, dt);
    this.updateStaff(dt);
    this.updateRivals(dt);
    this.updateTraffic(dt);

    if (this.arrivedPackages().length > before) this.notify('toast.delivered');
    if (this.s.minute >= DAY_END) this.endDay();

    this.emitTimer += realSeconds;
    if (this.emitTimer > 0.12) {
      this.emitTimer = 0;
      if (this.isOpen) this.checkGoals();
      this.emit();
    }
  }

  /**
   * Runs the game forward by `minutes` of clock time, as if that much time had passed: customers
   * shop, staff work, deliveries arrive. The night (20:00 to 08:00) is skipped as always: a day that
   * ends on the way starts the next morning, and the end-of-day report is kept only when the time
   * runs out during the night. Returns where the clock ends up and `left`, the minutes not used
   * (the rest of a night that had not passed yet), or null when nothing can run.
   */
  advanceTime(minutes) {
    minutes = Number(minutes);
    if (!Number.isFinite(minutes) || minutes <= 0 || this.s.gameOver) return null;
    minutes = Math.min(minutes, ADVANCE_MAX);
    const paused = this.paused;
    this.paused = false;
    const night = 24 * 60 - (DAY_END - DAY_START);
    let left = minutes;
    while (left > 1e-9 && !this.s.gameOver) {
      if (this.s.summary) {
        // closed for the night: the next morning comes once the night has passed
        if (left < night) break;
        left -= night;
        this.startNextDay();
        continue;
      }
      const step = Math.max(0.001, Math.min(0.5, left, DAY_END - this.s.minute)); // never stuck at closing time
      this.tick(step / GAME_MINUTES_PER_SECOND);
      left -= step;
    }
    this.paused = paused;
    this.dirty = true;
    this.emit();
    return { day: this.s.day, minute: Math.floor(this.s.minute), closed: !!this.s.summary, left: Math.max(0, left) };
  }

  spawnCustomers(dt) {
    if (this.s.minute >= LAST_ENTRY) return;
    const hour = Math.floor(this.s.minute / 60) - 8;
    const curve = HOUR_CURVE[clamp(hour, 0, HOUR_CURVE.length - 1)];
    const shown = this.bearsOnDisplay();
    const display = shown === 0 ? 0.25 : Math.min(1.3, 0.5 + shown / 30);
    const repMul = 0.5 + this.s.reputation / 100;
    const size = 1 + 0.027 * this.plotsBought();
    const event = DAILY_EVENTS[this.s.event?.key]?.customers ?? 1;
    const perHour = PEAK_CUSTOMERS_PER_HOUR * curve * display * repMul * size * (1 + this.appeal())
      * event * (1 + this.marketingBoost()) * (1 - this.litterPenalty());
    const parking = 1 + PARKING.boost * this.s.parking;
    // some come by car (they get out once it is parked); the rest walk up the street
    if (this.random() < (perHour * parking / 60) * dt && !this.tryCarArrival()) this.spawnCustomer();
  }

  /** A colour weighted by demand (and today's trend). `allowAny`: sometimes any Wolly will do (null). */
  pickWantedColor(allowAny = true) {
    if (allowAny && this.random() < 0.15) return null; // happy with any Wolly
    const e = this.s.event;
    const weight = (k) => BEAR_COLORS[k].demand * (e?.key === 'trend' && e.color === k ? DAILY_EVENTS.trend.demandMul : 1);
    const total = BEAR_KEYS.reduce((sum, k) => sum + weight(k), 0);
    let r = this.random() * total;
    for (const k of BEAR_KEYS) {
      r -= weight(k);
      if (r <= 0) return k;
    }
    return 'white';
  }

  /** A customer walks up the street, or gets out of `car` (parked in a bay). */
  spawnCustomer({ car = null } = {}) {
    const L = this.layout;
    const fromLeft = this.random() < 0.5;
    const shirts = ['#e07a5f', '#3d405b', '#81b29a', '#f2cc8f', '#6d597a', '#457b9d', '#e63946', '#2a9d8f'];
    const c = {
      id: this.rt.nextCid++,
      x: car ? car.x : fromLeft ? -4 : this.s.width + 4,
      z: car ? BAY_Z - 0.9 : this.s.depth + 1.8,
      carId: car?.id ?? null,
      heading: 0,
      path: [],
      state: 'enter',
      want: this.pickWantedColor(),
      budget: (0.85 + this.random() * 0.6) * (this.s.event?.key === 'payday' ? DAILY_EVENTS.payday.budget : 1),
      thief: this.random() < this.theftChance(),
      stolen: [],
      flexible: this.random() < 0.5,
      target: null,
      carrying: null, // the colour shown in their hands (the first bear picked)
      items: [], // bears picked: {color, price}
      basket: false, // true once they took a basket from the stand
      wantCount: 1,
      price: 0, // total to pay
      timer: 0,
      patience: QUEUE_PATIENCE,
      arrived: false,
      shirt: shirts[Math.floor(this.random() * shirts.length)],
      skin: ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'][Math.floor(this.random() * 5)],
    };
    // some walk past to a rival store instead
    if (!c.thief && this.random() < this.rivalShare() && this.spawnRivalShopper(c)) return;
    this.s.dayStats.customers++;
    this.s.weekStats.customers++;
    const shelf = this.chooseShelf(c);
    c.target = shelf?.id ?? null;
    // a basket stand by the door: most customers walk past it and take a basket
    const stand = c.thief ? null : this.s.furniture.find((f) => f.type === 'baskets');
    let via = [];
    let from = L.door;
    if (stand && this.random() < BASKETS.take) {
      const toStand = this.pathToFurniture(L.door, stand);
      if (toStand) {
        via = toStand.map(center);
        via[via.length - 1] = { ...via[via.length - 1], grab: true };
        from = toStand[toStand.length - 1];
        c.wantCount = 1 + pickIndex(BASKETS.counts, this.random());
      }
    }
    const inside = shelf ? this.pathToFurniture(from, shelf) : this.pathToRandomSpot(from);
    if (!inside) return;
    c.path = [
      ...(car ? [{ x: car.x, z: this.s.depth + 1.8 }] : []),
      { x: L.outsideDoor.x, z: this.s.depth + 1.8 }, L.outsideDoor, ...via, ...inside.map(center),
    ];
    this.rt.customers.push(c);
  }

  /** The shelf a customer heads to: one with their color, or (if flexible) any with bears. */
  chooseShelf(c, skipId = null) {
    const stocked = this.s.furniture.filter((f) => f.id !== skipId && !FURNITURE[f.type].displayOnly
      && f.slots.some(Boolean));
    let options = c.want ? stocked.filter((f) => f.slots.includes(c.want)) : stocked;
    if (!options.length && c.flexible) options = stocked;
    if (!options.length) return null;
    return options[Math.floor(this.random() * options.length)];
  }

  pathToFurniture(from, f) {
    return this.findPath(from, (x, z) => this.isAdjacentTo(f, x, z));
  }

  pathToRandomSpot(from) {
    const cells = this.ownedCells();
    const { x: tx, z: tz } = cells[Math.floor(this.random() * cells.length)];
    return this.findPath(from, (x, z) => Math.abs(x - tx) + Math.abs(z - tz) <= 1) ?? [from];
  }

  move(c, dt) {
    let step = WALK_SPEED * dt;
    if (this.naturalWalk) this.cutCorners(c);
    while (step > 0 && c.path.length) {
      const t = c.path[0];
      const dx = t.x - c.x;
      const dz = t.z - c.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-4) c.heading = Math.atan2(dx, dz);
      if (dist <= step) {
        c.x = t.x;
        c.z = t.z;
        if (t.grab) c.basket = true; // passing the basket stand
        c.path.shift();
        step -= dist;
      } else {
        c.x += (dx / dist) * step;
        c.z += (dz / dist) * step;
        step = 0;
      }
    }
    return c.path.length === 0;
  }

  // ---------- natural walking (a player setting) ----------

  /**
   * With natural walking on, people head straight for a later point of their route whenever the way
   * there is clear, instead of from cell centre to cell centre. They never skip a stop (the basket
   * stand), and never cut through a wall, a door or furniture (see clearWalk).
   */
  cutCorners(c) {
    for (let n = 0; n < 8 && c.path.length >= 2; n++) {
      const next = c.path[0];
      if (next.grab || !this.clearWalk(c, c.path[1])) return;
      c.path.shift();
    }
  }

  /**
   * Which room a cell is in: your store, your home, a rival store or outside. Walls stand between
   * rooms, so a straight line may not go from one into another.
   */
  roomOf(x, z) {
    if (this.ownsCell(x, z)) return 'store';
    if (x >= 0 && x < HOME_W && z >= STORE_Z0 - HOME_D && z < STORE_Z0) return 'home';
    if (x >= 0 && z >= 0 && x < LOT_W && z < LOT_D) {
      const plot = Math.floor(z / PLOT) * (LOT_W / PLOT) + Math.floor(x / PLOT);
      const r = this.s.rivals.find((o) => o.plots.includes(plot));
      if (r) return `r${r.id}`;
    }
    return 'out';
  }

  /** Whether someone at `from` can walk straight to `to`: one room, no furniture, a little room to spare. */
  clearWalk(from, to) {
    const room = this.roomOf(Math.floor(from.x), Math.floor(from.z));
    if (this.roomOf(Math.floor(to.x), Math.floor(to.z)) !== room) return false;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return true;
    const grid = room === 'store' ? this.blockedGrid() : null;
    const width = this.s.width;
    const px = (-dz / len) * 0.25; // half a body to either side
    const pz = (dx / len) * 0.25;
    const steps = Math.ceil(len / 0.2);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      for (const k of [-1, 0, 1]) {
        const x = Math.floor(from.x + dx * t + px * k);
        const z = Math.floor(from.z + dz * t + pz * k);
        if (this.roomOf(x, z) !== room) return false;
        if (grid && grid[z * width + x]) return false;
      }
    }
    return true;
  }

  faceFurniture(c, f) {
    const { w, d } = footprint(f.type, f.rot);
    c.heading = Math.atan2(f.x + w / 2 - c.x, f.z + d / 2 - c.z);
  }

  /**
   * On the way out everybody stops in a security gate for a moment to be scanned (the gate lights
   * up). Returns true while standing in it.
   */
  scanning(c, dt) {
    if (c.scanT > 0) {
      c.scanT -= dt;
      return true;
    }
    for (const f of this.s.furniture) {
      if (f.type !== 'checkpoint' || (c.scanned ?? []).includes(f.id)) continue;
      if (Math.hypot(f.x + 0.5 - c.x, f.z + 0.5 - c.z) > 0.3) continue;
      c.scanned = [...(c.scanned ?? []), f.id];
      c.scanT = SCAN_MINUTES;
      if (!c.stolen?.length) this.rt.scans[f.id] = this.absMinute + SCAN_MINUTES; // green: all fine
      return true;
    }
    return false;
  }

  updateCustomer(c, dt) {
    if ((c.state === 'leave' || c.state === 'steal') && this.scanning(c, dt)) return;
    switch (c.state) {
      case 'enter':
        if (this.move(c, dt)) {
          const f = this.findFurniture(c.target);
          if (!f) {
            this.lose(c, 'noStock');
            return;
          }
          this.faceFurniture(c, f);
          c.state = 'browse';
          c.timer = 2 + this.random() * 5;
        }
        break;
      case 'browse':
        c.timer -= dt;
        if (c.timer <= 0) this.decide(c);
        break;
      case 'queue': {
        const reg = this.register(c.reg) ?? this.register('main');
        c.reg = reg.id;
        const idx = this.queueIndex(c);
        if (!c.path.length) {
          const spot = this.queueSpot(idx, reg);
          if (Math.hypot(spot.x - c.x, spot.z - c.z) > 0.05) this.routeToQueue(c);
        }
        c.arrived = this.move(c, dt) && idx === 0;
        if (c.arrived) c.heading = reg.face; // face the register
        c.patience -= dt;
        if (c.patience <= 0) {
          for (const it of c.items) this.s.inventory.bears[it.color]++;
          c.items = [];
          c.carrying = null;
          this.s.reputation = clamp(this.s.reputation - 1, 0, 100);
          this.notify('toast.walkedOut', {}, 'bad');
          this.lose(c, 'walkedOut');
        } else if (c.arrived && reg.self) {
          // scan it yourself; now and then security has to take a look first
          const n = c.items.length;
          if (this.random() < SELF_CHECK.base + SELF_CHECK.perBear * n) {
            c.state = 'check';
            c.checkFor = reg.id;
            this.callGuardToCheck(c, reg);
          } else {
            c.state = 'pay';
            c.timer = SELF_CHECK.scanMinutes;
          }
        } else if (c.arrived && this.cashierAt(reg.id)) {
          c.state = 'pay';
          c.timer = 1.5 / this.speedOf(this.cashierAt(reg.id)); // experienced cashiers are quicker
        }
        break;
      }
      case 'steal':
        if (this.watchThief(c)) break;
        if (this.move(c, dt)) this.resolveTheft(c);
        break;
      case 'check':
        // waiting for a guard (or the player) to check the purchase
        c.patience -= dt;
        if (c.patience <= -QUEUE_PATIENCE) {
          for (const it of c.items) this.s.inventory.bears[it.color]++;
          c.items = [];
          c.carrying = null;
          this.s.reputation = clamp(this.s.reputation - 1, 0, 100);
          this.notify('toast.walkedOut', {}, 'bad');
          this.releaseChecker(c);
          this.lose(c, 'walkedOut');
        } else if (!this.rt.staff.some((st) => st.check === c.id) && !c.waitingPlayer) {
          this.callGuardToCheck(c, this.register(c.checkFor) ?? this.register('main'));
        }
        break;
      case 'pay':
        c.timer -= dt;
        if (c.timer <= 0) this.completeSale(c);
        break;
      case 'leave':
        if (this.move(c, dt)) this.removeCustomer(c);
        break;
      case 'rival':
      case 'rivalLeave':
        this.updateRivalShopper(c, dt);
        break;
      default:
        break;
    }
  }

  decide(c) {
    const f = this.findFurniture(c.target);
    const present = f ? f.slots.filter(Boolean) : [];
    if (c.thief && present.length) {
      this.steal(c, f);
      return;
    }
    let color = null;
    if (c.want && present.includes(c.want)) color = c.want;
    else if ((!c.want || c.flexible) && present.length) {
      // pick the best deal on this shelf
      color = [...new Set(present)].sort((a, b) =>
        this.priceOf(f, a) / BEAR_COLORS[a].suggested - this.priceOf(f, b) / BEAR_COLORS[b].suggested)[0];
    }
    const hasSome = c.items.length > 0;
    if (!color) {
      if (hasSome) {
        this.toQueue(c); // pay for what is in the basket
        return;
      }
      this.s.reputation = clamp(this.s.reputation - 0.15, 0, 100);
      this.lose(c, 'noStock');
      return;
    }
    const price = this.priceOf(f, color);
    const repMul = 0.9 + this.s.reputation / 500;
    const loves = color === c.want ? 1.08 : 1;
    const maxPay = BEAR_COLORS[color].suggested * c.budget * repMul * loves * (1 + this.appeal());
    if (price > maxPay) {
      if (hasSome) {
        this.toQueue(c);
        return;
      }
      this.s.reputation = clamp(this.s.reputation - 0.15, 0, 100);
      this.lose(c, 'tooExpensive');
      return;
    }
    f.slots[f.slots.indexOf(color)] = null;
    f.rev++;
    c.items.push({ color, price });
    c.carrying = c.items[0].color;
    c.price = round2(c.price + price);
    this.dirty = true;
    // with a basket: look for more, on this shelf or the next one
    if (c.basket && c.items.length < Math.min(c.wantCount, BASKETS.max)) {
      if (f.slots.some(Boolean)) {
        c.timer = 1 + this.random() * 2;
        return; // keep browsing here
      }
      const next = this.chooseShelf(c, f.id);
      const path = next && this.pathToFurniture({ x: Math.floor(c.x), z: Math.floor(c.z) }, next);
      if (path) {
        c.target = next.id;
        c.path = path.map(center);
        c.state = 'enter';
        return;
      }
    }
    this.toQueue(c);
  }

  toQueue(c) {
    c.state = 'queue';
    c.patience = QUEUE_PATIENCE;
    // the shortest queue at an open register (the main one is always open: you can serve there)
    const open = this.registers().filter((r) => r.id === 'main' || r.self || this.cashierAt(r.id));
    const len = (r) => this.rt.queue.filter((q) => (q.reg ?? 'main') === r.id).length + (this.cashierAt(r.id) ? 0 : 0.5);
    c.reg = open.sort((a, b) => len(a) - len(b))[0].id;
    this.rt.queue.push(c);
    this.routeToQueue(c);
  }

  /** A shoplifter grabs one or more bears (their favourite first) and makes for the door. */
  steal(c, f) {
    const n = 1 + Math.floor(this.random() * THEFT.maxBears);
    for (let i = 0; i < n; i++) {
      const present = f.slots.filter(Boolean);
      if (!present.length) break;
      const color = c.want && present.includes(c.want) ? c.want : present[Math.floor(this.random() * present.length)];
      f.slots[f.slots.indexOf(color)] = null;
      c.stolen.push(color);
    }
    f.rev++;
    c.carrying = c.stolen[0];
    c.state = 'steal';
    this.routeToDoor(c);
    this.dirty = true;
  }

  routeToDoor(c) {
    const L = this.layout;
    const inside = this.findPath({ x: c.x, z: c.z }, (x, z) => x === L.door.x && z === L.door.z) ?? [L.door];
    c.path = [...inside.map(center), L.outsideDoor];
  }

  /**
   * Checked every moment a shoplifter walks out. A checkpoint they pass sets off the alarm, and the
   * guard on duty catches them; a patrolling guard who comes close may catch them too.
   * Returns true when the thief was stopped.
   */
  watchThief(c) {
    const s = this.s;
    // the nearest guard
    let guard = null;
    for (const st of this.rt.staff) {
      if (st.role !== 'guard' || st.check) continue; // busy at a self-scan checkout
      if (!guard || Math.hypot(st.x - c.x, st.z - c.z) < Math.hypot(guard.x - c.x, guard.z - c.z)) guard = st;
    }
    const lv = guard ? this.level(this.employee(guard.id)) - 1 : 0;
    if (!c.alarmed) {
      const gate = s.furniture.find((f) => f.type === 'checkpoint'
        && Math.hypot(f.x + 0.5 - c.x, f.z + 0.5 - c.z) <= THEFT.checkpointRange);
      if (gate) {
        c.alarmed = true;
        this.rt.alarms[gate.id] = this.absMinute + 6; // the game clock, not the time of day: a new day must not light it again
        if (guard) return this.catchThief(c, guard);
        if (this.random() < THEFT.alarmDrop) {
          for (const color of c.stolen) s.inventory.bears[color]++;
          this.notify('toast.alarmDrop', { n: c.stolen.length });
          c.stolen = [];
          c.carrying = null;
          this.leave(c);
          return true;
        }
      }
    }
    if (guard && !c.spotted && Math.hypot(guard.x - c.x, guard.z - c.z) <= THEFT.guardSight + SKILL.sight * lv) {
      c.spotted = true; // one chance per thief
      if (this.random() < THEFT.guardCatch + SKILL.catch * lv) return this.catchThief(c, guard);
    }
    return false;
  }

  catchThief(c, guard) {
    const s = this.s;
    for (const color of c.stolen) s.inventory.bears[color]++;
    for (const st of [s.dayStats, s.weekStats]) st.caught++;
    s.totals.caught++;
    this.notify('toast.caught', { name: guard.name, n: c.stolen.length });
    c.stolen = [];
    c.carrying = null;
    this.leave(c);
    this.dirty = true;
    return true;
  }

  /** The shoplifter got out of the door with the bears. */
  resolveTheft(c) {
    const s = this.s;
    const n = c.stolen.length;
    const value = c.stolen.reduce((sum, color) => sum + BEAR_COLORS[color].cost, 0);
    for (const st of [s.dayStats, s.weekStats]) {
      st.stolen += n;
      st.stolenValue = round2(st.stolenValue + value);
    }
    this.notify('toast.stolen', { n }, 'bad');
    c.stolen = [];
    this.leave(c);
    this.dirty = true;
  }

  /** Walk over the grid to the queue lane, then to this customer's place in the queue. */
  routeToQueue(c) {
    const reg = this.register(c.reg) ?? this.register('main');
    c.reg = reg.id;
    const idx = this.queueIndex(c);
    const cells = this.queueCells(reg);
    const cell = cells[Math.min(idx, cells.length - 1)];
    // walk there around shelves; the queue cells may be in a shelf-free corridor only reachable that way
    const grid = this.blockedGrid();
    const path = this.findPath({ x: c.x, z: c.z }, (x, z) => x === cell.x && z === cell.z, grid) ?? [];
    c.path = [...path.map(center), center(cell)];
  }

  completeSale(c) {
    const s = this.s;
    s.cash = round2(s.cash + c.price);
    const n = c.items.length;
    const cost = c.items.reduce((sum, it) => sum + BEAR_COLORS[it.color].cost, 0);
    for (const st of [s.dayStats, s.weekStats]) {
      st.revenue = round2(st.revenue + c.price);
      st.cogs = round2(st.cogs + cost);
      st.sales += n;
    }
    s.totals.sales += n;
    s.totals.revenue = round2(s.totals.revenue + c.price);
    const fair = c.items.every((it) => it.price <= BEAR_COLORS[it.color].suggested);
    c.items = [];
    c.carrying = null;
    const dirt = LITTER.repPerPiece * Math.min(s.litter.length, LITTER.repMaxPieces);
    s.reputation = clamp(s.reputation + (fair ? 0.2 : 0.05) - dirt, 0, 100);
    this.rt.queue = this.rt.queue.filter((x) => x !== c);
    this.leave(c);
    this.dirty = true;
  }

  lose(c, reason) {
    this.s.dayStats[reason]++;
    this.s.weekStats[reason]++;
    this.leave(c);
  }

  leave(c) {
    const L = this.layout;
    this.rt.queue = this.rt.queue.filter((x) => x !== c);
    this.dropLitter(c);
    c.state = 'leave';
    c.basket = false; // the basket stays in the store
    const inside = c.z < this.s.depth
      ? this.findPath({ x: c.x, z: c.z }, (x, z) => x === L.door.x && z === L.door.z) ?? [L.door]
      : [];
    c.path = [...inside.map(center), L.outsideDoor, { x: L.outsideDoor.x, z: this.s.depth + 1.8 }, ...this.wayHome(c)];
  }

  /** From the sidewalk: back to their car, or off along the street. */
  wayHome(c) {
    const car = this.carOf(c);
    if (car) return [{ x: car.x, z: this.s.depth + 1.8 }, { x: car.x, z: BAY_Z - 0.9 }];
    const exitX = this.random() < 0.5 ? -4 : this.s.width + 4;
    return [{ x: exitX, z: this.s.depth + 1.8 }];
  }

  /** A customer is gone: off the street, or into their car, which drives away. */
  removeCustomer(c) {
    this.rt.customers = this.rt.customers.filter((x) => x !== c);
    this.driveOff(this.carOf(c));
  }

  /** After furniture changes, customers walking somewhere inside get a fresh route. */
  rerouteAll() {
    for (const c of [...this.rt.customers]) {
      if (c.z >= this.s.depth || !c.path.length) continue; // outside, or standing still
      if (c.state === 'enter') {
        const f = this.findFurniture(c.target);
        const p = f && this.pathToFurniture({ x: c.x, z: c.z }, f);
        if (p) c.path = p.map(center);
        else this.leave(c);
      } else if (c.state === 'queue') {
        this.routeToQueue(c);
      } else if (c.state === 'steal') {
        this.routeToDoor(c);
      } else if (c.state === 'leave') {
        this.leave(c);
      }
    }
    for (const st of this.rt.staff) {
      st.path = [];
      st.task = null;
    }
  }

  // ---------- staff ----------

  syncStaff() {
    const L = this.layout;
    const old = new Map(this.rt.staff.map((x) => [x.id, x]));
    this.rt.staff = this.s.employees.map((e) => {
      if (old.has(e.id)) return old.get(e.id);
      if (e.role === 'cashier') {
        const at = (this.register(e.register) ?? this.register('main')).staffAt;
        return { id: e.id, role: e.role, name: e.name, ...at, path: [] };
      }
      if (e.role === 'guard') {
        return { id: e.id, role: e.role, name: e.name, x: L.door.x + 0.5, z: L.door.z - 0.5, heading: Math.PI, path: [], timer: 0 };
      }
      return { id: e.id, role: e.role, name: e.name, x: L.homeSpot.x, z: L.homeSpot.z, heading: 0, path: [], task: null, timer: 0 };
    });
  }

  updateStaff(dt) {
    const L = this.layout;
    for (const st of this.rt.staff) {
      const e = this.employee(st.id);
      if (e) e.xp = (e.xp ?? 0) + dt; // experience: game minutes on the job
      const sdt = dt * this.speedOf(st); // experienced staff walk and work faster
      if (st.role === 'cashier') {
        const reg = this.register(e?.register) ?? this.register('main');
        Object.assign(st, reg.staffAt);
        continue;
      }
      if (st.role === 'guard') {
        if (st.check) this.updateCheck(st, sdt);
        else this.patrol(st, sdt);
        continue;
      }
      if (st.task && !this.staffTaskValid(st.task)) {
        // someone else did it (you unpacked the package, the shelf was filled or moved): find a new job
        st.task = null;
        st.path = [];
        this.assignStaffTask(st);
      }
      if (st.task?.phase === 'work') {
        st.timer -= sdt;
        if (st.timer <= 0) this.finishStaffTask(st);
        continue;
      }
      if (st.path.length) {
        if (this.move(st, sdt) && st.task) {
          st.task.phase = 'work';
          st.timer = { unpack: 3, clean: 1.5 }[st.task.kind] ?? 2;
        }
        continue;
      }
      if (st.task?.kind === 'home') {
        st.task = null;
        continue;
      }
      if (!st.task) this.assignStaffTask(st);
    }
  }

  /** The guard walks around the store: to a random spot (often near the door), looks around, moves on. */
  patrol(st, dt) {
    if (st.path.length) {
      this.move(st, dt);
      return;
    }
    st.timer -= dt;
    if (st.timer > 0) return;
    const L = this.layout;
    const cells = this.ownedCells();
    const target = this.random() < 0.35 ? L.door : cells[Math.floor(this.random() * cells.length)];
    const path = this.findPath({ x: st.x, z: st.z },
      (x, z) => Math.abs(x - target.x) + Math.abs(z - target.z) <= 1 && !(x === L.door.x && z === L.door.z));
    st.path = path ? path.slice(1).map(center) : [];
    st.timer = 3 + this.random() * 5;
  }

  /** Where a stocker's grid route starts, plus the steps to get onto the shop floor first. */
  staffEntry(st) {
    const L = this.layout;
    if (this.atHome(st)) return { start: L.staffDoor, prefix: [{ x: L.staffDoor.x + 0.5, z: STORE_Z0 + 0.2 }] };
    if (st.z >= this.s.depth) return { start: L.door, prefix: [L.outsideDoor] };
    return { start: { x: st.x, z: st.z }, prefix: [] };
  }

  /** Stockers carry arrived packages inside and refill shelves with their restock color. */
  assignStaffTask(st) {
    const L = this.layout;
    const busy = new Set(this.rt.staff.filter((o) => o !== st && o.task).map((o) => o.task.target));
    const { start, prefix } = this.staffEntry(st);
    if (st.role === 'cleaner') {
      // the cleaner picks up the litter nearest to them
      const near = (l) => Math.hypot(l.x - st.x, l.z - st.z);
      const piece = [...this.s.litter].filter((l) => !busy.has(`l${l.id}`)).sort((a, b) => near(a) - near(b))[0];
      if (piece) {
        const cx = Math.floor(piece.x);
        const cz = Math.floor(piece.z);
        const path = this.findPath(start, (x, z) => x === cx && z === cz);
        if (path) {
          st.task = { kind: 'clean', target: `l${piece.id}`, id: piece.id };
          st.path = [...prefix, ...path.map(center), { x: piece.x, z: piece.z }];
          return;
        }
      }
      this.sendHome(st, start, prefix);
      return;
    }
    const pkg = this.arrivedPackages().find((p) => !busy.has(`p${p.id}`));
    if (pkg) {
      if (st.z >= this.s.depth) {
        st.task = { kind: 'unpack', target: `p${pkg.id}`, id: pkg.id };
        st.path = [L.deliverySpot];
        return;
      }
      const toDoor = this.findPath(start, (x, z) => x === L.door.x && z === L.door.z) ?? [];
      st.task = { kind: 'unpack', target: `p${pkg.id}`, id: pkg.id };
      st.path = [...prefix, ...toDoor.map(center), L.outsideDoor, L.deliverySpot];
      return;
    }
    const inv = this.s.inventory.bears;
    const f = this.s.furniture.find((x) => {
      const color = x.restock ?? x.lastColor;
      return color && inv[color] > 0 && x.slots.includes(null) && !busy.has(`f${x.id}`);
    });
    if (f) {
      const path = this.pathToFurniture(start, f);
      if (path) {
        st.task = { kind: 'restock', target: `f${f.id}`, id: f.id };
        st.path = [...prefix, ...path.map(center)];
        return;
      }
    }
    this.sendHome(st, start, prefix);
  }

  /** Whether a stocker's or cleaner's job still needs doing. */
  staffTaskValid(task) {
    if (task.kind === 'unpack') return this.s.packages.some((p) => p.id === task.id);
    if (task.kind === 'clean') return this.s.litter.some((l) => l.id === task.id);
    if (task.kind === 'restock') {
      const f = this.findFurniture(task.id);
      return !!f && f.slots.includes(null) && (this.s.inventory.bears[f.restock ?? f.lastColor] ?? 0) > 0;
    }
    return true;
  }

  /** Nothing to do: wait at home. */
  sendHome(st, start, prefix) {
    const L = this.layout;
    if (!this.atHome(st)) {
      const back = this.findPath(start, (x, z) => x === L.staffDoor.x && z === L.staffDoor.z) ?? [];
      st.task = { kind: 'home', target: 'home' };
      st.path = [...prefix, ...back.map(center), { x: L.staffDoor.x + 0.5, z: STORE_Z0 - 0.3 }, L.homeSpot];
    }
  }

  /** In the home behind the store (not on the shop floor and not outside). */
  atHome(st) {
    return st.z < STORE_Z0 && st.x < HOME_W && !this.ownsCell(Math.floor(st.x), Math.floor(st.z));
  }

  finishStaffTask(st) {
    const task = st.task;
    st.task = null;
    if (task.kind === 'unpack') {
      this.unpack(task.id);
    } else if (task.kind === 'restock') {
      const f = this.findFurniture(task.id);
      if (f) this.fillShelf(f.id, f.restock ?? f.lastColor);
    } else if (task.kind === 'clean') {
      this.cleanLitter(task.id);
    }
  }

  // ---------- day and week ----------

  endDay() {
    const s = this.s;
    s.minute = DAY_END;
    // shops close: whoever is still inside puts their bear back and goes home
    for (const c of this.rt.customers) {
      if (c.state === 'steal') for (const color of c.stolen) s.inventory.bears[color]++;
      else for (const it of c.items ?? []) s.inventory.bears[it.color]++;
    }
    this.rt.customers = [];
    this.rt.cars = []; // the street empties after closing
    this.rt.queue = [];
    this.syncStaff();
    for (const st of this.rt.staff) {
      if (st.role === 'stocker' || st.role === 'cleaner') {
        Object.assign(st, { x: this.layout.homeSpot.x, z: this.layout.homeSpot.z, path: [], task: null });
      }
    }

    const day = { ...s.dayStats };
    // stolen bears were paid for but never sold: they count as a loss
    const summary = { day: s.day, stats: day, profit: round2(day.revenue - day.cogs - day.stolenValue), week: null };
    if (s.day % DAYS_PER_WEEK === 0) {
      const costs = this.weeklyCosts();
      s.cash = round2(s.cash - costs.total);
      this.log('ledger.rent', -costs.rent);
      this.log('ledger.electricity', -costs.electricity);
      if (costs.wages) this.log('ledger.wages', -costs.wages);
      if (costs.interest) this.log('ledger.interest', -costs.interest);
      const w = s.weekStats;
      const week = {
        week: s.day / DAYS_PER_WEEK,
        stats: { ...w },
        costs,
        profit: round2(w.revenue - w.cogs - w.stolenValue - costs.total),
      };
      summary.week = week;
      s.reports.unshift(week);
      if (s.reports.length > 26) s.reports.length = 26;
      s.weekStats = emptyStats();
      if (s.cash < BANKRUPT_LIMIT) s.gameOver = true;
    }
    if (!s.gameOver) this.checkGoals();
    s.summary = summary;
    this.changed();
  }

  /** The night passes instantly; it is morning again. */
  startNextDay() {
    if (!this.s.summary || this.s.gameOver) return;
    this.s.summary = null;
    this.s.day++;
    this.s.minute = DAY_START;
    this.s.dayStats = emptyStats();
    this.s.campaigns = this.activeCampaigns();
    this.rollDailyEvent();
    this.updateSpecialOrders();
    this.rt.craters = [];
    this.rivalsMorning();
    this.changed();
  }

  /** At most one special event per day. */
  rollDailyEvent() {
    this.s.event = null;
    let r = this.random();
    for (const [key, def] of Object.entries(DAILY_EVENTS)) {
      r -= def.chance;
      if (r < 0) {
        const event = { key };
        if (key === 'trend') event.color = BEAR_KEYS.filter((k) => k !== 'white')[Math.floor(this.random() * (BEAR_KEYS.length - 1))];
        if (key === 'sale') event.color = BEAR_KEYS[Math.floor(this.random() * BEAR_KEYS.length)];
        this.s.event = event;
        this.notify(`event.${key}`, { color: event.color });
        return;
      }
    }
  }
}

function center(c) {
  return { x: c.x + 0.5, z: c.z + 0.5 };
}

Object.assign(Game.prototype, rivalMethods, trafficMethods);
