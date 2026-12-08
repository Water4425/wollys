// Which build of the game this page runs, and the "a new version is out" signal.

/* global __WOLLY_BUILD__ */
export const BUILD = typeof __WOLLY_BUILD__ !== 'undefined' ? __WOLLY_BUILD__ : 'dev';

const EVENT = 'wolly-outdated';

/** Something found out that the server has another version of the game: show the reload screen. */
export function markOutdated() {
  window.dispatchEvent(new Event(EVENT));
}

export function onOutdated(fn) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
