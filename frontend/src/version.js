// Which build of the game this page runs, and the "this page must reload" signal.

/* global __WOLLY_BUILD__ */
export const BUILD = typeof __WOLLY_BUILD__ !== 'undefined' ? __WOLLY_BUILD__ : 'dev';

const EVENT = 'wolly-outdated';

/**
 * This page may not go on: show the reload screen. reason: 'version' (the server has another version
 * of the game) or 'reset' (an administrator reset this player's progress).
 */
export function markOutdated(reason = 'version') {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: reason }));
}

export function onOutdated(fn) {
  const h = (e) => fn(e.detail ?? 'version');
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}
