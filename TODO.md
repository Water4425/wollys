# Wolly Store: what's left (status 2026-12-07)

## Done
- **Backend** (`backend/`, Spring Boot 4.2, Java 25, H2): auth, bcrypt (cost 12), password rules, and TOTP, which is implemented but switched off with `wolly.totp-enabled=false`. Also a login rate limit, the `X-Wolly` CSRF header, and a game-save API. `mvn test` passes.
- **H2 storage** is on disk in `~/.wolly-store/` (or `$WOLLY_DATA_DIR`), whatever directory the server starts from. Saves survive a restart (checked).
- **Frontend**: `main.jsx`/`App.jsx`, `auth/AuthScreen.jsx`, `game/GameScreen.jsx`, `game/Scene.jsx`, `game/Bear.jsx`, and the UI in `src/ui/` (top bar + account menu, stockroom bar, banners, toasts, computer panel, shelf panel, day summary, game over, help), plus `styles.css`.
- **Engine fixes**: ordering while the day summary is open now says "store is closed". Customers walking to the queue or leaving get a new route when furniture is placed or moved. New `moveFurniture()` keeps the bears and prices, and there is an `addMoney(n)` cheat (`window.addMoney` in the browser).
- **Tuning** in `catalog.js`: lower margins, higher rent, electricity and wages, fewer customers per hour, smaller reputation steps. A simulated player makes about €350–550 in week 1 and €800–2,000 a week after that.
- **README.md**: development, building one jar, data folder, TOTP, secure cookie, bear meshes.
- `npm test` passes 13 tests. A headless play-test of the whole loop worked: register, place, order, deliver, unpack, stock, serve, day summary, weekly bills, save/reload, Dutch, new game, bankruptcy, move.

## To do
1. Commit. Nothing is committed yet. Decide whether this goes into this repo or into github.com/Water4425/wollys.
2. Play it yourself for a few weeks and adjust `catalog.js` to taste (the tuning was done with a simulated player).
3. Later: the TOTP enable flow in the account menu, and encrypting the TOTP secret first (see the README).
4. The `GameScreen` chunk is about 1 MB (three.js). Fine for now; split it with `manualChunks` if load time matters.
