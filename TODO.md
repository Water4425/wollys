# Wolly Store: what's left (status 2026-12-07)

## Done (on `main` at github.com/Water4425/wollys)
- Alpha game (tag `v0.1.0-alpha`) and `run.sh` (build/run/dev/test).
- Plain login page; invite-only accounts with an Administrator who creates 1-hour, single-use invite
  links and can view and delete users (`backend/.../admin/`, `ui/AdminPanel.jsx`).
- Shoplifting and the security guard.
- More gameplay: daily events, marketing, special orders, litter and the cleaner, bank loans, goals.
  Retuned with `frontend/scripts/economy-sim.mjs`.
- Russian translation and a 3-way language picker (EN/NL/RU).

## Later
1. **TOTP**: the enable flow in the account menu. Encrypt the TOTP secret first (see the README).
2. **Bundle size**: split the ~1 MB three.js chunk with `manualChunks` in `vite.config.js`.
3. **Ideas**: seasonal events (Christmas rush), staff skills/levels, customer reviews,
   a second floor, more furniture (checkout lane, window display).
4. **Hosting**: if the game is put on the internet (e.g. via Cloudflare Tunnel), set
   `server.servlet.session.cookie.secure=true`, `server.forward-headers-strategy=framework`
   and `server.address=127.0.0.1`, and a strong `WOLLY_ADMIN_PASSWORD`.
5. `backend/package-lock.json` is a stray file (npm was run in `backend/`); it can be deleted.
