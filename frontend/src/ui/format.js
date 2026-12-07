import { DAY_END } from '../game/catalog.js';

export function clock(minute) {
  const m = Math.floor(minute) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** When a package arrives, relative to today: a time today, or null for tomorrow morning. */
export function arrivalTime(game, pkg) {
  const m = pkg.arrivesAt - (game.s.day - 1) * 1440;
  return m >= DAY_END ? null : clock(m);
}
