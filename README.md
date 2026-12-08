# Wolly Store

A small 3D shop tycoon game: run your own Wolly bear store. Order bears and shelves at the
computer in your home, unpack the deliveries, stock the shelves, set prices, serve customers at
the register, hire staff and buy land to grow the store. Every Sunday evening the rent, electricity and wages are due.

Beyond buying and selling there is more to manage:

- **Daily events**: a colour that is trending, a supplier sale, a rainy day, a tour bus, payday.
- **Marketing**: flyers, newspaper and radio ads bring more customers for a few days.
- **Special orders**: customers ask for a batch of bears by a deadline and pay a premium.
- **Land**: the store stands on a big lot of 2 × 2 m plots. Click any grass on it (or a plot in the
  computer's Store tab) and confirm to buy it; land that does not touch the store comes with the
  plots that connect it. Hold Shift and drag over the grass to buy a whole area in one go. The
  store grows in any shape and the walls follow the land you own.
- **Shopping baskets**: a basket stand by the entrance. Most customers take a basket and then buy
  up to five bears instead of one.
- **Rival stores**: from day 5 computer players may build their own bear store on land you do not
  own (their owner walks in and builds it), take some of your customers and buy more land. A
  HIMARS rocket launcher (€25,000, €10,000 per salvo of five rockets) wipes a rival store off the
  lot, at a cost in reputation.
- **Weather**: on rainy days it really rains.
- **Cars and parking**: traffic drives along the street. Build parking spaces along the curb (in the
  computer's Store tab); some customers then come by car, park, shop and drive off, and every
  space brings a few more customers.
- **Display tables** are only for show: customers (and shoplifters) never take bears from them,
  but the bears on them draw people in.
- **Twelve Wolly colours and five rabbits**, each with one shelf price you choose (in the computer
  or on a shelf).
- **Extra cash registers** to place in the store, each with room for its own queue. Assign a cashier
  to each (in the Staff tab or by clicking the register); you serve any register without one.
- **Self-scan checkouts** (€2,400): no cashier needed. Now and then (a 10% chance plus 10% per bear
  bought) a guard has to check the purchase, and is not watching for shoplifters meanwhile; without
  a free guard you click the checkout to check it yourself.
- **Automatic doors** at the entrance and the staff door slide open when someone walks up.
- **Staff**: up to 100 per role. Employees get better with time on the job (five levels): they
  walk, work and serve faster, and guards see and catch more.
- **Selling stock**: the computer's Sell tab (and Sell on any placed furniture) pays back half of
  what it cost.
- **Shoplifting and litter**: a security guard walks around the store and catches the thieves they
  spot; a security checkpoint (it can stand right in the doorway) sets off an alarm, and the guard
  catches everyone who sets it off. Customers stop in the gate for a moment to be scanned. A
  cleaner picks up litter.
- **Bank loans** with weekly interest, and **goals** that pay cash rewards.

The game is in English, Dutch and Russian (picker in the top bar).

- `frontend/`: React 19 + react-three-fiber (three.js), built with Vite. The whole simulation is in
  `src/game/engine.js` (plain JavaScript, unit tested); every tunable number is in `src/game/catalog.js`.
- `backend/`: Spring Boot 4 on Java 25 with an H2 database. It handles accounts (bcrypt,
  login rate limit, invites, remember me) and stores one save game per user as JSON.

## Requirements

- Java 25 and Maven 3.9+
- Node.js 20.19+ (or 22.12+) and npm

## Quick start

```sh
./run.sh              # build everything and start the game on http://localhost:8080
./run.sh --no-build   # start again without rebuilding
./run.sh dev          # backend + Vite dev server with hot reload on http://localhost:5173
./run.sh test         # run all tests
./run.sh --adduser --username=john --password='coolpassword123' --administrator=true
```

The script checks for Java 25, Maven and Node.js, installs the frontend packages the first
time, and stops both servers on Ctrl+C in dev mode. The sections below do the same steps by hand.

There are no accounts at first. Create an administrator (this also works while the server runs),
then log in with it; see [Accounts and invites](#accounts-and-invites):

```sh
./run.sh --adduser --username=john --password='coolpassword123' --administrator=true
```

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
cd frontend && npm test     # game engine and password check
cd backend && mvn test      # accounts, invites, passwords
```

`WOLLY_API=http://localhost:8091 npm run dev` points the dev server at a backend on another port.

In development builds the game is available in the browser console as `window.wolly`.
Both development and production builds have a money cheat for every player, administrator or
not: `addMoney(1000)` in the browser console (a negative number takes money away). It saves the
game right away, prints the new cash and shows up in the ledger as “Cheat”.
`viewNextRivalStoreCreationTime()` tells the day and hour the next rival store will be founded.
`removeRivalStore('name')` sends the police to raid that rival store: it closes at once and one game
day later it is gone and its land is free (a unique start of the name is enough).
`viewItemIDList()` lists every item (bears, rabbits, furniture) with its id, and
`addItemToInventory(id, amount)` puts that many in the stockroom (by number or key, e.g.
`addItemToInventory('shelf_large', 2)`).
`advanceTime(60)` runs the game forward that many minutes (60 is an hour, 1440 a day, at most 30
days at once); the night is skipped as usual, and it works while paused.
To start over, choose **Reset all progress** in the account menu (top right) and confirm.

### Updating

`git pull origin main`, then restart the server with `./run.sh` (not `--no-build`: that starts the
jar built last time, so the old game). Every build has its own version, shown in the account menu
(top right). Pages still running an older version get a "new version" screen within a minute (or
when the window gets focus) and must reload; the server refuses their saves, so an old page can never
overwrite a newer save. The page itself is never cached, so a reload always gets the new version.
If you still see an old feature after reloading, the server is still running the old build.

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

There is no open sign-up. Administrators decide who gets in, and there is no administrator by
default.

**Creating accounts from the command line.** Without an invite, and also while the server runs:

```sh
./run.sh --adduser --username=john --password='coolpassword123' --administrator=true  # an administrator
./run.sh --adduser --username=anna --password='coolpassword123'                       # a player
```

Any password is allowed; it only may not be empty or longer than 72 bytes (the limit of bcrypt,
which hashes the passwords). Until an administrator exists, the server log says how to create one.

**Optional: `WOLLY_ADMIN_PASSWORD`.** Starting with `WOLLY_ADMIN_PASSWORD='Choose-a-strong-1!' ./run.sh`
creates an administrator named **Administrator** with that password, and resets its password at
every start. The name itself gives no rights: if a normal player is called Administrator, the
variable is ignored (the log says so).

**Inviting someone.** Log in as an administrator, open the account menu (top right) and choose
**Administration**. Under *Invite links*, **Create invite link** gives a link like
`https://your-host/?invite=…`; copy it right away, it is shown only once. The link:

- works for **one** account: once someone has registered with it, it stops working;
- **expires after 1 hour** if nobody uses it;
- can be **revoked** before it is used.

Only a SHA-256 hash of each invite token is stored in the database. The person who opens the link
sees a registration form; everyone else sees only the login form.

**Remember me.** Ticking *Remember me* on the login page keeps you logged in for 30 days, also
across server restarts (a separate `WOLLYREMEMBER` cookie whose token is stored hashed in the
database). Without it, a login lasts until the browser closes or 12 idle hours. Logging out or
deleting the user ends it.

**Managing users.** The same window lists every user with their creation date and last save.
**Delete** removes the account and its saved store; if that person is logged in, they are logged
out at their next request. Nobody can delete their own account, so at least one administrator
always remains.

## HTTPS: secure session cookie

The session cookie (`WOLLYSESSION`) is `HttpOnly` and `SameSite=Strict`, but not `Secure`, so
that it also works on plain `http://localhost`. When you serve the game over HTTPS, set:

```properties
server.servlet.session.cookie.secure=true
```

If a reverse proxy terminates TLS, also set `server.forward-headers-strategy=framework` so Spring
sees the original scheme and client address (the login rate limiter uses the client address).

## Tuning the game

All game numbers (prices, wholesale costs, demand per colour, wages, rent, customers per hour,
land prices (`LAND`), and so on) are in `frontend/src/game/catalog.js`.
Events, ads, special orders, litter, loans and goals each have their own block there
(`DAILY_EVENTS`, `MARKETING`, `SPECIAL_ORDERS`, `LITTER`, `LOANS`, `GOALS`), and so do baskets,
rivals and the launcher (`BASKETS`, `RIVALS`, `ICBM`, `PARKING`). The rival computer players live in
`frontend/src/game/rivals.js`, the cars in `frontend/src/game/traffic.js`.
`frontend/scripts/economy-sim.mjs` plays six weeks with a simple strategy and prints the weekly
numbers: `cd frontend && node scripts/economy-sim.mjs "$PWD" [normal|cashier]`.
Shoplifting is tuned with `THEFT` there: the chance a customer is a thief (higher in bigger
stores), how many bears they grab, how far a guard sees and how often they catch a thief they
spot, the reach of a checkpoint and how often its alarm alone makes a thief drop the bears. As tuned, a player who keeps
four colours in stock makes roughly €100–350 profit in week 1 and €400–1,800 a week after that,
plus goal rewards.
Weekly fixed costs are about €660 before staff, plus €65 rent per plot of land bought. The first
plot costs €700 and every next one €120 more. Saves from older versions move onto the new lot.
