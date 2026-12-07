// All tunable game numbers live here.

/** 1 in-game hour = 30 real seconds, so 2 game minutes pass per real second. */
export const GAME_MINUTES_PER_SECOND = 2;
export const DAY_START = 8 * 60; // the store opens at 08:00
export const DAY_END = 20 * 60; // and closes at 20:00; the night is skipped instantly
export const LAST_ENTRY = 19 * 60 + 30; // no new customers after 19:30
export const DAYS_PER_WEEK = 7;

export const START_CASH = 1500;
export const START_REPUTATION = 30;
export const BANKRUPT_LIMIT = -1000; // below this after the weekly bills: game over
export const DELIVERY_MINUTES = 60; // packages arrive one game hour after ordering

/**
 * The lot is LOT_W × LOT_D cells, split into PLOT × PLOT plots of land. The street is in front
 * (z = LOT_D). The starting store is the front-left STORE_START_W × STORE_START_D cells with your
 * home right behind it. Every other plot can be bought; one that does not touch the store yet is
 * bought together with the plots that connect it.
 */
export const LOT_W = 40;
export const LOT_D = 24;
export const PLOT = 2;
export const STORE_START_W = 8;
export const STORE_START_D = 6;
/** The store's back edge at the start; the home is behind it (z < STORE_Z0). */
export const STORE_Z0 = LOT_D - STORE_START_D;
/** The cells kept for the home: x < HOME_W, STORE_Z0 - HOME_D <= z < STORE_Z0. */
export const HOME_W = 6;
export const HOME_D = 4;
export const DOOR_X = 3;
/** Land price: base + step × plots bought so far. */
export const LAND = { base: 700, step: 120 };

/**
 * The plushies: Wolly bears and rabbits, in colours. The white bear is the real, original Wolly: the
 * most wanted and the most valuable. (The keys are called colours throughout the code.)
 * cost = wholesale price, suggested = a fair shelf price, demand = share of customers who want it.
 */
export const BEAR_COLORS = {
  white: { hex: '#f6f3ec', cost: 14, suggested: 24, demand: 0.2296, original: true },
  pink: { hex: '#f2a6c2', cost: 9, suggested: 16, demand: 0.082 },
  blue: { hex: '#8db7ea', cost: 9, suggested: 16, demand: 0.0738 },
  brown: { hex: '#99683f', cost: 8, suggested: 14, demand: 0.0738 },
  yellow: { hex: '#f2d266', cost: 9, suggested: 15, demand: 0.0574 },
  mint: { hex: '#9cdec1', cost: 9, suggested: 16, demand: 0.0492 },
  purple: { hex: '#b39ae5', cost: 10, suggested: 17, demand: 0.0492 },
  black: { hex: '#3b3b42', cost: 11, suggested: 18, demand: 0.0328 },
  red: { hex: '#e05a5a', cost: 9, suggested: 16, demand: 0.0492 },
  orange: { hex: '#f29b4c', cost: 9, suggested: 15, demand: 0.041 },
  green: { hex: '#6fbf73', cost: 9, suggested: 15, demand: 0.041 },
  grey: { hex: '#a9a9b2', cost: 8, suggested: 14, demand: 0.041 },
  // rabbit plushies (shape 'rabbit'); keys start with rabbit_
  rabbit_white: { hex: '#f7f4ef', cost: 11, suggested: 19, demand: 0.05, kind: 'rabbit' },
  rabbit_pink: { hex: '#f5b8cf', cost: 10, suggested: 17, demand: 0.04, kind: 'rabbit' },
  rabbit_brown: { hex: '#b08260', cost: 10, suggested: 17, demand: 0.03, kind: 'rabbit' },
  rabbit_grey: { hex: '#b9b9c2', cost: 10, suggested: 17, demand: 0.03, kind: 'rabbit' },
  rabbit_lilac: { hex: '#c7b3ec', cost: 11, suggested: 18, demand: 0.03, kind: 'rabbit' },
};
export const BEAR_KEYS = Object.keys(BEAR_COLORS);
/** 'bear' or 'rabbit'. */
export const plushKind = (key) => BEAR_COLORS[key]?.kind ?? 'bear';
export const PLUSH_KINDS = ['bear', 'rabbit'];

/** Bears are ordered per box; bigger boxes are cheaper per bear. */
export const BEAR_BOXES = [
  { qty: 6, discount: 0 },
  { qty: 12, discount: 0.05 },
  { qty: 24, discount: 0.1 },
];

/**
 * Furniture. w x d is the footprint in grid cells (before rotation).
 * power = weekly electricity in euro, appeal = extra customers (fraction).
 */
export const FURNITURE = {
  shelf_small: { price: 120, w: 1, d: 1, slots: 4, power: 4, appeal: 0 },
  shelf_large: { price: 280, w: 2, d: 1, slots: 10, power: 7, appeal: 0 },
  // displayOnly: bears on show; customers (and shoplifters) never take them, but they draw people in
  table: { price: 220, w: 2, d: 2, slots: 6, power: 3, appeal: 0.05, displayOnly: true },
  plant: { price: 35, w: 1, d: 1, slots: 0, power: 0, appeal: 0.03 },
  // a security gate: a shoplifter who walks past it sets off the alarm
  // walkThrough: people walk through it, so it can stand in the doorway
  checkpoint: { price: 400, w: 1, d: 1, slots: 0, power: 6, appeal: 0, walkThrough: true },
  baskets: { price: 150, w: 1, d: 1, slots: 0, power: 0, appeal: 0 },
  // an extra cash register; a cashier must be assigned to it. Customers queue in front of it.
  register: { price: 900, w: 1, d: 1, slots: 0, power: 5, appeal: 0, register: true },
};

/** Selling stock (stockroom bears and furniture, or a placed piece) pays back this share. */
export const SELL_BACK = 0.5;

/** Customers stop in a security gate for this long (game minutes) while it scans them. */
export const SCAN_MINUTES = 0.5;
export const FURNITURE_KEYS = Object.keys(FURNITURE);
export const MAX_APPEAL = 0.25;

/**
 * Staff (at most `max` per role). Employees get better with experience: SKILL.levels are the game
 * minutes on the job for level 2, 3, 4, 5. Each level makes them `speed` faster (walking, working,
 * serving) and a guard `catch` likelier to catch a thief.
 */
export const SKILL = { levels: [540, 1620, 3780, 7560], speed: 0.12, catch: 0.04, sight: 0.25 };

export const EMPLOYEES = {
  cashier: { wage: 420, hireFee: 50, max: 100 },
  stocker: { wage: 360, hireFee: 50, max: 100 },
  guard: { wage: 320, hireFee: 50, max: 100 },
  cleaner: { wage: 240, hireFee: 50, max: 100 },
};

/**
 * Shoplifting. Each customer is a thief with chance base + perPlot × plots of land bought.
 * A thief grabs 1..maxBears bears from a shelf and heads for the door without paying.
 * The security guard walks around the store and catches a thief they come within guardSight
 * metres of, with chance guardCatch. A thief who walks within checkpointRange of a checkpoint
 * sets off the alarm: with a guard on duty they are always caught; without one, they drop
 * the bears with chance alarmDrop. Caught or dropped bears go back to the stockroom.
 */
/**
 * Shopping baskets: a stand of them must be within `range` of the door. A customer who walks in
 * takes one with chance `take` and then wants 1–5 bears (`counts[i]`: chance of wanting i + 1).
 * Without a basket a customer buys one bear.
 */
export const BASKETS = { range: 3, take: 0.85, max: 5, counts: [0.25, 0.25, 0.2, 0.17, 0.13] };

/**
 * Rival bear stores (computer players). From day `firstDay` one may come each morning (`chancePerDay`,
 * at most `max`); it takes `buildHours` to build. An open rival takes `share` of your customers,
 * `sharePerPlot` more for every extra plot (at most `maxShare`), and buys a plot with `growChance`
 * a morning.
 */
export const RIVALS = {
  firstDay: 5, chancePerDay: 0.2, max: 2, buildHours: 5,
  share: 0.07, sharePerPlot: 0.015, maxShare: 0.15, growChance: 0.15,
  names: ['Fluffy Mart', 'Teddy Town', 'Bear Bazaar', 'Cuddle Corner', 'Plush Palace', 'Grizzly Goods'],
  colors: ['#3f7fbf', '#7a4fb0', '#2f9e6e', '#d1782a', '#b23a48', '#4a5560'],
};

/** The missile launcher: bought once, then each launch costs `launchCost`. Times are game minutes. */
export const HIMARS = {
  launcherPrice: 25000, launchCost: 10000, rockets: 3, flightMinutes: 5, blastMinutes: 5, reputation: 4,
};

/**
 * The prison: built next to the lot with `firstCells` cells, more cost `cellPrice` (at most
 * `maxCells`). A guard who catches a shoplifter takes them there when a cell is free. Cell levels
 * 1–5 (better beds and security; `upgrade[i]` is the price of level i + 2) make escape less likely:
 * `escapePerHour[level - 1]`. An escape breaks the door or the window (repair costs below); a cell
 * with broken bars holds nobody. A guard on duty catches an escapee with chance `recatch` (+ skill).
 * Every prisoner costs `foodPerDay`.
 */
export const PRISON = {
  buildPrice: 8000, firstCells: 2, cellPrice: 1500, maxCells: 20,
  upgrade: [1000, 2000, 3500, 5000], maxLevel: 5,
  escapePerHour: [0.05, 0.03, 0.015, 0.007, 0.002],
  repairDoor: 400, repairWindow: 250, recatch: 0.5, foodPerDay: 8,
};

/**
 * Space rockets, from a launch pad behind the prison: a prisoner goes up and is never seen again.
 * Every one sent up makes shoplifters `deterrent` less likely (down to `minTheft` of the usual).
 */
export const SPACE = { padPrice: 10000, launchCost: 20000, deterrent: 0.03, minTheft: 0.5, flightMinutes: 7 };

export const THEFT = {
  base: 0.05,
  perPlot: 0.005,
  maxBears: 2,
  guardSight: 2.5,
  guardCatch: 0.75,
  checkpointRange: 1.3,
  alarmDrop: 0.4,
};
export const EMPLOYEE_NAMES = [
  'Sanne', 'Daan', 'Fleur', 'Jesse', 'Noor', 'Bram', 'Lotte', 'Thijs', 'Eva', 'Ruben', 'Iris', 'Milan', 'Femke', 'Lars',
];

/**
 * Something special happens on most mornings (never on day 1). `chance` is per day; at most one event.
 * trend: one colour is in fashion (demand ×demandMul). sale: the supplier sells one colour cheaper.
 * rain / tourists: fewer / more customers. payday: customers bring more money.
 */
export const DAILY_EVENTS = {
  trend: { chance: 0.2, demandMul: 3 },
  sale: { chance: 0.15, discount: 0.25 },
  rain: { chance: 0.12, customers: 0.6 },
  tourists: { chance: 0.1, customers: 1.6 },
  payday: { chance: 0.1, budget: 1.25 },
};

/** Advertising: more customers (`boost` = +30% etc.) for `days` days, starting today. */
export const MARKETING = {
  flyers: { price: 120, days: 3, boost: 0.3 },
  newspaper: { price: 260, days: 4, boost: 0.45 },
  radio: { price: 480, days: 5, boost: 0.6 },
};

/**
 * Special customer orders: "10 purple bears by Friday". Offered some mornings, open for `offerDays`.
 * Deliver from the stockroom before the due day for qty × fair price × premium. Failing costs reputation.
 */
export const SPECIAL_ORDERS = {
  chance: 0.45, maxOpen: 3, sizes: [6, 10, 15], premium: 1.35, minDays: 3, maxDays: 5, offerDays: 2, failReputation: 4,
};

/**
 * Customers sometimes drop litter on their way out. Every piece costs a share of new customers
 * (up to maxPenalty) and some of the reputation a sale earns. Click it to clean, or hire a cleaner.
 */
export const LITTER = { chance: 0.08, max: 25, customerPenalty: 0.02, maxPenalty: 0.3, repPerPiece: 0.01, repMaxPieces: 8 };

/** Bank loans: borrow in these steps up to `max`; interest is charged with the weekly bills. */
export const LOANS = { amounts: [1000, 3000], max: 6000, weeklyRate: 0.04 };

/** Goals with a cash reward, checked as you play. */
export const GOALS = [
  { id: 'sales25', kind: 'sales', target: 25, reward: 100 },
  { id: 'rep60', kind: 'reputation', target: 60, reward: 150 },
  { id: 'order1', kind: 'orders', target: 1, reward: 100 },
  { id: 'team3', kind: 'staff', target: 3, reward: 150 },
  { id: 'catch5', kind: 'caught', target: 5, reward: 150 },
  { id: 'sales250', kind: 'sales', target: 250, reward: 300 },
  { id: 'land1', kind: 'land', target: 1, reward: 300 },
  { id: 'orders5', kind: 'orders', target: 5, reward: 300 },
  { id: 'weekProfit1000', kind: 'weekProfit', target: 1000, reward: 400 },
  { id: 'rep90', kind: 'reputation', target: 90, reward: 400 },
  { id: 'sales1000', kind: 'sales', target: 1000, reward: 800 },
  { id: 'land12', kind: 'land', target: 12, reward: 1500 },
];


/** Weekly fixed costs. */
export const COSTS = {
  rentBase: 450,
  rentPerPlot: 65, // per plot of land bought
  electricityBase: 40,
  electricityPerTile: 3,
  electricityPerEmployee: 10,
};

/** Relative number of customers per opening hour, 08:00 .. 19:00. */
export const HOUR_CURVE = [0.4, 0.6, 0.8, 0.9, 1.1, 1.0, 0.9, 1.0, 1.1, 1.2, 0.9, 0.6];
export const PEAK_CUSTOMERS_PER_HOUR = 4;
export const QUEUE_PATIENCE = 40; // game minutes a customer waits at the register
export const WALK_SPEED = 1.2; // metres per game minute

/**
 * Parking spaces along the curb in front of the lot, bought in the computer (`price` each, at most
 * `max`). Each space brings `boost` more customers; while a space is free a customer comes by car
 * with chance `carShare`. Passing traffic: about `trafficPerHour` cars an hour. Speeds in metres
 * per game minute.
 */
export const PARKING = { price: 600, max: 8, boost: 0.04, carShare: 0.4, trafficPerHour: 25, carSpeed: 7 };

/**
 * If you have real 3D meshes for the bears, put a .glb in frontend/public/models/
 * and set its path here (for example '/models/wolly.glb'). The model is tinted per color,
 * so make it white/neutral, about 1 unit tall, facing +Z, standing on y = 0.
 */
export const BEAR_MODEL_URL = null;
