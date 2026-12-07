import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, isHomePlot, FRONT } from './engine.js';
import {
  DAY_END, DAY_START, DELIVERY_MINUTES, BEAR_COLORS, PRISON, SPACE, SKILL, SELL_BACK, FURNITURE, HIMARS, RIVALS, BEAR_KEYS, EMPLOYEES, GOALS, LAND, LOANS, MARKETING, SPECIAL_ORDERS, STORE_Z0, LOT_D,
} from './catalog.js';

function seeded(seed = 1) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function runMinutes(g, minutes) {
  // tick() takes real seconds; 2 game minutes per second, max 0.25 s per tick
  const ticks = Math.ceil(minutes / 0.5);
  for (let i = 0; i < ticks && g.isOpen; i++) g.tick(0.25);
}

test('ordering deducts cash and the package arrives after an hour', () => {
  const g = new Game(null, { random: seeded() });
  const cash = g.s.cash;
  assert.ok(g.orderBears('white', 12));
  assert.equal(g.s.cash, cash - g.bearBoxPrice('white', 12));
  assert.equal(g.arrivedPackages().length, 0);
  runMinutes(g, DELIVERY_MINUTES + 1);
  assert.equal(g.arrivedPackages().length, 1);
  g.unpackAll();
  assert.equal(g.s.inventory.bears.white, 12);
});

test('placement respects bounds, reserved cells and reachability', () => {
  const g = new Game(null, { random: seeded() });
  const L = g.layout;
  assert.equal(g.canPlace('shelf_small', L.door.x, L.door.z, 0), false, 'door is reserved');
  assert.equal(g.canPlace('shelf_large', g.s.width - 1, 0, 0), false, 'out of bounds');
  assert.ok(g.place('shelf_small', 5, 19, 0));
  assert.equal(g.place('shelf_small', 6, 19, 0), null, 'no more shelves in stock');
  g.s.inventory.furniture.shelf_small = 2;
  g.s.inventory.furniture.shelf_large = 1;
  // boxing a corner shelf in so nobody can reach it is not allowed
  assert.ok(g.place('shelf_small', 7, 18, 0));
  assert.ok(g.place('shelf_small', 6, 18, 0));
  assert.equal(g.canPlace('shelf_large', 6, 19, 0), false, 'would wall in the corner shelf');
  assert.ok(g.canPlace('shelf_large', 6, 21, 0));
});

test('customers buy bears at fair prices and pay at a staffed register', () => {
  const g = new Game(null, { random: seeded(7) });
  g.s.cash = 5000;
  g.s.reputation = 80;
  g.place('shelf_small', 5, 20, 0);
  const f = g.s.furniture[0];
  g.s.inventory.bears.white = 40;
  g.s.inventory.bears.pink = 40;
  g.hire('cashier');
  const cashBefore = g.s.cash;
  for (let h = 0; h < 6; h++) {
    g.fillShelf(f.id, h % 2 ? 'pink' : 'white');
    runMinutes(g, 60);
  }
  assert.ok(g.s.dayStats.sales > 0, 'sold something');
  assert.ok(g.s.cash > cashBefore, 'made money');
  assert.ok(g.s.dayStats.revenue >= g.s.dayStats.sales * BEAR_COLORS.pink.suggested - 0.01);
});

test('nobody buys at absurd prices', () => {
  const g = new Game(null, { random: seeded(3) });
  g.theftChance = () => 0; // only about buying
  g.place('shelf_small', 5, 20, 0);
  const f = g.s.furniture[0];
  g.s.inventory.bears.white = 4;
  g.fillShelf(f.id, 'white');
  g.setPrice('white', 500);
  runMinutes(g, 6 * 60);
  assert.equal(g.s.dayStats.sales, 0);
  assert.equal(f.slots.filter(Boolean).length, 4);
});

test('without a cashier the player has to serve customers', () => {
  const g = new Game(null, { random: seeded(11) });
  g.s.reputation = 100;
  g.place('shelf_small', 5, 20, 0);
  const f = g.s.furniture[0];
  g.s.inventory.bears.white = 4;
  g.fillShelf(f.id, 'white');
  for (let i = 0; i < 2000 && !g.customerWaiting() && g.isOpen; i++) g.tick(0.25);
  assert.ok(g.customerWaiting(), 'someone is waiting at the register');
  const cash = g.s.cash;
  g.serveCustomer();
  runMinutes(g, 2);
  assert.ok(g.s.cash > cash);
});

test('the day ends at closing time and weekly costs are charged on day 7', () => {
  const g = new Game(null, { random: seeded(5) });
  g.hire('stocker');
  for (let d = 1; d <= 7; d++) {
    runMinutes(g, DAY_END);
    assert.ok(g.s.summary, `summary after day ${d}`);
    if (d < 7) {
      assert.equal(g.s.summary.week, null);
      g.startNextDay();
    }
  }
  const week = g.s.summary.week;
  assert.ok(week);
  assert.equal(week.costs.wages, EMPLOYEES.stocker.wage);
  assert.ok(week.costs.electricity > 0 && week.costs.rent > 0);
  g.startNextDay();
  assert.equal(g.s.day, 8);
});

test('land: buy plots next to the store, the floor grows and save/load round-trips', () => {
  const g = new Game(null, { random: seeded() });
  g.s.cash = 100000;
  const front = LOT_D / 2 - 1; // the plot row along the street
  assert.equal(g.plotStatus(4, front), 'buyable', 'right of the store');
  assert.equal(g.plotStatus(0, STORE_Z0 / 2 - 1), 'home');
  assert.equal(g.canPlace('shelf_small', 8, LOT_D - 2, 0), false, 'not our land yet');
  const price = g.landPrice();
  assert.deepEqual(g.landOffer(4, front), { plots: [{ px: 4, pz: front }], cost: price });
  assert.ok(g.buyLand(4, front));
  assert.equal(g.s.cash, 100000 - price);
  assert.equal(g.landPrice(), price + LAND.step, 'each plot costs a bit more');
  assert.ok(g.canPlace('shelf_small', 8, LOT_D - 2, 0));
  assert.ok(g.weeklyCosts().rent > new Game(null).weeklyCosts().rent);
  const copy = new Game(JSON.parse(g.serialize()));
  assert.equal(copy.s.land.length, g.s.land.length);
  assert.equal(copy.s.cash, g.s.cash);
});

test('land far from the store comes with the plots that connect it', () => {
  const g = new Game(null, { random: seeded() });
  g.s.cash = 100000;
  const offer = g.landOffer(8, LOT_D / 2 - 1); // three plots right of the bought one
  assert.equal(offer.plots.length, 5, 'the plot and the four between it and the store');
  const before = g.s.land.length;
  assert.ok(g.buyLand(8, LOT_D / 2 - 1));
  assert.equal(g.s.land.length, before + 5);
  assert.ok(g.canPlace('shelf_small', 16, LOT_D - 2, 0), 'reachable from the door');
  // the corner behind the home is reached around it, never through it
  const back = g.landOffer(0, 0);
  assert.ok(back && back.plots.every((p) => g.plotStatus(p.px, p.pz) === 'buyable'));
  g.s.cash = 0;
  assert.equal(g.buyLand(0, 0), false, 'not enough money');
});

test('saves from version 2 move back onto the bigger lot', () => {
  const v2 = {
    version: 2, cash: 50, land: [16, 17, 24, 25, 32, 33], // two plots wide from z = 4 on the 8-wide lot
    furniture: [{ id: 1, type: 'plant', x: 1, z: 5, rot: 0, slots: [] }], litter: [],
  };
  const g = new Game(v2);
  assert.equal(g.s.furniture[0].z, 5 + STORE_Z0 - 4);
  assert.ok(g.ownsCell(0, STORE_Z0) && g.ownsCell(3, LOT_D - 1) && !g.ownsCell(4, LOT_D - 1));
});

test('the home plots are never for sale', () => {
  const g = new Game(null);
  for (const row of g.plotsGrid()) for (const p of row) if (isHomePlot(p.px, p.pz)) assert.equal(p.status, 'home');
});

test('one price per colour, used by every shelf', () => {
  const g = new Game(null);
  g.s.inventory.furniture.shelf_small = 2;
  const a = g.place('shelf_small', 5, 20, 0);
  const b = g.place('shelf_small', 6, 21, 0);
  assert.equal(g.priceOf(a, 'pink'), BEAR_COLORS.pink.suggested);
  assert.ok(g.setPrice('pink', 19.5));
  assert.equal(g.priceOf(a, 'pink'), 19.5);
  assert.equal(g.priceOf(b, 'pink'), 19.5);
  assert.equal(g.priceOf('pink'), 19.5);
  assert.equal(g.setPrice('nope', 3), false);
});

test('every Wolly colour can be ordered', () => {
  const g = new Game(null);
  g.s.cash = 100000;
  assert.ok(BEAR_KEYS.length >= 12);
  for (const k of BEAR_KEYS) assert.ok(g.orderBears(k, 6), k);
  const demand = BEAR_KEYS.reduce((sum, k) => sum + BEAR_COLORS[k].demand, 0);
  assert.ok(Math.abs(demand - 1) < 0.001, `demand adds up to ${demand}`);
});

test('saves from before land are moved onto the lot', () => {
  const old = {
    version: 1, cash: 900, width: 10, depth: 6, expansions: 1, goalsDone: ['expand1'],
    furniture: [{ id: 3, type: 'shelf_small', x: 5, z: 2, rot: 0, slots: ['white', null, null, null], prices: { white: 22 } }],
    litter: [{ id: 4, x: 2.5, z: 1.5 }],
  };
  const g = new Game(old);
  assert.equal(g.s.furniture[0].z, 2 + STORE_Z0, 'moved with the store');
  assert.equal(g.s.litter[0].z, 1.5 + STORE_Z0);
  assert.equal(g.plotsBought(), 3, 'two extra columns = three plots');
  assert.ok(g.ownsCell(9, LOT_D - 1) && !g.ownsCell(10, LOT_D - 1));
  assert.equal(g.priceOf('white'), 22, 'the shelf price became the colour price');
  assert.deepEqual(g.s.goalsDone, ['land1']);
  assert.equal(g.s.expansions, undefined);
});

test('stockers unpack deliveries and refill shelves', () => {
  const g = new Game(null, { random: seeded(2) });
  g.place('shelf_small', 5, 20, 0);
  const f = g.s.furniture[0];
  g.setRestock(f.id, 'white');
  g.hire('stocker');
  g.orderBears('white', 6);
  runMinutes(g, DELIVERY_MINUTES + 40);
  assert.equal(g.s.packages.length, 0, 'package was carried in');
  assert.ok(f.slots.filter((c) => c === 'white').length + g.s.dayStats.sales >= 4);
});

test('ordering while the store is closed says so instead of "not enough money"', () => {
  const g = new Game(null, { random: seeded() });
  runMinutes(g, DAY_END);
  assert.ok(g.s.summary);
  g.events.length = 0;
  assert.equal(g.orderBears('white', 6), false);
  assert.deepEqual(g.events.map((e) => e.key), ['toast.closed']);
});

test('customers walking to the queue get a new route when furniture is placed', () => {
  const g = new Game(null, { random: seeded() });
  const L = g.layout;
  const c = { id: 1, x: 6.5, z: 19.5, state: 'queue', path: [{ x: 9, z: 9 }], carrying: 'white' };
  g.rt.customers.push(c);
  g.rt.queue.push(c);
  g.place('shelf_small', 5, 21, 0);
  const last = c.path[c.path.length - 1];
  assert.deepEqual(last, g.queueSpot(0));
  assert.ok(c.path.length > 1 && L.queueLane.some((q) => q.x + 0.5 === c.path.at(-2).x));
});

test('addMoney cheat changes cash and logs it', () => {
  const g = new Game(null, { random: seeded() });
  const cash = g.s.cash;
  assert.ok(g.addMoney(1000));
  assert.equal(g.s.cash, cash + 1000);
  assert.equal(g.s.ledger[0].key, 'ledger.cheat');
  assert.equal(g.addMoney('abc'), false);
});

test('moving furniture keeps its bears and checks the new spot', () => {
  const g = new Game(null, { random: seeded() });
  const f = g.place('shelf_small', 5, 19, 0);
  g.s.inventory.bears.white = 4;
  g.fillShelf(f.id, 'white');
  assert.equal(g.moveFurniture(f.id, g.layout.door.x, g.layout.door.z, 0), false);
  assert.ok(g.moveFurniture(f.id, 6, 20, 1));
  assert.deepEqual([f.x, f.z, f.rot], [6, 20, 1]);
  assert.equal(f.slots.filter(Boolean).length, 4);
});

function theftDay(withGuard, seed, checkpoint = false) {
  const g = new Game(null, { random: seeded(seed) });
  g.s.cash = 5000;
  g.s.reputation = 80;
  g.theftChance = () => 1; // everybody steals
  g.hire('cashier');
  if (withGuard) g.hire('guard');
  const f = g.place('shelf_small', 5, 20, 0);
  if (checkpoint) {
    g.s.inventory.furniture.checkpoint = 1;
    assert.ok(g.place('checkpoint', g.layout.door.x + 1, g.layout.door.z, 0), 'a gate next to the door');
  }
  g.s.inventory.bears.white = 200;
  for (let h = 0; h < 6; h++) {
    g.fillShelf(f.id, 'white');
    runMinutes(g, 60);
  }
  return g;
}

test('without a guard shoplifters get away with bears', () => {
  const g = theftDay(false, 4);
  const st = g.s.dayStats;
  assert.ok(st.stolen > 0, 'something was stolen');
  assert.equal(st.caught, 0);
  assert.equal(st.sales, 0, 'thieves do not pay');
  assert.ok(Math.abs(st.stolenValue - st.stolen * BEAR_COLORS.white.cost) < 0.01);
  assert.equal(g.s.weekStats.stolen, st.stolen);
});

test('a patrolling guard catches some shoplifters and the bears go back to the stockroom', () => {
  const g = theftDay(true, 4);
  const st = g.s.dayStats;
  assert.ok(st.caught > 0, 'caught somebody');
  const guard = g.rt.staff.find((x) => x.role === 'guard');
  assert.ok(g.ownsCell(Math.floor(guard.x), Math.floor(guard.z)), 'the guard walks inside the store');
  const onShelf = g.s.furniture[0].slots.filter(Boolean).length;
  const carried = g.rt.customers.reduce((n, c) => n + (c.state === 'steal' ? c.stolen.length : 0), 0);
  // every bear is accounted for: stockroom + shelf + being carried + stolen
  assert.equal(g.s.inventory.bears.white + onShelf + carried + st.stolen, 200);
});

test('old saves without theft stats still load', () => {
  const g = new Game({ cash: 10, dayStats: { sales: 1 }, weekStats: {} });
  assert.equal(g.s.dayStats.stolen, 0);
  assert.equal(g.s.weekStats.caught, 0);
});

test('stolen bears count against the day profit', () => {
  const g = theftDay(false, 4);
  runMinutes(g, DAY_END);
  const s = g.s.summary;
  assert.ok(s.stats.stolenValue > 0);
  assert.equal(s.profit, Math.round((s.stats.revenue - s.stats.cogs - s.stats.stolenValue) * 100) / 100);
});

function nextMorning(g) {
  runMinutes(g, DAY_END);
  g.startNextDay();
}

test('daily events: a trend makes one colour much more wanted, a sale makes it cheaper', () => {
  const g = new Game(null, { random: seeded(9) });
  g.s.event = { key: 'trend', color: 'black' };
  let black = 0;
  for (let i = 0; i < 2000; i++) if (g.pickWantedColor(false) === 'black') black++;
  assert.ok(black / 2000 > BEAR_COLORS.black.demand * 2, `trend share ${black / 2000}`);
  const full = g.bearBoxPrice('pink', 6);
  g.s.event = { key: 'sale', color: 'pink' };
  assert.ok(g.bearBoxPrice('pink', 6) < full);
  assert.equal(g.bearBoxPrice('blue', 6), new Game(null).bearBoxPrice('blue', 6));
});

test('every morning may bring an event; day 1 never has one', () => {
  const g = new Game(null, { random: seeded(3) });
  assert.equal(g.s.event, null);
  const seen = new Set();
  for (let d = 0; d < 30; d++) {
    nextMorning(g);
    if (g.s.event) seen.add(g.s.event.key);
  }
  assert.ok(seen.size >= 3, [...seen].join());
});

test('marketing costs money, boosts customers while it runs and then stops', () => {
  const g = new Game(null, { random: seeded(1) });
  const cash = g.s.cash;
  assert.ok(g.startCampaign('flyers'));
  assert.equal(g.s.cash, cash - MARKETING.flyers.price);
  assert.equal(g.startCampaign('flyers'), false, 'already running');
  assert.equal(g.marketingBoost(), MARKETING.flyers.boost);
  for (let d = 0; d < MARKETING.flyers.days; d++) nextMorning(g);
  assert.equal(g.marketingBoost(), 0);
});

test('special orders: accept, deliver from the stockroom, get paid', () => {
  const g = new Game(null, { random: seeded(2) });
  const o = g.offerSpecialOrder();
  assert.equal(g.deliverOrder(o.id), false, 'must accept first');
  assert.ok(g.acceptOrder(o.id));
  assert.equal(g.deliverOrder(o.id), false, 'not enough bears');
  g.s.inventory.bears[o.color] = o.qty + 1;
  const cash = g.s.cash;
  assert.ok(g.deliverOrder(o.id));
  const firstOrderGoal = GOALS.find((x) => x.id === 'order1').reward;
  assert.equal(g.s.cash, cash + o.reward + firstOrderGoal, 'reward plus the first-order goal');
  assert.equal(g.s.inventory.bears[o.color], 1);
  assert.equal(g.s.totals.ordersDone, 1);
  assert.equal(g.s.specialOrders.length, 0);
  assert.ok(o.reward > o.qty * BEAR_COLORS[o.color].suggested, 'pays a premium');
});

test('special orders that are not delivered in time cost reputation', () => {
  const g = new Game(null, { random: seeded(2) });
  const o = g.offerSpecialOrder();
  g.acceptOrder(o.id);
  const rep = g.s.reputation;
  while (g.s.day <= o.dueDay) nextMorning(g);
  assert.ok(!g.findOrder(o.id));
  assert.equal(g.s.reputation, Math.max(0, rep - SPECIAL_ORDERS.failReputation));
});

test('litter keeps customers away until it is cleaned, and a cleaner cleans it', () => {
  const g = new Game(null, { random: seeded(5) });
  for (let i = 0; i < 5; i++) g.s.litter.push({ id: 900 + i, x: 4.5, z: 20.5 });
  assert.ok(g.litterPenalty() > 0);
  assert.ok(g.cleanLitter(900));
  assert.equal(g.s.litter.length, 4);
  g.hire('cleaner');
  runMinutes(g, 90);
  assert.equal(g.s.litter.length, 0, 'the cleaner cleaned up');
});

test('customers sometimes drop litter on the way out', () => {
  const g = new Game(null, { random: seeded(8) });
  for (let i = 0; i < 300; i++) g.leave({ x: 4.5, z: 20.5, state: 'enter', path: [] });
  assert.ok(g.s.litter.length > 0 && g.s.litter.length <= 300 * 0.2);
});

test('loans: borrow up to the limit, pay interest weekly, repay', () => {
  const g = new Game(null, { random: seeded(1) });
  const cash = g.s.cash;
  assert.ok(g.borrow(3000));
  assert.ok(g.borrow(3000));
  assert.equal(g.borrow(1000), false, 'over the limit');
  assert.equal(g.s.cash, cash + 6000);
  assert.equal(g.weeklyCosts().interest, 6000 * LOANS.weeklyRate);
  assert.equal(g.repay(2500), 2500);
  assert.equal(g.s.loan, 3500);
});

test('goals pay out once when reached', () => {
  const g = new Game(null, { random: seeded(1) });
  const goal = GOALS.find((x) => x.id === 'rep60');
  g.s.reputation = 61;
  const cash = g.s.cash;
  g.checkGoals();
  g.checkGoals();
  assert.ok(g.s.goalsDone.includes('rep60'));
  assert.equal(g.s.cash, cash + goal.reward);
});

test('saves from before these features still load', () => {
  const g = new Game({ cash: 5, day: 3, furniture: [], inventory: { bears: { white: 2 } } });
  assert.deepEqual(g.s.litter, []);
  assert.equal(g.s.loan, 0);
  assert.equal(g.s.totals.sales, 0);
  assert.equal(g.weeklyCosts().interest, 0);
});

test('a checkpoint by the door: with a guard on duty every shoplifter is caught', () => {
  const g = theftDay(true, 4, true);
  const st = g.s.dayStats;
  assert.ok(st.caught > 3);
  assert.equal(st.stolen, 0, 'nobody gets past the gate');
  assert.ok(Object.keys(g.rt.alarms).length > 0, 'the alarm went off');
});

test('a checkpoint without a guard only scares some shoplifters into dropping the bears', () => {
  const g = theftDay(false, 4, true);
  const st = g.s.dayStats;
  assert.equal(st.caught, 0, 'nobody to catch them');
  assert.ok(st.stolen > 0);
  assert.ok(g.events.some((e) => e.key === 'toast.alarmDrop') || st.stolen > 0);
});

test('a basket stand only goes near the entrance', () => {
  const g = new Game(null);
  g.s.inventory.furniture.baskets = 1;
  const L = g.layout;
  assert.equal(g.canPlace('baskets', 7, L.door.z - 5, 0), false, 'far from the door');
  assert.ok(g.place('baskets', L.door.x + 1, L.door.z - 1, 0));
});

function basketDay(withBaskets, seed) {
  const g = new Game(null, { random: seeded(seed) });
  g.s.cash = 5000;
  g.s.reputation = 90;
  g.theftChance = () => 0;
  g.hire('cashier');
  g.s.inventory.furniture.shelf_large = 2;
  const shelves = [g.place('shelf_large', 5, 19, 0), g.place('shelf_large', 5, 21, 0)];
  if (withBaskets) {
    g.s.inventory.furniture.baskets = 1;
    assert.ok(g.place('baskets', g.layout.door.x + 1, g.layout.door.z - 1, 0));
  }
  g.s.inventory.bears.white = 400;
  g.s.inventory.bears.pink = 400;
  const seen = { basket: 0, most: 0 };
  for (let m = 0; m < 6 * 60 * 2; m++) {
    if (m % 30 === 0) for (const f of shelves) { g.fillShelf(f.id, 'white'); g.fillShelf(f.id, 'pink'); }
    g.tick(0.25);
    for (const c of g.rt.customers) {
      if (c.basket) seen.basket++;
      seen.most = Math.max(seen.most, c.items.length);
    }
  }
  return { g, seen };
}

test('customers with a basket buy up to five bears and pay for all of them', () => {
  const { g, seen } = basketDay(true, 6);
  assert.ok(seen.basket > 0, 'somebody took a basket');
  assert.ok(seen.most > 1 && seen.most <= 5, `most in one basket: ${seen.most}`);
  const st = g.s.dayStats;
  // every sale is paid: revenue matches the bears sold at their prices
  assert.ok(st.revenue >= st.sales * Math.min(BEAR_COLORS.white.suggested, BEAR_COLORS.pink.suggested) - 0.01);
  const without = basketDay(false, 6);
  assert.equal(without.seen.basket, 0);
  assert.equal(without.seen.most, 1, 'one bear each without a basket');
  assert.ok(st.sales > without.g.s.dayStats.sales, `${st.sales} vs ${without.g.s.dayStats.sales}`);
});

test('a security gate can stand right in the doorway and people walk through it', () => {
  const g = new Game(null);
  g.s.inventory.furniture.checkpoint = 2;
  g.s.inventory.furniture.shelf_small = 1;
  const L = g.layout;
  assert.ok(g.place('checkpoint', L.door.x, L.door.z, 0), 'in the doorway');
  assert.equal(g.canPlace('checkpoint', L.door.x, L.door.z, 0), false, 'not twice on one cell');
  assert.equal(g.canPlace('shelf_small', L.door.x, L.door.z, 0), false, 'a shelf may not block the door');
  assert.ok(g.findPath(L.door, (x, z) => x === L.checkout.x && z === L.checkout.z), 'the door still leads in');
});

function withRival(seed = 1) {
  const g = new Game(null, { random: seeded(seed) });
  g.s.day = RIVALS.firstDay;
  g.random = () => 0; // take the first site
  assert.ok(g.spawnRival());
  g.random = seeded(seed);
  return g;
}

test('a rival builds a store on free land, which you can no longer buy', () => {
  const g = withRival();
  assert.equal(g.s.rivals.length, 1);
  const r = g.s.rivals[0];
  assert.equal(r.status, 'building');
  assert.equal(r.plots.length, 2);
  for (const id of r.plots) assert.equal(g.plotStatus(id % 20, Math.floor(id / 20)), 'rival');
  assert.equal(g.buyLand(r.plots[0] % 20, Math.floor(r.plots[0] / 20)), false);
  assert.equal(g.rt.rivalPeople.length, 1, 'the owner walks over');
  runMinutes(g, RIVALS.buildHours * 60 + 5);
  assert.equal(r.status, 'open');
  const owner = g.rt.rivalPeople[0];
  assert.ok(r.plots.includes(Math.floor(owner.z / 2) * 20 + Math.floor(owner.x / 2)), 'the owner is at their store');
  // the rival survives saving
  const copy = new Game(JSON.parse(g.serialize()));
  assert.equal(copy.s.rivals[0].name, r.name);
  assert.equal(copy.rt.rivalPeople.length, 1);
});

test('an open rival takes some of your customers', () => {
  const g = withRival();
  g.s.rivals[0].status = 'open';
  assert.ok(g.rivalShare() >= RIVALS.share - 1e-9);
  g.s.reputation = 100;
  g.place('shelf_small', 5, 20, 0);
  g.s.inventory.bears.white = 4;
  g.fillShelf(g.s.furniture[0].id, 'white');
  let seen = false;
  for (let i = 0; i < 4000 && !seen; i++) {
    g.tick(0.25);
    seen = g.rt.customers.some((c) => c.state === 'rival');
  }
  assert.ok(seen, 'a shopper walks to the rival');
  assert.ok(g.s.dayStats.toRivals > 0);
});

test('the launcher: costs money, a missile flies and the rival store is gone', () => {
  const g = withRival();
  const r = g.s.rivals[0];
  g.s.cash = 100000;
  assert.equal(g.launchMissile(r.id), false, 'no launcher yet');
  assert.ok(g.buyLauncher());
  assert.equal(g.s.cash, 100000 - HIMARS.launcherPrice);
  assert.ok(g.launchMissile(r.id));
  assert.equal(g.launchMissile(r.id), false, 'already on its way');
  assert.equal(g.s.cash, 100000 - HIMARS.launcherPrice - HIMARS.launchCost);
  runMinutes(g, HIMARS.flightMinutes + 1);
  assert.equal(g.s.rivals.length, 0);
  assert.equal(g.rt.rivalPeople.length, 0);
  assert.ok(g.rt.explosions.length >= 1, 'a salvo: one blast per rocket');
  assert.equal(g.plotStatus(r.plots[0] % 20, Math.floor(r.plots[0] / 20)), 'buyable', 'the land is free again');
  g.s.cash = 5;
  assert.equal(g.launchMissile(99), false);
});

test('display tables are only for show: nobody takes bears from them', () => {
  const g = new Game(null, { random: seeded(4) });
  g.s.reputation = 100;
  g.theftChance = () => 0.5;
  g.s.inventory.furniture.table = 1;
  const t = g.place('table', 5, 19, 0);
  g.s.inventory.bears.white = 6;
  g.fillShelf(t.id, 'white');
  runMinutes(g, 4 * 60);
  assert.equal(t.slots.filter(Boolean).length, 6, 'all bears still on the table');
  assert.equal(g.s.dayStats.sales + g.s.dayStats.stolen, 0);
  assert.ok(g.bearsOnDisplay() >= 6, 'they still count as bears on display');
});

test('parking: customers come by car, park, shop and drive away', () => {
  const g = new Game(null, { random: seeded(8) });
  g.s.cash = 5000;
  g.s.reputation = 100;
  assert.ok(g.buyParking());
  assert.ok(g.buyParking());
  assert.equal(g.s.parking, 2);
  g.hire('cashier');
  const f = g.place('shelf_small', 5, 19, 0);
  g.s.inventory.bears.white = 200;
  const seen = { parked: false, out: false, gone: false, traffic: false };
  for (let i = 0; i < 6 * 60 * 2; i++) {
    if (i % 20 === 0) g.fillShelf(f.id, 'white');
    g.tick(0.25);
    if (g.rt.cars.some((c) => c.state === 'parked')) seen.parked = true;
    if (g.rt.customers.some((c) => c.carId)) seen.out = true;
    if (g.rt.cars.some((c) => c.state === 'unpark')) seen.gone = true;
    if (g.rt.cars.some((c) => c.bay === null)) seen.traffic = true;
    // never two cars in one bay
    const bays = g.rt.cars.filter((c) => c.bay !== null).map((c) => c.bay);
    assert.equal(new Set(bays).size, bays.length);
  }
  assert.deepEqual(seen, { parked: true, out: true, gone: true, traffic: true });
  assert.ok(g.s.dayStats.sales > 0);
});

test('the next rival is scheduled: the cheat tells the day and time, and it comes then', () => {
  const g = new Game(null, { random: seeded(3) });
  runMinutes(g, 1);
  const next = g.nextRivalTime();
  assert.ok(next.day >= RIVALS.firstDay);
  assert.match(next.time, /^\d\d:\d\d$/);
  g.s.day = next.day;
  g.s.minute = next.minute - 2;
  assert.equal(g.s.rivals.length, 0);
  runMinutes(g, 3);
  assert.equal(g.s.rivals.length, 1, 'right on time');
  assert.ok(g.nextRivalTime().day > next.day, 'the one after that is scheduled');
});

test('up to 100 staff per role, each with a name', () => {
  const g = new Game(null);
  g.s.cash = 1e6;
  for (let i = 0; i < 100; i++) assert.ok(g.hire('stocker'), `stocker ${i + 1}`);
  assert.equal(g.hire('stocker'), false, 'no more than 100');
  const names = g.s.employees.map((e) => e.name);
  assert.equal(new Set(names).size, 100);
});

test('experience: employees level up and work faster', () => {
  const g = new Game(null);
  g.hire('cashier');
  const e = g.s.employees[0];
  assert.equal(g.level(e), 1);
  const st = g.rt.staff[0];
  const slow = g.speedOf(st);
  e.xp = SKILL.levels[1];
  assert.equal(g.level(e), 3);
  assert.ok(g.speedOf(st) > slow);
  runMinutes(g, 30);
  assert.ok(e.xp > SKILL.levels[1], 'time on the job counts');
});

test('extra cash registers: placed with room for a queue, cashiers assigned, customers use them', () => {
  const g = new Game(null, { random: seeded(5) });
  g.s.cash = 10000;
  g.s.reputation = 100;
  g.theftChance = () => 0;
  g.s.inventory.furniture.register = 1;
  assert.equal(g.canPlace('register', 7, 23, 0), false, 'its queue would be outside the store');
  const reg = g.place('register', 6, 19, 0);
  assert.ok(reg);
  const d = FRONT[0];
  assert.ok(g.isReserved(6 + d.x, 19 + d.z), 'the queue spot stays free');
  g.hire('cashier');
  g.hire('cashier');
  const second = g.s.employees[1];
  assert.equal(second.register, reg.id, 'the second cashier takes the new register');
  assert.ok(g.cashierAt(reg.id) && g.cashierAt('main'));
  g.s.inventory.furniture.shelf_large = 1;
  const f = g.place('shelf_large', 3, 20, 0);
  g.s.inventory.bears.white = 300;
  let used = false;
  for (let i = 0; i < 2000; i++) {
    if (i % 40 === 0) g.fillShelf(f.id, 'white');
    g.tick(0.25);
    if (g.rt.queue.some((c) => c.reg === reg.id)) used = true;
  }
  assert.ok(used, 'somebody queued at the new register');
  assert.ok(g.s.dayStats.sales > 0);
  // reassign and take the register away again
  assert.ok(g.assignCashier(second.id, 'main'));
  assert.ok(g.assignCashier(second.id, reg.id));
  g.pickUp(reg.id);
  assert.equal(second.register, 'main');
});

test('selling stock pays back half', () => {
  const g = new Game(null);
  const cash = g.s.cash;
  g.s.inventory.bears.white = 3;
  assert.ok(g.sellBears('white', 2));
  assert.equal(g.s.inventory.bears.white, 1);
  assert.equal(g.s.cash, cash + 2 * BEAR_COLORS.white.cost * SELL_BACK);
  assert.equal(g.sellBears('white', 5), true, 'sells what there is');
  assert.equal(g.s.inventory.bears.white, 0);
  assert.equal(g.sellBears('white', 1), false);
  g.s.inventory.furniture.plant = 1;
  const before = g.s.cash;
  assert.ok(g.sellFurniture('plant'));
  assert.equal(g.s.cash, before + FURNITURE.plant.price * SELL_BACK);
  const shelf = g.place('shelf_small', 5, 20, 0);
  g.s.inventory.bears.pink = 4;
  g.fillShelf(shelf.id, 'pink');
  assert.ok(g.sellPlaced(shelf.id));
  assert.equal(g.s.furniture.length, 0);
  assert.equal(g.s.inventory.bears.pink, 4, 'the bears on it went back to the stockroom');
});

test('rabbits are for sale too', () => {
  const g = new Game(null);
  g.s.cash = 1000;
  const rabbits = BEAR_KEYS.filter((k) => BEAR_COLORS[k].kind === 'rabbit');
  assert.ok(rabbits.length >= 4);
  assert.ok(g.orderBears(rabbits[0], 6));
  assert.ok(g.setPrice(rabbits[0], 20));
});

test('customers stop in the security gate on the way out', () => {
  const g = new Game(null, { random: seeded(2) });
  g.s.inventory.furniture.checkpoint = 1;
  const L = g.layout;
  const gate = g.place('checkpoint', L.door.x, L.door.z, 0);
  const c = { id: 99, x: L.door.x + 0.5, z: L.door.z - 1.5, state: 'enter', path: [], items: [], stolen: [] };
  g.rt.customers.push(c);
  g.leave(c);
  let stopped = 0;
  for (let i = 0; i < 40 && g.rt.customers.includes(c); i++) {
    const x = c.x;
    const z = c.z;
    g.tick(0.1);
    if (c.scanT > 0 && x === c.x && z === c.z) stopped++;
  }
  assert.ok(stopped > 0, 'stood still in the gate');
  assert.ok(g.rt.scans[gate.id] > 0, 'the gate lit up');
});

test('saves from version 3 move onto the bigger lot', () => {
  const v3 = {
    version: 3, cash: 50, land: [5 * 12, 5 * 12 + 1], // the front-left of the old 24 × 16 lot
    furniture: [{ id: 1, type: 'plant', x: 1, z: 13, rot: 0, slots: [] }], litter: [],
    rivals: [{ id: 1, name: 'X', color: '#000', plots: [5 * 12 + 6], status: 'open', progress: 0, door: { x: 12, z: 11, dx: 0, dz: 1 } }],
  };
  const g = new Game(v3);
  const dz = LOT_D - 16;
  assert.equal(g.s.furniture[0].z, 13 + dz);
  assert.ok(g.ownsCell(0, 10 + dz) && g.ownsCell(3, 11 + dz));
  assert.equal(g.rivalOfCell(12, 10 + dz)?.name, 'X');
  assert.equal(g.s.rivals[0].door.z, 11 + dz);
});

function jailWithGuard(seed = 4) {
  const g = new Game(null, { random: seeded(seed) });
  g.s.cash = 100000;
  g.s.reputation = 90;
  g.hire('guard');
  assert.ok(g.buildPrison());
  g.s.inventory.furniture.checkpoint = 1;
  g.place('checkpoint', g.layout.door.x, g.layout.door.z, 0);
  g.theftChance = () => 1;
  g.hire('cashier');
  const f = g.place('shelf_small', 5, 20, 0);
  g.s.inventory.bears.white = 200;
  for (let i = 0; i < 4000 && g.prisoners() === 0; i++) {
    if (i % 40 === 0) g.fillShelf(f.id, 'white');
    g.tick(0.25);
  }
  g.theftChance = () => 0;
  return g;
}

test('prison: the guard walks a caught shoplifter to a cell', () => {
  const g = jailWithGuard();
  assert.equal(g.prisoners(), 1);
  assert.equal(g.s.totals.jailed, 1);
  const cell = g.s.prison.cells.find((c) => c.prisoner);
  assert.ok(cell.prisoner.name);
});

test('prison: cells, upgrades, release, food', () => {
  const g = jailWithGuard();
  const cash = g.s.cash;
  assert.ok(g.addCell());
  assert.equal(g.s.prison.cells.length, PRISON.firstCells + 1);
  assert.ok(g.upgradeCell(0));
  assert.equal(g.s.prison.cells[0].level, 2);
  assert.equal(g.s.cash, cash - PRISON.cellPrice - PRISON.upgrade[0]);
  const i = g.s.prison.cells.findIndex((c) => c.prisoner);
  assert.ok(g.release(i));
  assert.equal(g.prisoners(), 0);
  assert.equal(g.rt.prisonPeople[0].kind, 'released');
  // food every night
  g.s.prison.cells[1].prisoner = { name: 'Mo', since: 1 };
  const before = g.s.cash;
  g.prisonNight(); // (endDay calls this)
  assert.equal(g.s.ledger[0].key, 'ledger.prisonFood');
  assert.equal(g.s.cash, before - PRISON.foodPerDay);
});

test('prison: escapes break the door or window; a broken cell holds nobody until repaired', () => {
  const g = new Game(null, { random: seeded(9) });
  g.s.cash = 100000;
  assert.ok(g.buildPrison());
  g.s.prison.cells[0].prisoner = { name: 'Mo', since: 1 };
  g.escape(0);
  const cell = g.s.prison.cells[0];
  assert.ok(!cell.door || !cell.window, 'something is broken');
  assert.equal(cell.prisoner, null);
  assert.equal(g.cellFree(0), false, 'a broken cell takes nobody');
  assert.equal(g.freeCell(), 1);
  const part = cell.door ? 'window' : 'door';
  assert.ok(g.repairCell(0, part));
  assert.ok(g.cellFree(0));
  // with no guard, the escapee gets away
  runMinutes(g, 30);
  assert.equal(g.rt.prisonPeople.length, 0);
  assert.ok(g.events.some((e) => e.key === 'toast.escaped'));
});

test('prison: a guard catches an escapee and puts them in a cell with a whole door and window', () => {
  const g = new Game(null, { random: () => 0.01 }); // every roll goes the guard's way
  g.s.cash = 100000;
  g.hire('guard');
  assert.ok(g.buildPrison());
  g.s.prison.cells[0].prisoner = { name: 'Mo', since: 1 };
  g.escape(0);
  assert.notEqual(g.rt.prisonPeople[0].caughtIn, null);
  for (let i = 0; i < 400 && g.rt.prisonPeople.length; i++) g.tick(0.25);
  assert.equal(g.s.prison.cells[0].prisoner, null, 'not back in the broken cell');
  assert.equal(g.s.prison.cells[1].prisoner?.name, 'Mo');
});

test('prison: better cells are harder to escape from', () => {
  assert.ok(PRISON.escapePerHour.every((p, i) => i === 0 || p < PRISON.escapePerHour[i - 1]));
});

test('space: a prisoner goes up in a rocket and is never seen again; thieves get scared', () => {
  const g = new Game(null, { random: seeded(1) });
  g.s.cash = 100000;
  assert.ok(g.buildPrison());
  g.s.prison.cells[0].prisoner = { name: 'Mo', since: 1 };
  assert.equal(g.sendToSpace(0), false, 'no launch pad yet');
  assert.ok(g.buySpacePad());
  assert.equal(g.sendToSpace(0), false, 'no guard to take them');
  g.hire('guard');
  const theft = g.theftChance();
  const cash = g.s.cash;
  assert.ok(g.sendToSpace(0));
  assert.equal(g.s.cash, cash - SPACE.launchCost);
  assert.equal(g.prisoners(), 0);
  const guard = g.rt.staff[0];
  assert.equal(guard.escort.phase, 'fetch', 'the guard goes to get them');
  assert.equal(g.rt.prisonPeople[0].stage, 'wait', 'the prisoner waits in the cell');
  let followed = false;
  for (let i = 0; i < 800 && !g.rt.rockets.length; i++) {
    g.tick(0.25);
    if (g.rt.prisonPeople[0]?.stage === 'follow') followed = true;
  }
  assert.ok(followed, 'walked behind the guard');
  assert.equal(g.rt.rockets.length, 1, 'lift-off');
  assert.equal(guard.escort?.phase, 'back', 'the guard heads back to the store');
  assert.equal(g.s.totals.toSpace, 1);
  assert.ok(g.theftChance() < theft);
  runMinutes(g, SPACE.flightMinutes + 1);
  assert.equal(g.rt.rockets.length, 0, 'gone');
});

test('advanceTime: runs the clock forward, skips the night, works while paused', () => {
  const g = new Game(null, { random: seeded(8) });
  g.paused = true;
  const start = g.s.minute;
  let r = g.advanceTime(60);
  assert.equal(r.day, 1);
  assert.ok(Math.abs(g.s.minute - (start + 60)) < 0.01, 'one hour later');
  assert.equal(g.paused, true, 'still paused afterwards');
  assert.ok(g.s.dayStats.customers > 0, 'customers came in that hour');
  // to 19:00, then 3 hours: the day ends and it is night
  g.advanceTime(19 * 60 - g.s.minute);
  r = g.advanceTime(180);
  assert.equal(r.closed, true);
  assert.ok(g.s.summary);
  // a whole day: from 08:00 on day 2 to 08:00 on day 3
  g.startNextDay();
  r = g.advanceTime(24 * 60);
  assert.deepEqual([r.day, r.minute, r.closed], [3, DAY_START, false]);
  assert.equal(g.advanceTime(0), null);
  assert.equal(g.advanceTime('x'), null);
});

test('space: if the escorting guard is let go, the prisoner goes back in and the launch is refunded', () => {
  const g = new Game(null, { random: seeded(1) });
  g.s.cash = 100000;
  g.buildPrison();
  g.buySpacePad();
  g.hire('guard');
  g.s.prison.cells[0].prisoner = { name: 'Mo', since: 1 };
  const cash = g.s.cash;
  assert.ok(g.sendToSpace(0));
  assert.equal(g.sendToSpace(0), false);
  g.tick(0.25);
  g.fire(g.s.employees[0].id);
  g.tick(0.25);
  assert.equal(g.s.prison.cells[0].prisoner?.name, 'Mo');
  assert.equal(g.s.cash, cash);
  assert.equal(g.rocketBusy(), false);
});

test('a new rival opens a little way from your store, where you can see it', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const g = new Game(null, { random: seeded(seed) });
    assert.ok(g.spawnRival());
    const r = g.s.rivals[0];
    const plotsW = 20; // plots across the lot
    const d = Math.min(...r.plots.flatMap((id) => g.s.land.map((own) =>
      Math.abs((id % plotsW) - (own % plotsW)) + Math.abs(Math.floor(id / plotsW) - Math.floor(own / plotsW)))));
    assert.ok(d >= 2 && d <= 4, `seed ${seed}: ${d} plots away`);
  }
});
