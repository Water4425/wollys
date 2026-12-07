# Wolly Store

A small 3D shop tycoon game: run your own Wolly bear store. Order bears and shelves at the
computer in your home, unpack the deliveries, stock the shelves, set prices, serve customers at
the register, hire staff and expand. Every Sunday evening the rent, electricity and wages are due.

- `frontend/`: React 19 + react-three-fiber (three.js), built with Vite. The whole simulation is in
  `src/game/engine.js` (plain JavaScript, unit tested); every tunable number is in `src/game/catalog.js`.
- `backend/`: Spring Boot 4 on Java 25 with an H2 database. It handles accounts (bcrypt, password
  rules, login rate limit, optional TOTP) and stores one save game per user as JSON.

## Requirements

- Java 25 and Maven 3.9+
- Node.js 20.19+ (or 22.12+) and npm

## Quick start

```sh
./run.sh              # build everything and start the game on http://localhost:8080
./run.sh --no-build   # start again without rebuilding
./run.sh dev          # backend + Vite dev server with hot reload on http://localhost:5173
./run.sh test         # run all tests
```

The script checks for Java 25, Maven and Node.js, installs the frontend packages the first
time, and stops both servers on Ctrl+C in dev mode. The sections below do the same steps by hand.

## Development

Run the backend and the Vite dev server side by side:

```sh
# terminal 1: API on http://localhost:8080
cd backend
mvn spring-boot:run

# terminal 2: frontend with hot reload on http://localhost:5173
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Vite forwards every `/api` request to port 8080.

Tests:

```sh
cd frontend && npm test     # game engine and password rules
cd backend && mvn test      # auth, password policy, TOTP
```

In development builds the game is available in the browser console as `window.wolly`.
Both development and production builds have a money cheat: `addMoney(1000)` (use a negative
number to take money away). It shows up in the ledger as “Cheat”.

## Building one jar

The frontend build writes straight into the backend's static resources, so one jar serves everything:

```sh
cd frontend && npm install && npm run build
cd ../backend && mvn package
java -jar target/wolly-store-0.1.0.jar
```

Then open http://localhost:8080.

## Where the data is stored

H2 keeps its database on disk in `~/.wolly-store/wolly.mv.db`, so accounts and saves survive
restarts no matter which directory you start the server from. To keep it somewhere else, set
`WOLLY_DATA_DIR`:

```sh
WOLLY_DATA_DIR=/var/lib/wolly java -jar target/wolly-store-0.1.0.jar
```

Back up that file to back up all accounts and saves. Tests use an in-memory database.

## Turning on two-factor login (TOTP) later

TOTP is implemented in the backend but switched off, and the account menu shows a greyed-out
“2FA coming soon” button. To turn it on:

1. Set `wolly.totp-enabled=true` in `backend/src/main/resources/application.properties`
   (or start with `--wolly.totp-enabled=true`). `wolly.totp-issuer` is the name shown in
   authenticator apps.
2. Build the enable flow in the account menu (`frontend/src/ui/TopBar.jsx`):
   `POST /api/auth/totp/setup` returns `{secret, otpauthUri}`, so show the URI as a QR code. Then
   `POST /api/auth/totp/enable` with `{code}` confirms it. `POST /api/auth/totp/disable` takes
   `{password, code}`. The login screen already asks for a code once the server answers `TOTP_REQUIRED`.
3. **The TOTP secret is stored unencrypted** in the `users` table. Anyone with a copy of the
   database file can generate codes. Before turning TOTP on for real users, encrypt the column
   (for example with a JPA `AttributeConverter` and a key from an environment variable) and
   protect the database file and its backups.

## HTTPS: secure session cookie

The session cookie (`WOLLYSESSION`) is `HttpOnly` and `SameSite=Strict`, but not `Secure`, so
that it also works on plain `http://localhost`. When you serve the game over HTTPS, set:

```properties
server.servlet.session.cookie.secure=true
```

If a reverse proxy terminates TLS, also set `server.forward-headers-strategy=framework` so Spring
sees the original scheme and client address (the login rate limiter uses the client address).

## Real bear meshes

The bears are built from spheres by default (`frontend/src/game/Bear.jsx`). To use a real model:

1. Put a `.glb` file in `frontend/public/models/`, for example `frontend/public/models/wolly.glb`.
   Make the model white or neutral grey (it is tinted per colour), about 1 unit tall, standing
   on y = 0 and facing +Z.
2. In `frontend/src/game/catalog.js`, set `export const BEAR_MODEL_URL = '/models/wolly.glb';`
3. Rebuild. While the model loads, the sphere bear is shown.

## Tuning the game

All game numbers (prices, wholesale costs, demand per colour, wages, rent, customers per hour,
expansion costs, and so on) are in `frontend/src/game/catalog.js`. As tuned, a player who keeps
four colours in stock makes roughly €350–550 profit in week 1 and €800–2,000 a week after that.
Weekly fixed costs are about €660 before staff, and the first expansion costs €2,500.
