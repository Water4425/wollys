# Wolly Store

A small 3D shop tycoon game: run your own Wolly bear store. Order bears and shelves at the
computer in your home, unpack the deliveries, stock the shelves, set prices, serve customers at
the register, hire staff and expand. Every Sunday evening the rent, electricity and wages are due.

Beyond buying and selling there is more to manage:

- **Daily events**: a colour that is trending, a supplier sale, a rainy day, a tour bus, payday.
- **Marketing**: flyers, newspaper and radio ads bring more customers for a few days.
- **Special orders**: customers ask for a batch of bears by a deadline and pay a premium.
- **Shoplifting and litter**: hire a security guard and a cleaner, or deal with it yourself.
- **Bank loans** with weekly interest, and **goals** that pay cash rewards.

The game is in English, Dutch and Russian (picker in the top bar).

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
./run.sh --adduser --username=john --password='Cool-password-1' --administrator=true
```

The script checks for Java 25, Maven and Node.js, installs the frontend packages the first
time, and stops both servers on Ctrl+C in dev mode. The sections below do the same steps by hand.

On the very first start, look in the output for the **Administrator** password (or set
`WOLLY_ADMIN_PASSWORD` beforehand); see [Accounts and invites](#accounts-and-invites).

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

`WOLLY_API=http://localhost:8091 npm run dev` points the dev server at a backend on another port.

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

## Accounts and invites

There is no open sign-up. One account, **Administrator**, manages who gets in.

**The Administrator password.** The account is created on the first start:

- With `WOLLY_ADMIN_PASSWORD` set, that is the password. It is applied again at every start, so
  setting it and restarting also resets a forgotten password. It must meet the normal password
  rules: at least 10 characters, a capital letter, a number and a special character.
- Without it, a random password is generated once and printed in the server log:

  ```text
  Created the Administrator account. Log in with:
    username: Administrator
    password: …
  ```

  ```sh
  WOLLY_ADMIN_PASSWORD='Choose-a-strong-1!' ./run.sh
  ```

**Inviting someone.** Log in as Administrator, open the account menu (top right) and choose
**Administration**. Under *Invite links*, **Create invite link** gives a link like
`https://your-host/?invite=…`; copy it right away, it is shown only once. The link:

- works for **one** account: once someone has registered with it, it stops working;
- **expires after 1 hour** if nobody uses it;
- can be **revoked** before it is used.

Only a SHA-256 hash of each invite token is stored in the database. The person who opens the link
sees a registration form; everyone else sees only the login form.

**Adding accounts from the command line.** Without an invite, and also while the server runs:

```sh
./run.sh --adduser --username=john --password='Cool-password-1'                       # a player
./run.sh --adduser --username=john --password='Cool-password-1' --administrator=true  # an administrator
```

The password must meet the same rules as everywhere else. Administrators made this way can do
everything the Administrator can, and they can be deleted (by another administrator).

**Remember me.** Ticking *Remember me* on the login page keeps you logged in for 30 days, also
across server restarts (a separate `WOLLYREMEMBER` cookie whose token is stored hashed in the
database). Without it, a login lasts until the browser closes or 12 idle hours. Logging out or
deleting the user ends it.

**Managing users.** The same window lists every user with their creation date and last save.
**Delete** removes the account and its saved store; if that person is logged in, they are logged
out at their next request. The built-in Administrator account cannot be deleted, and nobody can
delete their own account.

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
expansion costs, and so on) are in `frontend/src/game/catalog.js`.
Events, ads, special orders, litter, loans and goals each have their own block there
(`DAILY_EVENTS`, `MARKETING`, `SPECIAL_ORDERS`, `LITTER`, `LOANS`, `GOALS`).
`frontend/scripts/economy-sim.mjs` plays six weeks with a simple strategy and prints the weekly
numbers: `cd frontend && node scripts/economy-sim.mjs "$PWD" [normal|cashier]`.
Shoplifting is tuned with `THEFT` there: the chance a customer is a thief (higher in bigger
stores), how many bears they grab, and how often a security guard catches them. As tuned, a player who keeps
four colours in stock makes roughly €100–350 profit in week 1 and €400–1,800 a week after that,
plus goal rewards.
Weekly fixed costs are about €660 before staff, and the first expansion costs €2,500.
