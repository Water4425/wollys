// Small fetch wrapper. Errors come back from the server as {error: CODE}; we throw ApiError(CODE).

export class ApiError extends Error {
  constructor(code, status, details = []) {
    super(code);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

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
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('NETWORK', 0);
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error ?? 'UNKNOWN', res.status, data?.details ?? []);
  return data;
}

export const api = {
  policy: () => request('GET', '/api/auth/policy'),
  me: () => request('GET', '/api/auth/me'),
  login: (username, password, totpCode, rememberMe) =>
    request('POST', '/api/auth/login', { username, password, totpCode, rememberMe }),
  register: (username, password, invite) => request('POST', '/api/auth/register', { username, password, invite }),
  checkInvite: (token) => request('GET', `/api/auth/invite/${encodeURIComponent(token)}`),
  logout: () => request('POST', '/api/auth/logout', {}),
  totpSetup: () => request('POST', '/api/auth/totp/setup', {}),
  loadGame: () => request('GET', '/api/game/save'),
  saveGame: (json, keepalive = false) => request('PUT', '/api/game/save', json, { raw: true, keepalive }),
  deleteGame: () => request('DELETE', '/api/game/save'),

  // Administrator only
  createInvite: () => request('POST', '/api/admin/invites', {}),
  listInvites: () => request('GET', '/api/admin/invites'),
  revokeInvite: (id) => request('DELETE', `/api/admin/invites/${id}`),
  listUsers: () => request('GET', '/api/admin/users'),
  deleteUser: (id) => request('DELETE', `/api/admin/users/${id}`),
};
