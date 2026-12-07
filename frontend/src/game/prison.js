// The prison, and space rockets.
//
// The prison stands on the grass left of the lot: up to PRISON.maxCells cells in two rows of ten
// along a corridor. When a guard catches a shoplifter and a cell is free (door and window whole,
// nobody in it), the guard walks the shoplifter there and locks them up. They stay until you
// release them, until they escape (breaking the door or the window: less likely in a better cell),
// or until you send them to space from the launch pad behind the prison.
//
// These methods are mixed into Game (see the end of engine.js); `this` is the Game.

import { LOT_D, PRISON, SKILL, SPACE } from './catalog.js';

const CELL_W = 1.4;
const ROW = 10; // cells per row
/** The prison's north-west corner; it is 14 m wide and 5.5 m deep. */
export const PRISON_AT = { x: -17, z: LOT_D - 14 };
export const PRISON_W = CELL_W * ROW;
export const PRISON_D = 5.5;
const CORRIDOR_Z = PRISON_AT.z + 2.75;
/** The prison door, on the corridor at the east end, and the path to it from the street. */
export const PRISON_DOOR = { x: PRISON_AT.x + PRISON_W, z: CORRIDOR_Z };
const GATE = { x: -1.5, z: CORRIDOR_Z };
const SIDEWALK_Z = LOT_D + 1.8;
/** The launch pad, behind (north of) the prison. */
export const PAD_AT = { x: PRISON_AT.x + 7, z: PRISON_AT.z - 4.5 };
const PRISONER_NAMES = ['Vince', 'Rocco', 'Gerrit', 'Bonnie', 'Clyde', 'Mo', 'Duke', 'Tess', 'Ivo', 'Kas', 'Roos', 'Freek'];

/** The middle of cell i, and the point in the corridor in front of its door. */
export function cellSpot(i) {
  const col = i % ROW;
  const back = i >= ROW; // second row, south of the corridor
  const x = PRISON_AT.x + CELL_W / 2 + col * CELL_W;
  return {
    x, z: back ? PRISON_AT.z + 4.5 : PRISON_AT.z + 1,
    door: { x, z: back ? CORRIDOR_Z + 0.85 : CORRIDOR_Z - 0.85 },
    corridor: { x, z: CORRIDOR_Z },
    // through the back wall, for an escape through the window
    window: { x, z: back ? PRISON_AT.z + PRISON_D + 0.8 : PRISON_AT.z - 0.8 },
    back,
  };
}

const newCell = () => ({ level: 1, door: true, window: true, prisoner: null });

/** From the street into cell i. */
function pathIntoCell(i) {
  const c = cellSpot(i);
  return [{ x: GATE.x, z: SIDEWALK_Z }, GATE, PRISON_DOOR, c.corridor, c.door, { x: c.x, z: c.z }];
}

/** From cell i out of the prison door to the gate by the street. */
function pathOutOfCell(i) {
  const c = cellSpot(i);
  return [c.door, c.corridor, PRISON_DOOR, GATE];
}

export const prisonMethods = {
  // ---------- building ----------

  buildPrison() {
    const s = this.s;
    if (s.prison || !this.isOpen) return false;
    if (!this.pay(PRISON.buildPrice, 'ledger.prison')) return false;
    s.prison = { cells: Array.from({ length: PRISON.firstCells }, newCell) };
    this.notify('toast.prisonBuilt');
    this.changed();
    return true;
  },

  addCell() {
    const p = this.s.prison;
    if (!p || p.cells.length >= PRISON.maxCells || !this.isOpen) return false;
    if (!this.pay(PRISON.cellPrice, 'ledger.prisonCell')) return false;
    p.cells.push(newCell());
    this.changed();
    return true;
  },

  upgradeCell(i) {
    const cell = this.s.prison?.cells[i];
    if (!cell || cell.level >= PRISON.maxLevel || !this.isOpen) return false;
    if (!this.pay(PRISON.upgrade[cell.level - 1], 'ledger.prisonUpgrade')) return false;
    cell.level++;
    this.changed();
    return true;
  },

  /** Repair the cell's 'door' or 'window'. */
  repairCell(i, part) {
    const cell = this.s.prison?.cells[i];
    if (!cell || (part !== 'door' && part !== 'window') || cell[part] || !this.isOpen) return false;
    if (!this.pay(part === 'door' ? PRISON.repairDoor : PRISON.repairWindow, 'ledger.prisonRepair')) return false;
    cell[part] = true;
    this.changed();
    return true;
  },

  buySpacePad() {
    if (this.s.spacePad || !this.isOpen) return false;
    if (!this.pay(SPACE.padPrice, 'ledger.spacePad')) return false;
    this.s.spacePad = true;
    this.notify('toast.padBuilt');
    this.changed();
    return true;
  },

  /** Pay `amount` (with a ledger line), or say there is not enough money. */
  pay(amount, ledgerKey, vars = {}) {
    if (this.s.cash < amount) {
      this.notify('toast.noCash', {}, 'bad');
      return false;
    }
    this.s.cash = Math.round((this.s.cash - amount) * 100) / 100;
    this.log(ledgerKey, -amount, vars);
    return true;
  },

  // ---------- cells ----------

  /** Can cell i take a prisoner (whole door and window, empty, nobody on the way to it)? */
  cellFree(i) {
    const cell = this.s.prison?.cells[i];
    if (!cell || cell.prisoner || !cell.door || !cell.window) return false;
    const coming = (x) => x.cell === i;
    return !this.rt.customers.some(coming) && !this.rt.prisonPeople.some((p) => p.kind === 'return' && coming(p));
  },

  freeCell() {
    const n = this.s.prison?.cells.length ?? 0;
    for (let i = 0; i < n; i++) if (this.cellFree(i)) return i;
    return null;
  },

  prisoners() {
    return (this.s.prison?.cells ?? []).filter((c) => c.prisoner).length;
  },

  // ---------- arrests ----------

  /** The guard takes the shoplifter to a free cell. Returns false if there is no prison room. */
  arrest(c, guard) {
    const cell = this.freeCell();
    if (cell === null || !guard) return false;
    c.state = 'arrested';
    c.cell = cell;
    c.guardId = guard.id;
    c.path = [];
    guard.escort = { cid: c.id, phase: 'fetch' };
    guard.path = this.walkTo(guard, { x: c.x, z: c.z });
    return true;
  },

  /** A route from `from` to a point: over the shop floor when both are inside, else straight. */
  walkTo(from, to) {
    const inside = (p) => this.ownsCell(Math.floor(p.x), Math.floor(p.z));
    if (inside(from) && inside(to)) {
      const tx = Math.floor(to.x);
      const tz = Math.floor(to.z);
      const path = this.findPath(from, (x, z) => Math.abs(x - tx) + Math.abs(z - tz) <= 1);
      if (path) return [...path.slice(1).map((p) => ({ x: p.x + 0.5, z: p.z + 0.5 })), { x: to.x, z: to.z }];
    }
    return [{ x: to.x, z: to.z }];
  },

  /** From inside the store (or wherever the guard is) out to the street. */
  toStreet(from) {
    const L = this.layout;
    if (from.z >= this.s.depth) return [];
    const path = this.findPath(from, (x, z) => x === L.door.x && z === L.door.z) ?? [];
    return [...path.map((p) => ({ x: p.x + 0.5, z: p.z + 0.5 })), L.outsideDoor, { x: L.outsideDoor.x, z: SIDEWALK_Z }];
  },

  /** Guards on an escort: fetch the thief, walk them to their cell, walk back into the store. */
  updateEscort(st, dt) {
    const e = st.escort;
    if (e.rocket) {
      this.updateRocketEscort(st, dt);
      return;
    }
    const c = this.rt.customers.find((x) => x.id === e.cid);
    if (e.phase === 'back') {
      if (this.move(st, dt)) st.escort = null;
      return;
    }
    if (!c) {
      st.escort = null; // they are gone (closing time)
      return;
    }
    if (!this.move(st, dt)) return;
    if (e.phase === 'fetch') {
      e.phase = 'out';
      c.state = 'escorted';
      st.path = [...this.toStreet(st), ...pathIntoCell(c.cell).slice(0, -1)];
      return;
    }
    // at the cell door: in you go
    this.jail(c, st);
    const L = this.layout;
    const back = [...pathOutOfCell(c.cell ?? 0).slice(1), { x: GATE.x, z: SIDEWALK_Z }, { x: L.outsideDoor.x, z: SIDEWALK_Z },
      L.outsideDoor, { x: L.door.x + 0.5, z: L.door.z + 0.5 }];
    st.escort = { phase: 'back' };
    st.path = back;
  },

  /** A thief waits for the guard, then walks right behind them. */
  updateArrested(c, dt) {
    const guard = this.rt.staff.find((st) => st.id === c.guardId);
    if (!guard?.escort || guard.escort.cid !== c.id) {
      this.leave(c); // the guard was let go: off you go
      return;
    }
    if (c.state !== 'escorted') return;
    const tx = guard.x - Math.sin(guard.heading) * 0.75;
    const tz = guard.z - Math.cos(guard.heading) * 0.75;
    const k = Math.min(1, dt * 4);
    c.x += (tx - c.x) * k;
    c.z += (tz - c.z) * k;
    c.heading = guard.heading;
  },

  /** Lock thief c up (in their cell, or another free one; if none is left they are let go). */
  jail(c, guard) {
    const s = this.s;
    let i = c.cell;
    c.cell = null;
    if (!this.cellFree(i)) i = this.freeCell();
    if (i === null) {
      this.leave(c);
      return;
    }
    s.prison.cells[i].prisoner = {
      name: PRISONER_NAMES[Math.floor(this.random() * PRISONER_NAMES.length)],
      since: s.day, shirt: c.shirt, skin: c.skin,
    };
    s.totals.jailed = (s.totals.jailed ?? 0) + 1;
    this.notify('toast.jailed', { name: guard?.name ?? '' });
    this.removeCustomer(c);
    this.changed();
  },

  /** Closing time: anyone on the way to the prison is locked up right away. */
  finishArrests() {
    for (const c of [...this.rt.customers]) {
      if (c.state === 'arrested' || c.state === 'escorted') {
        const guard = this.rt.staff.find((st) => st.id === c.guardId);
        this.jail(c, guard);
      }
    }
    for (const p of this.rt.prisonPeople.filter((x) => x.kind === 'toRocket')) this.launchRocket(p);
    const L = this.layout;
    for (const st of this.rt.staff) {
      if (st.escort) Object.assign(st, { escort: null, path: [], x: L.door.x + 0.5, z: L.door.z - 0.5 });
    }
  },

  // ---------- release, escape, space ----------

  release(i) {
    const cell = this.s.prison?.cells[i];
    if (!cell?.prisoner) return false;
    const c = cellSpot(i);
    this.rt.prisonPeople.push({
      id: `pp${this.rt.nextCid++}`, kind: 'released', prisoner: cell.prisoner, x: c.x, z: c.z, heading: 0,
      path: [...pathOutOfCell(i), { x: GATE.x, z: SIDEWALK_Z }, { x: -30, z: SIDEWALK_Z }],
    });
    cell.prisoner = null;
    this.notify('toast.released');
    this.changed();
    return true;
  },

  rocketBusy() {
    return this.rt.rockets.length > 0 || this.rt.prisonPeople.some((p) => p.kind === 'toRocket');
  },

  /** A guard who is not walking someone somewhere already (the nearest to `to`, if given). */
  freeGuard(to = null) {
    const free = this.rt.staff.filter((st) => st.role === 'guard' && !st.escort);
    if (!to) return free[0] ?? null;
    let best = null;
    for (const st of free) {
      const d = Math.hypot(st.x - to.x, st.z - to.z);
      if (!best || d < best.d) best = { st, d };
    }
    return best?.st ?? null;
  },

  /**
   * Off to space: a guard walks to the cell, leads the prisoner to the launch pad, sees them into
   * the rocket and walks back into the store. Without a free guard nobody goes anywhere.
   */
  sendToSpace(i) {
    const cell = this.s.prison?.cells[i];
    if (!cell?.prisoner || !this.s.spacePad || this.rocketBusy() || !this.isOpen) return false;
    const guard = this.freeGuard(PRISON_DOOR);
    if (!guard) {
      this.notify('toast.needGuard', {}, 'bad');
      return false;
    }
    if (!this.pay(SPACE.launchCost, 'ledger.space', { name: cell.prisoner.name })) return false;
    const c = cellSpot(i);
    const p = {
      id: `pp${this.rt.nextCid++}`, kind: 'toRocket', stage: 'wait', cell: i, guardId: guard.id,
      prisoner: cell.prisoner, x: c.x, z: c.z, heading: c.back ? Math.PI : 0, path: [],
    };
    this.rt.prisonPeople.push(p);
    cell.prisoner = null;
    guard.escort = { rocket: p.id, phase: 'fetch' };
    guard.path = [...this.toStreet(guard), ...pathIntoCell(i).slice(0, -1)];
    this.changed();
    return true;
  },

  /** The guard's part of a trip to the rocket. */
  updateRocketEscort(st, dt) {
    const e = st.escort;
    const p = this.rt.prisonPeople.find((x) => x.id === e.rocket);
    if (e.phase === 'back') {
      if (this.move(st, dt)) st.escort = null;
      return;
    }
    if (!p) {
      this.guardBack(st);
      return;
    }
    if (e.phase === 'board') {
      return; // waits by the pad until the prisoner is in
    }
    if (!this.move(st, dt)) return;
    if (e.phase === 'fetch') {
      // at the cell door: out you come, follow me
      e.phase = 'lead';
      p.stage = 'follow';
      st.path = [cellSpot(p.cell).corridor, PRISON_DOOR, GATE, { x: GATE.x, z: PAD_AT.z + 1.6 }, { x: PAD_AT.x + 0.9, z: PAD_AT.z + 1.8 }];
      return;
    }
    // at the pad: in the rocket you go
    e.phase = 'board';
    p.stage = 'board';
    p.path = [{ x: PAD_AT.x, z: PAD_AT.z + 1.6 }, { x: PAD_AT.x, z: PAD_AT.z + 0.8 }];
  },

  /** A guard walks from wherever they are back into the store. */
  guardBack(st) {
    const L = this.layout;
    st.escort = { phase: 'back' };
    st.path = [{ x: GATE.x, z: Math.min(st.z, SIDEWALK_Z) }, { x: GATE.x, z: SIDEWALK_Z }, { x: L.outsideDoor.x, z: SIDEWALK_Z },
      L.outsideDoor, { x: L.door.x + 0.5, z: L.door.z + 0.5 }];
  },

  /** Up it goes. */
  launchRocket(p) {
    const s = this.s;
    this.rt.prisonPeople = this.rt.prisonPeople.filter((x) => x !== p);
    this.rt.rockets.push({ id: `rk${this.rt.nextCid++}`, t: 0, name: p.prisoner.name });
    s.totals.toSpace = (s.totals.toSpace ?? 0) + 1;
    this.notify('toast.toSpace', { name: p.prisoner.name });
    const guard = this.rt.staff.find((st) => st.id === p.guardId);
    if (guard?.escort?.rocket === p.id) this.guardBack(guard);
    this.changed();
  },

  /** Escape: break the door or the window and run for it. A guard on duty may catch them again. */
  escape(i) {
    const s = this.s;
    const cell = s.prison.cells[i];
    const part = this.random() < 0.5 ? 'door' : 'window';
    cell[part] = false;
    const c = cellSpot(i);
    const out = part === 'door'
      ? [...pathOutOfCell(i), { x: GATE.x, z: SIDEWALK_Z }]
      : [c.window, { x: c.window.x, z: c.back ? SIDEWALK_Z : PRISON_AT.z - 0.8 }, { x: -1, z: c.back ? SIDEWALK_Z : PRISON_AT.z - 0.8 }, { x: GATE.x, z: SIDEWALK_Z }];
    const guards = s.employees.filter((e) => e.role === 'guard');
    const best = guards.reduce((m, e) => Math.max(m, this.level(e)), 0);
    const caught = guards.length > 0 && this.random() < PRISON.recatch + SKILL.catch * (best - 1);
    this.rt.prisonPeople.push({
      id: `pp${this.rt.nextCid++}`, kind: 'escapee', prisoner: cell.prisoner, x: c.x, z: c.z, heading: 0,
      path: [...out, { x: -30, z: SIDEWALK_Z }], caughtIn: caught ? 2 + this.random() * 2 : null,
    });
    cell.prisoner = null;
    s.totals.escapes = (s.totals.escapes ?? 0) + 1;
    this.notify(part === 'door' ? 'toast.escapeDoor' : 'toast.escapeWindow', {}, 'bad');
    this.changed();
  },

  updatePrison(dt) {
    const s = this.s;
    const cells = s.prison?.cells ?? [];
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (cell.prisoner && this.random() < (PRISON.escapePerHour[cell.level - 1] / 60) * dt) this.escape(i);
    }
    for (const p of [...this.rt.prisonPeople]) {
      if (p.kind === 'escapee' && p.caughtIn !== null) {
        p.caughtIn -= dt;
        if (p.caughtIn <= 0) {
          // caught: back into a cell with a whole door and window
          const i = this.freeCell();
          if (i === null) {
            p.caughtIn = null; // nowhere to put them
          } else {
            const c = cellSpot(i);
            Object.assign(p, { kind: 'return', cell: i, path: [GATE, PRISON_DOOR, c.corridor, c.door, { x: c.x, z: c.z }] });
            this.notify('toast.recaught');
          }
        }
      }
      if (p.kind === 'toRocket' && p.stage !== 'board') {
        const guard = this.rt.staff.find((st) => st.id === p.guardId);
        if (!guard?.escort || guard.escort.rocket !== p.id) {
          // the guard was let go: back in the cell, and the launch is not paid for
          const cell = cells[p.cell];
          if (cell && !cell.prisoner) cell.prisoner = p.prisoner;
          this.rt.prisonPeople = this.rt.prisonPeople.filter((x) => x !== p);
          s.cash = Math.round((s.cash + SPACE.launchCost) * 100) / 100;
          this.log('ledger.spaceRefund', SPACE.launchCost);
          this.changed();
          continue;
        }
        if (p.stage === 'follow') {
          // cuffed, a step behind the guard
          const tx = guard.x - Math.sin(guard.heading) * 0.75;
          const tz = guard.z - Math.cos(guard.heading) * 0.75;
          const k = Math.min(1, dt * 4);
          p.x += (tx - p.x) * k;
          p.z += (tz - p.z) * k;
          p.heading = guard.heading;
        }
        continue;
      }
      const speed = p.kind === 'escapee' ? 1.8 : 1;
      if (!this.move(p, dt * speed)) continue;
      if (p.kind === 'toRocket') {
        this.launchRocket(p);
        continue;
      }
      this.rt.prisonPeople = this.rt.prisonPeople.filter((x) => x !== p);
      if (p.kind === 'return') {
        if (cells[p.cell] && !cells[p.cell].prisoner) cells[p.cell].prisoner = p.prisoner;
        else this.notify('toast.escaped', {}, 'bad');
      } else if (p.kind === 'escapee') {
        this.notify('toast.escaped', {}, 'bad');
      }
      this.changed();
    }
    for (const r of this.rt.rockets) r.t += dt / SPACE.flightMinutes;
    this.rt.rockets = this.rt.rockets.filter((r) => r.t < 1);
  },

  /** Every night: food for the prisoners. */
  prisonNight() {
    const n = this.prisoners();
    if (!n) return;
    const cost = n * PRISON.foodPerDay;
    this.s.cash = Math.round((this.s.cash - cost) * 100) / 100;
    this.log('ledger.prisonFood', -cost, { n });
  },
};
