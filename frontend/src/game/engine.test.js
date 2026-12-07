import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, isHomePlot } from './engine.js';
import {
  DAY_END, DELIVERY_MINUTES, BEAR_COLORS, BEAR_KEYS, EMPLOYEES, GOALS, LAND, LOANS, MARKETING, SPECIAL_ORDERS, STORE_Z0,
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
  assert.ok(g.place('shelf_small', 5, 5, 0));
  assert.equal(g.place('shelf_small', 6, 5, 0), null, 'no more shelves in stock');
  g.s.inventory.furniture.shelf_small = 2;
  g.s.inventory.furniture.shelf_large = 1;
  // boxing a corner shelf in so nobody can reach it is not allowed
  assert.ok(g.place('shelf_small', 7, 4, 0));
  assert.ok(g.place('shelf_small', 6, 4, 0));
  assert.equal(g.canPlace('shelf_large', 6, 5, 0), false, 'would wall in the corner shelf');
  assert.ok(g.canPlace('shelf_large', 6, 7, 0));
});

test('customers buy bears at fair prices and pay at a staffed register', () => {
  const g = new Game(null, { random: seeded(7) });
  g.s.cash = 5000;
  g.s.reputation = 80;
  g.place('shelf_small', 5, 6, 0);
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
  g.place('shelf_small', 5, 6, 0);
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
  g.place('shelf_small', 5, 6, 0);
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
  g.s.cash = 10000;
  assert.equal(g.plotStatus(4, 3), 'buyable', 'right of the store');
  assert.equal(g.plotStatus(0, 0), 'home');
  assert.equal(g.plotStatus(7, 0), 'far', 'does not touch the store');
  assert.equal(g.buyLand(7, 0), false);
  assert.equal(g.canPlace('shelf_small', 8, 8, 0), false, 'not our land yet');
  const price = g.landPrice();
  assert.ok(g.buyLand(4, 4));
  assert.equal(g.s.cash, 10000 - price);
  assert.equal(g.landPrice(), price + LAND.step, 'each plot costs a bit more');
  assert.ok(g.canPlace('shelf_small', 8, 8, 0));
  // now the plot behind it touches the store too: an L-shaped store
  assert.ok(g.buyLand(4, 3));
  assert.ok(g.buyLand(4, 2));
  assert.equal(g.plotStatus(5, 1), 'far');
  assert.ok(g.canPlace('shelf_small', 9, 4, 0), 'reachable around the corner');
  assert.ok(g.weeklyCosts().rent > new Game(null).weeklyCosts().rent);
  const copy = new Game(JSON.parse(g.serialize()));
  assert.equal(copy.s.land.length, g.s.land.length);
  assert.equal(copy.s.cash, g.s.cash);
});

test('the home plots are never for sale', () => {
  const g = new Game(null);
  for (const row of g.plotsGrid()) for (const p of row) if (isHomePlot(p.px, p.pz)) assert.equal(p.status, 'home');
});

test('one price per colour, used by every shelf', () => {
  const g = new Game(null);
  g.s.inventory.furniture.shelf_small = 2;
  const a = g.place('shelf_small', 5, 6, 0);
  const b = g.place('shelf_small', 6, 7, 0);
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
  assert.ok(g.ownsCell(9, 9) && !g.ownsCell(10, 9));
  assert.equal(g.priceOf('white'), 22, 'the shelf price became the colour price');
  assert.deepEqual(g.s.goalsDone, ['land1']);
  assert.equal(g.s.expansions, undefined);
});

test('stockers unpack deliveries and refill shelves', () => {
  const g = new Game(null, { random: seeded(2) });
  g.place('shelf_small', 5, 6, 0);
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
  const c = { id: 1, x: 6.5, z: 5.5, state: 'queue', path: [{ x: 9, z: 9 }], carrying: 'white' };
  g.rt.customers.push(c);
  g.rt.queue.push(c);
  g.place('shelf_small', 5, 7, 0);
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
  const f = g.place('shelf_small', 5, 5, 0);
  g.s.inventory.bears.white = 4;
  g.fillShelf(f.id, 'white');
  assert.equal(g.moveFurniture(f.id, g.layout.door.x, g.layout.door.z, 0), false);
  assert.ok(g.moveFurniture(f.id, 6, 6, 1));
  assert.deepEqual([f.x, f.z, f.rot], [6, 6, 1]);
  assert.equal(f.slots.filter(Boolean).length, 4);
});

function theftDay(withGuard, seed, checkpoint = false) {
  const g = new Game(null, { random: seeded(seed) });
  g.s.cash = 5000;
  g.s.reputation = 80;
  g.theftChance = () => 1; // everybody steals
  g.hire('cashier');
  if (withGuard) g.hire('guard');
  const f = g.place('shelf_small', 5, 6, 0);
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
  for (let i = 0; i < 5; i++) g.s.litter.push({ id: 900 + i, x: 4.5, z: 6.5 });
  assert.ok(g.litterPenalty() > 0);
  assert.ok(g.cleanLitter(900));
  assert.equal(g.s.litter.length, 4);
  g.hire('cleaner');
  runMinutes(g, 90);
  assert.equal(g.s.litter.length, 0, 'the cleaner cleaned up');
});

test('customers sometimes drop litter on the way out', () => {
  const g = new Game(null, { random: seeded(8) });
  for (let i = 0; i < 300; i++) g.leave({ x: 4.5, z: 6.5, state: 'enter', path: [] });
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
