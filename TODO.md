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
1. **Bundle size**: done for updates (three.js has its own cached file); the first load is still
   ~340 kB gzipped. Dropping unused drei helpers could trim it further.
2. **Ideas**: seasonal events (Christmas rush), staff skills/levels, customer reviews,
   a second floor, more furniture (checkout lane, window display).
3. **More stores in more streets**: the current store is your starter. Later you can buy plots in
   other streets: bigger and more expensive plots, with room to build more parking. The new areas
   are expensive.
4. **Homes with people living in them**: houses around the lot where NPCs live; they go out (to
   shops, yours or a rival's) and come back home.
