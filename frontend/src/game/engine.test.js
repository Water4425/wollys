import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from './engine.js';
import { DAY_END, DELIVERY_MINUTES, BEAR_COLORS, EMPLOYEES } from './catalog.js';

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
  assert.ok(g.place('shelf_small', 5, 1, 0));
  assert.equal(g.place('shelf_small', 6, 1, 0), null, 'no more shelves in stock');
  g.s.inventory.furniture.shelf_small = 2;
  g.s.inventory.furniture.shelf_large = 1;
  // boxing a corner shelf in so nobody can reach it is not allowed
  assert.ok(g.place('shelf_small', 7, 0, 0));
  assert.ok(g.place('shelf_small', 6, 0, 0));
  assert.equal(g.canPlace('shelf_large', 6, 1, 0), false, 'would wall in the corner shelf');
  assert.ok(g.canPlace('shelf_large', 6, 3, 0));
});

test('customers buy bears at fair prices and pay at a staffed register', () => {
  const g = new Game(null, { random: seeded(7) });
  g.s.cash = 5000;
  g.s.reputation = 80;
  g.place('shelf_small', 5, 2, 0);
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
  g.place('shelf_small', 5, 2, 0);
  const f = g.s.furniture[0];
  g.s.inventory.bears.white = 4;
  g.fillShelf(f.id, 'white');
  g.setPrice(f.id, 'white', 500);
  runMinutes(g, 6 * 60);
  assert.equal(g.s.dayStats.sales, 0);
  assert.equal(f.slots.filter(Boolean).length, 4);
});

test('without a cashier the player has to serve customers', () => {
  const g = new Game(null, { random: seeded(11) });
  g.s.reputation = 100;
  g.place('shelf_small', 5, 2, 0);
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

test('expanding makes the store wider and save/load round-trips', () => {
  const g = new Game(null, { random: seeded() });
  g.s.cash = 10000;
  const w = g.s.width;
  assert.ok(g.expand());
  assert.equal(g.s.width, w + 2);
  const copy = new Game(JSON.parse(g.serialize()));
  assert.equal(copy.s.width, w + 2);
  assert.equal(copy.s.cash, g.s.cash);
});

test('stockers unpack deliveries and refill shelves', () => {
  const g = new Game(null, { random: seeded(2) });
  g.place('shelf_small', 5, 2, 0);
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
  const c = { id: 1, x: 6.5, z: 1.5, state: 'queue', path: [{ x: 9, z: 9 }], carrying: 'white' };
  g.rt.customers.push(c);
  g.rt.queue.push(c);
  g.place('shelf_small', 5, 3, 0);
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
  const f = g.place('shelf_small', 5, 1, 0);
  g.s.inventory.bears.white = 4;
  g.fillShelf(f.id, 'white');
  assert.equal(g.moveFurniture(f.id, g.layout.door.x, g.layout.door.z, 0), false);
  assert.ok(g.moveFurniture(f.id, 6, 2, 1));
  assert.deepEqual([f.x, f.z, f.rot], [6, 2, 1]);
  assert.equal(f.slots.filter(Boolean).length, 4);
});
