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

export const START_WIDTH = 8;
export const DEPTH = 6;
export const DOOR_X = 3;

/**
 * Wolly bears. The white one is the real, original Wolly: the most wanted and the most valuable.
 * cost = wholesale price, suggested = a fair shelf price, demand = share of customers who want it.
 */
export const BEAR_COLORS = {
  white: { hex: '#f6f3ec', cost: 14, suggested: 24, demand: 0.34, original: true },
  pink: { hex: '#f2a6c2', cost: 9, suggested: 16, demand: 0.13 },
  blue: { hex: '#8db7ea', cost: 9, suggested: 16, demand: 0.12 },
  brown: { hex: '#99683f', cost: 8, suggested: 14, demand: 0.12 },
  yellow: { hex: '#f2d266', cost: 9, suggested: 15, demand: 0.09 },
  mint: { hex: '#9cdec1', cost: 9, suggested: 16, demand: 0.08 },
  purple: { hex: '#b39ae5', cost: 10, suggested: 17, demand: 0.07 },
  black: { hex: '#3b3b42', cost: 11, suggested: 18, demand: 0.05 },
};
export const BEAR_KEYS = Object.keys(BEAR_COLORS);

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
  table: { price: 220, w: 2, d: 2, slots: 6, power: 3, appeal: 0.05 },
  plant: { price: 35, w: 1, d: 1, slots: 0, power: 0, appeal: 0.03 },
};
export const FURNITURE_KEYS = Object.keys(FURNITURE);
export const MAX_APPEAL = 0.25;

export const EMPLOYEES = {
  cashier: { wage: 420, hireFee: 50, max: 1 },
  stocker: { wage: 360, hireFee: 50, max: 2 },
  guard: { wage: 320, hireFee: 50, max: 1 },
  cleaner: { wage: 240, hireFee: 50, max: 1 },
};

/**
 * Shoplifting. Each customer is a thief with chance base + perExpansion × expansions.
 * A thief grabs 1..maxBears bears from a shelf and heads for the door without paying.
 * A security guard catches them at the door with chance guardCatch; the bears go back to the stockroom.
 */
export const THEFT = {
  base: 0.05,
  perExpansion: 0.015,
  maxBears: 2,
  guardCatch: 0.9,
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
  { id: 'expand1', kind: 'expansions', target: 1, reward: 300 },
  { id: 'orders5', kind: 'orders', target: 5, reward: 300 },
  { id: 'weekProfit1000', kind: 'weekProfit', target: 1000, reward: 400 },
  { id: 'rep90', kind: 'reputation', target: 90, reward: 400 },
  { id: 'sales1000', kind: 'sales', target: 1000, reward: 800 },
  { id: 'expand4', kind: 'expansions', target: 4, reward: 1500 },
];

/** Each expansion adds two columns to the store. */
export const EXPANSIONS = [2500, 4000, 6000, 8500];
export const EXPANSION_WIDTH = 2;

/** Weekly fixed costs. */
export const COSTS = {
  rentBase: 450,
  rentPerExpansion: 200,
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
 * If you have real 3D meshes for the bears, put a .glb in frontend/public/models/
 * and set its path here (for example '/models/wolly.glb'). The model is tinted per color,
 * so make it white/neutral, about 1 unit tall, facing +Z, standing on y = 0.
 */
export const BEAR_MODEL_URL = null;
