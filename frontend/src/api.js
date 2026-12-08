// Small fetch wrapper. Errors come back from the server as {error: CODE}; we throw ApiError(CODE).

import { BUILD, markOutdated } from './version.js';

export class ApiError extends Error {
  constructor(code, status, details = []) {
    super(code);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

// When this page loaded its game (server time): the server refuses saves from before an
// administrator reset this player's progress.
let loadedAt = '0';

async function request(method, path, body, { raw = false, keepalive = false } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      keepalive,
      headers: {
        // required by the server on every state-changing request (CSRF guard)
        'X-Wolly': '1',
        // which version of the game this page runs: the server refuses saves from another one
        'X-Wolly-Build': BUILD,
        'X-Wolly-Loaded-At': loadedAt,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('NETWORK', 0);
  }
  const loaded = res.headers.get('X-Wolly-Loaded-At');
  if (loaded) loadedAt = loaded;
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (data?.error === 'OUTDATED') markOutdated();
    if (data?.error === 'RESET') markOutdated('reset');
    throw new ApiError(data?.error ?? 'UNKNOWN', res.status, data?.details ?? []);
  }
  return data;
}

export const api = {
  policy: () => request('GET', '/api/auth/policy'),
  version: () => request('GET', '/api/auth/version'),
  me: () => request('GET', '/api/auth/me'),
  login: (username, password, rememberMe) => request('POST', '/api/auth/login', { username, password, rememberMe }),
  register: (username, password, invite) => request('POST', '/api/auth/register', { username, password, invite }),
  checkInvite: (token) => request('GET', `/api/auth/invite/${encodeURIComponent(token)}`),
  logout: () => request('POST', '/api/auth/logout', {}),
  loadGame: () => request('GET', '/api/game/save'),
  saveGame: (json, keepalive = false) => request('PUT', '/api/game/save', json, { raw: true, keepalive }),
  deleteGame: () => request('DELETE', '/api/game/save'),

  // Administrator only
  createInvite: () => request('POST', '/api/admin/invites', {}),
  listInvites: () => request('GET', '/api/admin/invites'),
  revokeInvite: (id) => request('DELETE', `/api/admin/invites/${id}`),
  clearInviteHistory: () => request('DELETE', '/api/admin/invites'),
  listUsers: () => request('GET', '/api/admin/users'),
  deleteUser: (id) => request('DELETE', `/api/admin/users/${id}`),
  resetProgress: (id) => request('DELETE', `/api/admin/users/${id}/save`),
  renameUser: (id, username) => request('PUT', `/api/admin/users/${id}/username`, { username }),
  setUserPassword: (id, password) => request('PUT', `/api/admin/users/${id}/password`, { password }),
};
