// Economy check: simulates a sensible player for 6 weeks and prints weekly results.
// Usage (from frontend/): node scripts/economy-sim.mjs "$PWD" [normal|cashier]
// A simple "sensible player": keeps shelves stocked at fair prices, buys more shelves when rich.
const root = process.argv[2];
const { Game } = await import(root + '/src/game/engine.js');
const C = await import(root + '/src/game/catalog.js');
function seeded(seed) { return () => (seed = (seed * 16807) % 2147483647, (seed - 1) / 2147483646); }
const strategy = process.argv[3] ?? 'normal';
const weeks = 6;
for (const seed of [1, 2, 3]) {
  const g = new Game(null, { random: seeded(seed) });
  const spots = [[5,19],[3,19],[6,21],[3,21],[5,21],[7,19],[2,18],[4,18]]; // on the starting store (z 18..23)
  let placed = 0;
  const out = [];
  const servePlayer = strategy !== 'cashier';
  if (strategy === 'cashier') g.hire('cashier');
  while (g.s.day <= weeks * 7 && !g.s.gameOver) {
    // morning: buy stock + place
    for (const t of ['shelf_small']) while (g.s.inventory.furniture[t] > 0 && placed < spots.length) {
      const [x, z] = spots[placed++]; if (!g.place(t, x, z, 0)) break;
    }
    const slots = g.s.furniture.reduce((n, f) => n + f.slots.length, 0);
    const want = Math.max(0, slots * 2 - Object.values(g.s.inventory.bears).reduce((a, b) => a + b, 0) - g.bearsOnDisplay());
    if (want > 0) {
      for (const [k, share] of [['white', 0.5], ['pink', 0.15], ['blue', 0.15], ['brown', 0.2]]) {
        const n = Math.round(want * share / 6) * 6; if (n >= 6) g.orderBears(k, n >= 24 ? 24 : n >= 12 ? 12 : 6);
      }
    }
    if (g.s.cash > 800 && placed < spots.length && g.s.furniture.length + g.s.inventory.furniture.shelf_small < placed + 1) g.orderFurniture('shelf_small');
    let lastHour = -1;
    const R = seeded(seed * 99);
    while (g.isOpen) {
      g.tick(0.25);
      const hour = Math.floor(g.s.minute / 60);
      if (hour !== lastHour) { // the player checks the shelves once an hour
        lastHour = hour;
        g.unpackAll();
        if (hour % 3 === 0) for (const l of [...g.s.litter]) g.cleanLitter(l.id); // tidies up now and then
        for (const f of g.s.furniture) for (const k of ['white','pink','blue','brown']) g.fillShelf(f.id, k);
      }
      if (servePlayer && g.customerWaiting() && R() < 0.05) g.serveCustomer(); // ~5 s to notice
    }
    const s = g.s.summary;
    if (s.week) out.push(`w${s.week.week}: stolen ${s.week.stats.stolen} (€${s.week.stats.stolenValue}) cust ${s.week.stats.customers} sold ${s.week.stats.sales} rev ${s.week.stats.revenue} costs ${s.week.costs.total} profit ${s.week.profit} cash ${g.s.cash} rep ${g.s.reputation.toFixed(0)} shelves ${g.s.furniture.length}`);
    g.startNextDay();
  }
  console.log(`seed ${seed}${g.s.gameOver ? ' BANKRUPT' : ''}\n  ` + out.join('\n  '));
}
