// Rival bear stores and the missile launcher.
//
// Rivals are computer players. From day RIVALS.firstDay a rival may turn up in the morning: their
// owner walks in from the street over free land to two plots nobody owns, builds a store there and
// opens it. Open rivals take a share of your customers (you see them walk over) and now and then buy
// another plot next to their store. Land a rival owns cannot be bought.
//
// The next rival is scheduled ahead of time (s.nextRival: day and minute), so the
// viewNextRivalStoreCreationTime() cheat can tell exactly when it comes.
//
// With a HIMARS (bought in the computer) a salvo of rockets can be fired at a rival store: the store
// is gone and its land is free again. It costs money and some reputation.
//
// These methods are mixed into Game (see the end of engine.js); `this` is the Game.

import { DAY_START, HOME_D, HOME_W, HIMARS, LAST_ENTRY, LOT_D, LOT_W, PLOT, RIVALS, STORE_Z0 } from './catalog.js';

/** How long a police raid lasts before the store is gone: one game day. */
const RAID_MINUTES = 24 * 60;

const PLOTS_W = LOT_W / PLOT;
const PLOTS_D = LOT_D / PLOT;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SIDEWALK_Z = LOT_D + 1.8; // where people walk along the street
const GRID_D = LOT_D + 1; // the lot plus one row of sidewalk in front of it

/** Where the launcher stands: on the grass left of the store, outside the lot. */
export const LAUNCHER_POS = { x: -3, z: LOT_D - 4 };

const isHome = (px, pz) => px * PLOT < HOME_W && pz * PLOT >= STORE_Z0 - HOME_D && pz * PLOT < STORE_Z0;
const plotOfCell = (x, z) => Math.floor(z / PLOT) * PLOTS_W + Math.floor(x / PLOT);
const cellsOfPlot = (id) => {
  const px = id % PLOTS_W;
  const pz = Math.floor(id / PLOTS_W);
  const out = [];
  for (let j = 0; j < PLOT; j++) for (let i = 0; i < PLOT; i++) out.push({ x: px * PLOT + i, z: pz * PLOT + j });
  return out;
};
const center = (c) => ({ x: c.x + 0.5, z: c.z + 0.5 });

/** Breadth-first search on a w × h grid (1 = blocked). Returns cells from start to the first goal. */
function bfs(grid, w, h, start, isGoal) {
  const s = start.z * w + start.x;
  if (grid[s]) return null;
  const prev = new Int32Array(w * h).fill(-2);
  prev[s] = -1;
  const q = [s];
  for (let i = 0; i < q.length; i++) {
    const cur = q[i];
    const x = cur % w;
    const z = (cur - x) / w;
    if (isGoal(x, z)) {
      const path = [];
      for (let c = cur; c !== -1; c = prev[c]) path.push({ x: c % w, z: Math.floor(c / w) });
      return path.reverse();
    }
    for (const [dx, dz] of DIRS) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
      const n = nz * w + nx;
      if (prev[n] !== -2 || grid[n]) continue;
      prev[n] = cur;
      q.push(n);
    }
  }
  return null;
}

export const rivalMethods = {
  /** The rival owning plot id, if any. */
  rivalOfPlot(id) {
    return this.s.rivals.find((r) => r.plots.includes(id)) ?? null;
  },

  rivalOfCell(x, z) {
    if (x < 0 || z < 0 || x >= LOT_W || z >= LOT_D) return null;
    return this.rivalOfPlot(plotOfCell(x, z));
  },

  /**
   * Walking outside your store: the lot plus the sidewalk row. Your land, the home and rival
   * stores are blocked, except the land of `ownId` (a rival walking onto their own land).
   */
  outdoorGrid(ownId = null) {
    const g = new Uint8Array(LOT_W * GRID_D);
    for (let z = 0; z < LOT_D; z++) {
      for (let x = 0; x < LOT_W; x++) {
        const px = Math.floor(x / PLOT);
        const pz = Math.floor(z / PLOT);
        const rival = this.rivalOfPlot(pz * PLOTS_W + px);
        if (this.ownsCell(x, z) || isHome(px, pz) || (rival && rival.id !== ownId)) g[z * LOT_W + x] = 1;
      }
    }
    return g;
  },

  /** A path from the street to a cell for which isGoal is true, as points to walk. */
  outdoorPath(fromX, isGoal, ownId = null) {
    const start = { x: Math.max(0, Math.min(LOT_W - 1, Math.floor(fromX))), z: LOT_D };
    const path = bfs(this.outdoorGrid(ownId), LOT_W, GRID_D, start, isGoal);
    if (!path) return null;
    return [{ x: start.x + 0.5, z: SIDEWALK_Z }, ...path.map((c) => (c.z === LOT_D ? { x: c.x + 0.5, z: LOT_D + 0.6 } : center(c)))];
  },

  /**
   * Free plots a rival could take: two side by side. Rivals like to open a little way from your
   * store (2 to 4 plots off, where you can see them), not right against it and not out of sight in a
   * far corner of the lot; the street side is the best spot.
   */
  rivalSites() {
    const free = (px, pz) => px >= 0 && pz >= 0 && px < PLOTS_W && pz < PLOTS_D
      && this.plotStatus(px, pz) === 'buyable';
    // distance in plots from your land (breadth-first over the whole lot)
    const dist = new Array(PLOTS_W * PLOTS_D).fill(Infinity);
    const q = [];
    for (const id of this.s.land) {
      dist[id] = 0;
      q.push(id);
    }
    for (let i = 0; i < q.length; i++) {
      const px = q[i] % PLOTS_W;
      const pz = Math.floor(q[i] / PLOTS_W);
      for (const [dx, dz] of DIRS) {
        const nx = px + dx;
        const nz = pz + dz;
        if (nx < 0 || nz < 0 || nx >= PLOTS_W || nz >= PLOTS_D) continue;
        const n = nz * PLOTS_W + nx;
        if (dist[n] !== Infinity) continue;
        dist[n] = dist[q[i]] + 1;
        q.push(n);
      }
    }
    const sites = [];
    for (let pz = 0; pz < PLOTS_D; pz++) {
      for (let px = 0; px < PLOTS_W; px++) {
        for (const [dx, dz] of [[1, 0], [0, 1]]) {
          if (!free(px, pz) || !free(px + dx, pz + dz)) continue;
          const plots = [pz * PLOTS_W + px, (pz + dz) * PLOTS_W + px + dx];
          const d = Math.min(dist[plots[0]], dist[plots[1]]);
          sites.push({ plots, d, front: pz + dz === PLOTS_D - 1 });
        }
      }
    }
    const pick = (list) => {
      const front = list.filter((x) => x.front);
      return front.length && this.random() < 0.6 ? front : list;
    };
    const close = sites.filter((x) => x.d >= 2 && x.d <= 4);
    if (close.length) return pick(close);
    const away = sites.filter((x) => x.d >= 2);
    if (away.length) return pick(away.sort((m, n) => m.d - n.d).slice(0, 12));
    return pick(sites);
  },

  /** The cell of a rival store that people walk in through, and the side it opens to. */
  rivalDoor(r) {
    const cells = r.plots.flatMap(cellsOfPlot).sort((a, b) => b.z - a.z || a.x - b.x);
    const grid = this.outdoorGrid(r.id);
    for (const c of cells) {
      if (c.z === LOT_D - 1) return { x: c.x, z: c.z, dx: 0, dz: 1 }; // onto the sidewalk
    }
    for (const c of cells) {
      for (const [dx, dz] of DIRS) {
        const nx = c.x + dx;
        const nz = c.z + dz;
        if (nx < 0 || nz < 0 || nx >= LOT_W || nz >= LOT_D) continue;
        if (!grid[nz * LOT_W + nx] && !r.plots.includes(plotOfCell(nx, nz))) return { x: c.x, z: c.z, dx, dz };
      }
    }
    return { x: cells[0].x, z: cells[0].z, dx: 0, dz: 1 };
  },

  /** Every morning: maybe a new rival, and open rivals may buy more land. */
  rivalsMorning() {
    const s = this.s;
    this.endRaids();
    for (const r of s.rivals) {
      if (r.status !== 'open' || this.random() >= RIVALS.growChance) continue;
      const options = [];
      for (const id of r.plots) {
        const px = id % PLOTS_W;
        const pz = Math.floor(id / PLOTS_W);
        for (const [dx, dz] of DIRS) {
          if (this.plotStatus(px + dx, pz + dz) !== 'buyable') continue;
          const touchesYou = DIRS.some(([ex, ez]) => this.plotStatus(px + dx + ex, pz + dz + ez) === 'owned');
          if (!touchesYou) options.push((pz + dz) * PLOTS_W + px + dx);
        }
      }
      if (!options.length) continue;
      r.plots = [...r.plots, options[Math.floor(this.random() * options.length)]];
      r.door = this.rivalDoor(r);
      this.notify('toast.rivalGrew', { name: r.name }, 'bad');
    }
  },

  /** Pick the day and minute the next rival turns up (null when there are already enough). */
  scheduleRival(fromDay) {
    const s = this.s;
    if (s.rivals.length >= RIVALS.max) {
      s.nextRival = null;
      return;
    }
    let day = Math.max(fromDay, RIVALS.firstDay);
    for (let i = 0; i < 60 && this.random() >= RIVALS.chancePerDay; i++) day++;
    const minute = DAY_START + Math.floor(this.random() * (LAST_ENTRY - DAY_START - 60));
    s.nextRival = { day, minute };
  },

  /** Cheat: when the next rival comes. */
  nextRivalTime() {
    const n = this.s.nextRival;
    if (!n) return null;
    const hh = String(Math.floor(n.minute / 60)).padStart(2, '0');
    const mm = String(n.minute % 60).padStart(2, '0');
    return { day: n.day, minute: n.minute, time: `${hh}:${mm}` };
  },

  /** A new rival: their owner walks to a free spot and starts building. Returns false if there is no room. */
  spawnRival() {
    const s = this.s;
    if (s.rivals.length >= RIVALS.max) return false;
    const sites = this.rivalSites();
    // try a few sites; the owner must be able to walk there
    while (sites.length) {
      const site = sites.splice(Math.floor(this.random() * sites.length), 1)[0];
      const id = s.nextRivalId++;
      const used = new Set(s.rivals.map((r) => r.name));
      const names = RIVALS.names.filter((n) => !used.has(n));
      const r = {
        id, name: names[Math.floor(this.random() * names.length)] ?? `Bears #${id}`,
        color: RIVALS.colors[id % RIVALS.colors.length], plots: site.plots, status: 'building', progress: 0,
      };
      s.rivals.push(r);
      r.door = this.rivalDoor(r);
      if (!this.outdoorPath(r.door.x, (x, z) => x === r.door.x && z === r.door.z, r.id)) {
        s.rivals.pop(); // walled in; try another spot
        continue;
      }
      this.notify('toast.rivalComing', { name: r.name }, 'bad');
      this.syncRivals();
      this.changed();
      return true;
    }
    return false;
  },

  /** One owner per rival: walks in from the street, builds, then minds the store. */
  syncRivals() {
    this.rt.rivalPeople = (this.rt.rivalPeople ?? []).filter((p) => this.s.rivals.some((r) => r.id === p.rivalId));
    for (const r of this.s.rivals) {
      if (r.status === 'raided' || this.rt.rivalPeople.some((p) => p.rivalId === r.id)) continue;
      const p = {
        id: `r${r.id}`, rivalId: r.id, x: this.random() < 0.5 ? -4 : LOT_W + 4, z: SIDEWALK_Z,
        heading: 0, path: [], timer: 0, shirt: r.color,
      };
      const inside = this.outdoorPath(r.door.x, (x, z) => x === r.door.x && z === r.door.z, r.id) ?? [];
      p.path = [{ x: r.door.x + 0.5, z: SIDEWALK_Z }, ...inside.slice(1)];
      this.rt.rivalPeople.push(p);
    }
  },

  /** The chance a customer goes to a rival store instead of yours. */
  rivalShare() {
    let keep = 1;
    for (const r of this.s.rivals) {
      if (r.status === 'open') keep *= 1 - Math.min(RIVALS.maxShare, RIVALS.share + RIVALS.sharePerPlot * (r.plots.length - 2));
    }
    return 1 - keep;
  },

  /** A customer who shops at a rival: walks from the street into their store, looks around, leaves. */
  spawnRivalShopper(c) {
    const open = this.s.rivals.filter((r) => r.status === 'open');
    const r = open[Math.floor(this.random() * open.length)];
    const inside = this.outdoorPath(r.door.x, (x, z) => x === r.door.x && z === r.door.z, r.id);
    if (!inside) return false;
    Object.assign(c, {
      state: 'rival', rivalId: r.id, thief: false, timer: 3 + this.random() * 5,
      path: [{ x: r.door.x + 0.5, z: SIDEWALK_Z }, ...inside.slice(1)],
    });
    this.rt.customers.push(c);
    this.s.dayStats.toRivals = (this.s.dayStats.toRivals ?? 0) + 1;
    return true;
  },

  /** Rival shoppers: 'rival' (walking in, then browsing) and 'rivalLeave'. */
  updateRivalShopper(c, dt) {
    if (c.state === 'rival') {
      if (!this.move(c, dt)) return;
      c.timer -= dt;
      if (c.timer > 0) return;
      const r = this.s.rivals.find((x) => x.id === c.rivalId);
      const back = r && this.outdoorPath(r.door.x, (x, z) => x === Math.floor(c.x) && z === Math.floor(c.z), r.id);
      c.state = 'rivalLeave';
      c.path = [...(back ? back.reverse() : [{ x: c.x, z: SIDEWALK_Z }]), ...this.wayHome(c)];
    } else if (this.move(c, dt)) {
      this.removeCustomer(c);
    }
  },

  updateRivals(dt) {
    const s = this.s;
    this.endRaids();
    if (s.nextRival === undefined) this.scheduleRival(s.day + 1); // older saves
    const n = s.nextRival;
    if (n && (s.day > n.day || (s.day === n.day && s.minute >= n.minute))) {
      this.spawnRival();
      this.scheduleRival(s.day + 1);
    }
    for (const r of this.s.rivals) {
      if (r.status !== 'building') continue;
      r.progress += dt;
      if (r.progress >= RIVALS.buildHours * 60) {
        r.status = 'open';
        this.notify('toast.rivalOpen', { name: r.name }, 'bad');
        this.changed();
      }
    }
    for (const p of this.rt.rivalPeople ?? []) {
      if (p.path.length) {
        this.move(p, dt * 1.6); // the owner hurries over to start building
        continue;
      }
      // at their store: walk to another spot on their land every few seconds (building / tidying)
      p.timer -= dt;
      if (p.timer > 0) continue;
      p.timer = 4 + this.random() * 6;
      const r = this.s.rivals.find((x) => x.id === p.rivalId);
      if (!r) continue;
      const cells = r.plots.flatMap(cellsOfPlot);
      const t = cells[Math.floor(this.random() * cells.length)];
      const g = new Uint8Array(LOT_W * LOT_D).fill(1);
      for (const c of cells) g[c.z * LOT_W + c.x] = 0;
      const sx = Math.floor(p.x);
      const sz = Math.floor(p.z);
      if (sx < 0 || sz < 0 || sx >= LOT_W || sz >= LOT_D || g[sz * LOT_W + sx]) continue;
      const path = bfs(g, LOT_W, LOT_D, { x: sx, z: sz }, (x, z) => x === t.x && z === t.z);
      if (path) p.path = path.slice(1).map(center);
    }
    this.updateMissiles(dt);
  },

  // ---------- the launcher ----------

  buyLauncher() {
    if (this.s.launcher || !this.isOpen) return false;
    if (this.s.cash < HIMARS.launcherPrice) {
      this.notify('toast.noCash', {}, 'bad');
      return false;
    }
    this.s.cash = Math.round((this.s.cash - HIMARS.launcherPrice) * 100) / 100;
    this.s.launcher = true;
    this.log('ledger.launcher', -HIMARS.launcherPrice);
    this.notify('toast.launcherBought');
    this.changed();
    return true;
  },

  rivalCenter(r) {
    const cells = r.plots.flatMap(cellsOfPlot);
    return {
      x: cells.reduce((s, c) => s + c.x + 0.5, 0) / cells.length,
      z: cells.reduce((s, c) => s + c.z + 0.5, 0) / cells.length,
    };
  },

  /** Fire a missile at a rival store. */
  launchMissile(rivalId) {
    const r = this.s.rivals.find((x) => x.id === rivalId);
    if (!r || !this.s.launcher || !this.isOpen) return false;
    if (this.rt.missiles.some((m) => m.rivalId === rivalId)) return false; // one is already on its way
    if (this.s.cash < HIMARS.launchCost) {
      this.notify('toast.noCash', {}, 'bad');
      return false;
    }
    this.s.cash = Math.round((this.s.cash - HIMARS.launchCost) * 100) / 100;
    this.log('ledger.missile', -HIMARS.launchCost, { name: r.name });
    // a salvo: the rockets leave one after another; the first to land destroys the store
    const to = this.rivalCenter(r);
    for (let i = 0; i < HIMARS.rockets; i++) {
      this.rt.missiles.push({
        id: `m${this.rt.nextCid++}`, rivalId, main: i === 0, t: -i * 0.15,
        from: { x: LAUNCHER_POS.x + (i - (HIMARS.rockets - 1) / 2) * 0.12, z: LAUNCHER_POS.z - 0.6 },
        to: { x: to.x + (i - (HIMARS.rockets - 1) / 2) * 0.7, z: to.z + ((i * 7) % 3 - 1) * 0.8 },
      });
    }
    this.notify('toast.launched', { name: r.name });
    this.changed();
    return true;
  },

  updateMissiles(dt) {
    for (const m of [...this.rt.missiles]) {
      m.t += dt / HIMARS.flightMinutes;
      if (m.t < 1) continue;
      this.rt.missiles = this.rt.missiles.filter((x) => x !== m);
      if (m.main) this.destroyRival(m.rivalId, m.to);
      else this.rt.explosions.push({ id: `e${this.rt.nextCid++}`, x: m.to.x, z: m.to.z, t: 0 });
    }
    for (const e of this.rt.explosions) e.t += dt / HIMARS.blastMinutes;
    this.rt.explosions = this.rt.explosions.filter((e) => e.t < 1);
  },

  /**
   * Console command removeRivalStore(name): the police raid that rival store. It closes at once
   * (no customers, no building, no growing; its owner and shoppers leave) and one game day later it
   * is gone and its land is free. Name: case does not matter, a unique start is enough.
   * Returns {name, endsDay, endsMinute}, or null when no single store (that is not already raided) matches.
   */
  removeRivalStore(name) {
    const want = String(name ?? '').trim().toLowerCase();
    if (!want) return null;
    const rivals = this.s.rivals.filter((r) => r.status !== 'raided');
    const exact = rivals.filter((r) => r.name.toLowerCase() === want);
    const start = rivals.filter((r) => r.name.toLowerCase().startsWith(want));
    const r = exact.length === 1 ? exact[0] : start.length === 1 ? start[0] : null;
    if (!r) return null;
    r.status = 'raided';
    r.raidEnds = this.absMinute + RAID_MINUTES;
    this.emptyRival(r.id);
    this.notify('toast.raid', { name: r.name }, 'bad');
    this.changed();
    return { name: r.name, endsDay: Math.floor(r.raidEnds / 1440) + 1, endsMinute: Math.floor(r.raidEnds % 1440) };
  },

  /** Raided stores whose day is up close for good: the land is free again. */
  endRaids() {
    const s = this.s;
    const done = s.rivals.filter((r) => r.status === 'raided' && this.absMinute >= r.raidEnds);
    if (!done.length) return;
    s.rivals = s.rivals.filter((r) => !done.includes(r));
    for (const r of done) {
      this.emptyRival(r.id);
      this.notify('toast.raidOver', { name: r.name });
    }
    if (!s.nextRival) this.scheduleRival(s.day + 1);
    this.changed();
  },

  /** Whoever was in or walking to that store leaves, its owner too. */
  emptyRival(rivalId) {
    this.rt.rivalPeople = (this.rt.rivalPeople ?? []).filter((p) => p.rivalId !== rivalId);
    for (const c of this.rt.customers) {
      if (c.rivalId === rivalId && c.state === 'rival') {
        c.state = 'rivalLeave';
        c.path = [{ x: c.x, z: SIDEWALK_Z }, ...this.wayHome(c)];
      }
    }
  },

  destroyRival(rivalId, at) {
    const s = this.s;
    const r = s.rivals.find((x) => x.id === rivalId);
    if (!r) return;
    s.rivals = s.rivals.filter((x) => x !== r);
    this.rt.explosions.push({ id: `e${this.rt.nextCid++}`, x: at.x, z: at.z, t: 0 });
    this.rt.craters.push({ id: `k${this.rt.nextCid++}`, x: at.x, z: at.z, cells: r.plots.flatMap(cellsOfPlot) });
    this.emptyRival(rivalId); // whoever was in or walking to that store runs off
    s.reputation = Math.max(0, s.reputation - HIMARS.reputation);
    if (!s.nextRival) this.scheduleRival(s.day + 1);
    s.totals.missiles = (s.totals.missiles ?? 0) + 1;
    this.notify('toast.boom', { name: r.name }, 'bad');
    this.changed();
  },
};

