// Player settings kept in this browser (not part of the saved game).

import { useSyncExternalStore } from 'react';

const NATURAL_WALK = 'wolly.naturalWalk';
const listeners = new Set();

/** Natural walking: people walk straight across open floor and turn smoothly, instead of along the grid. */
export function getNaturalWalk() {
  try {
    return localStorage.getItem(NATURAL_WALK) === '1';
  } catch {
    return false;
  }
}

export function setNaturalWalk(on) {
  try {
    localStorage.setItem(NATURAL_WALK, on ? '1' : '0');
  } catch {
    // private mode: it lasts until the page closes
  }
  for (const fn of listeners) fn();
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useNaturalWalk() {
  return useSyncExternalStore(subscribe, getNaturalWalk);
}
