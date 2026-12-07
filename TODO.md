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
1. **Bundle size**: split the ~1 MB three.js chunk with `manualChunks` in `vite.config.js`.
2. **Ideas**: seasonal events (Christmas rush), staff skills/levels, customer reviews,
   a second floor, more furniture (checkout lane, window display).
3. **Hosting**: if the game is put on the internet (e.g. via Cloudflare Tunnel), set
   `server.servlet.session.cookie.secure=true`, `server.forward-headers-strategy=framework`
   and `server.address=127.0.0.1`, and a strong `WOLLY_ADMIN_PASSWORD`.
4. `backend/package-lock.json` is a stray file (npm was run in `backend/`); it can be deleted.

## Later (asked for, not started)

- Remove the prison and the rockets (prison.js, PrisonPanel.jsx, the launch pad, the scene parts,
  texts, tests, the README section; old saves keep `prison`/`spacePad` fields, so drop them on load).
- Rivals still end up out of sight, even after 7ccd82b (rivals pick a spot 2 to 4 plots from your
  land). Check where they really spawn in a played save (big store, land bought, rivals already there),
  and maybe also point the camera at a new rival, or show a marker or arrow towards it.
- advanceTime() freezes the game for a long time on big skips. It runs every tick synchronously on
  the main thread (0.5 game minute per step, the full simulation each step). Reread that code; ideas:
  run it in chunks with a progress note (setTimeout / requestAnimationFrame between chunks), bigger
  steps or a lighter simulation while skipping, and no React updates until it is done.
- Fix: cash registers cannot be placed in some spots where they should fit. (The check wants the
  cell in front free for the queue, inside the store and reachable; one of those rules is probably
  too strict, for example next to a wall or with other rotations.)
- Doors that open and close:
  - store doors that open automatically when someone walks up;
  - a prison building door and a door on every cell, opened by the guard while escorting a
    prisoner in or out (to a cell, to the rocket) and shut again behind them.
- Cheats `viewItemIDList()` (list every item with its id) and `addItemToInventory(id)`.
- Self-scan checkout: costs more to place than a register and needs no cashier. Every now and then a
  customer needs security to take a look: a 10% chance, plus 10% for every Wolly in the purchase. While
  a guard is busy there, they are not watching for shoplifters.
