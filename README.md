# Live Cricket Auction Platform

A production-ready, real-time cricket player auction platform inspired by professional IPL auctions and customized for local tournaments. Built as a single unified Node.js + Express + Socket.IO + SQLite (Prisma) + React + TypeScript + Tailwind CSS + Motion application.

---

## Key Features & Interfaces

- **`/display` — Public Broadcast Display**: 16:9 widescreen interface designed for projectors, TVs, and LED walls. Includes animated decelerating Random Number Generator, cinematic player reveal (large photo on left, stats & live bid on right), animated SOLD & UNSOLD stamps, Welcome / Starting / Break / Completed screens, tournament branding, synthesized broadcast sound effects, fullscreen mode, and zero admin controls.
- **`/admin` — Administrator Control Room**: Protected by JWT cookie authentication. Full manual auction control: RNG draw, manual player selection, live bid adjustments, customizable quick-bid buttons (`+50`, `+100`, `+200`, `+500`), team selector with budget enforcement, SOLD/UNSOLD confirmation, Undo Sale, Team/Price Correction, Re-Auction rounds, keyboard shortcuts, player & team management, Excel/CSV import & export, bulk photo mapping, local backups, and reset.
- **`/teams` — Live Team Dashboard**: Real-time 3x2 grid of all 6 teams (8,000 pts starting purse each, 48,000 total), green/amber/red budget health indicators, clickable detailed squad view, printable squad reports, budget comparison, and purchase history.

---

## Project Structure

```
cricket-auction-platform/
├── .env.example              # Environment configuration template
├── package.json              # Root scripts (dev, build, start, test, db:*)
├── start-windows.bat         # One-click Windows production startup script
├── prisma/
│   ├── schema.prisma         # SQLite database schema
│   ├── migrations/           # Prisma migrations
│   └── seed.ts               # Demo dataset (6 teams + 30 players)
├── server/
│   ├── tsconfig.json
│   ├── src/
│   │   ├── index.ts          # Server entrypoint + local network IP display
│   │   ├── app.ts            # Express app + static uploads & SPA serving
│   │   ├── auth.ts           # Admin JWT + cookie authentication
│   │   ├── socket.ts         # Socket.IO real-time state sync
│   │   ├── routes/           # REST API routes (auth, auction, players, teams, settings, reports)
│   │   └── services/
│   │       ├── auctionEngine.ts   # Atomic Prisma transactions & RNG logic
│   │       ├── backupService.ts   # Automatic & manual JSON/SQLite snapshots
│   │       └── exportService.ts   # Excel (.xlsx) & CSV import/export
│   └── tests/
│       └── auctionEngine.test.ts  # Automated Vitest + Supertest suite
├── client/                   # React + TypeScript + Vite + Tailwind + Motion SPA
│   └── src/
│       ├── pages/            # HomePage, DisplayPage, TeamsPage, AdminPage, AdminLoginPage
│       ├── components/       # Broadcast & Admin UI components
│       ├── hooks/            # useAuctionSync real-time hook
│       └── lib/              # Socket, API client, Web Audio sound synthesizer
├── data/                     # Persistent SQLite database (auction.db)
├── uploads/                  # Persistent uploaded photos & logos
└── backups/                  # Automatic & manual backup snapshots
```

---

## Installation Instructions

### Prerequisites
- **Node.js 20+** (tested on Node v24.19.0) and **npm 10+**.

### 1. Install Dependencies
```bash
npm install
npm --prefix client install
```

### 2. Configure Environment
Copy `.env.example` to `.env` and update credentials before running a live event:
```env
PORT=4000
HOST=0.0.0.0
NODE_ENV=production
DATABASE_URL="file:../data/auction.db"
ADMIN_USERNAME=admin
ADMIN_PASSWORD=your-strong-password
JWT_SECRET=your-long-random-secret
```

### 3. Initialize Database & Demo Dataset
```bash
npx prisma generate
npx prisma migrate deploy
npm run db:seed
```
This seeds **6 sample teams** (each with 8,000 points) and **30 sample players**.

### 4. Build for Production
```bash
npm run build
```

---

## Windows Startup Instructions

### Production Mode (Recommended for Live Auctions)
1. Double-click **`start-windows.bat`**, or run in PowerShell / Command Prompt:
   ```powershell
   npm start
   ```
2. Open in browser:
   - Portal: `http://localhost:4000`
   - Public Display: `http://localhost:4000/display`
   - Teams Dashboard: `http://localhost:4000/teams`
   - Admin Control Room: `http://localhost:4000/admin`

### Development Mode (Hot Reload)
```powershell
npm run dev
```
Runs the backend on port `4000` and Vite dev server on port `5173`.

---

## Local Wi-Fi Network Configuration (Offline-Ready)

All assets, fonts, sound synthesis, database storage, and uploaded photos live locally on the host laptop. No internet connection is required during the auction.

1. Connect the **Admin Laptop**, **Projector Laptop / TV**, and **Team Tablets** to the same local Wi-Fi router (or mobile hotspot).
2. Find the host laptop's LAN IP address on Windows:
   ```powershell
   ipconfig
   ```
   Look for the **IPv4 Address** under your Wi-Fi adapter (e.g., `192.168.1.42`).
3. Allow TCP port `4000` through Windows Defender Firewall (one-time setup in elevated PowerShell):
   ```powershell
   New-NetFirewallRule -DisplayName "Cricket Auction Platform" -Direction Inbound -Protocol TCP -LocalPort 4000 -Action Allow
   ```
4. When the server starts, it prints your exact LAN URLs in the terminal. Open `http://<LAN-IP>:4000/display` on the projector laptop and `http://<LAN-IP>:4000/teams` on team devices.

---

## Public Display Setup Instructions (`/display`)

1. Open `http://<SERVER-IP>:4000/display` in Chrome or Edge on the projector computer.
2. Click anywhere on the page once (or toggle the speaker icon in the top-right corner) so the browser allows Web Audio sound effects.
3. Click the **Fullscreen** icon in the top-right corner (or press `F11`) for a clean edge-to-edge 16:9 broadcast view.
4. Keep the screen open — if the Wi-Fi drops or the browser refreshes, it automatically reconnects and restores the exact current auction state.

---

## Administrator Usage Guide (`/admin`)

1. Sign in at `/admin` using `ADMIN_USERNAME` and `ADMIN_PASSWORD` from `.env`.
2. **Pre-Auction Setup**:
   - **Teams Tab**: Edit all 6 franchise names, short codes, accent colors, owners, co-owners, and upload team logos.
   - **Players Tab**: Add players manually or upload an Excel (`.xlsx`) / CSV file (`Serial Number, Form Number, Player Name, Role, Fitness`). Use **Bulk Photo Upload** with files named after Serial Numbers (`101.jpg`) or Form Numbers (`F-001.png`).
   - **Settings Tab**: Set tournament name, logo, RNG animation duration (default `4` seconds), custom roles, and quick-bid buttons.
3. **Running the Live Auction**:
   - Switch Public Screen between **Welcome**, **Starting Soon**, **Live Stage**, **Break**, and **Completed**.
   - Click **Start Randomizer** (shortcut `R`) to draw an eligible player without duplicates.
   - Adjust bids with `+50 / +100 / +200 / +500` or type an exact bid; click a team (or press keys `1`–`6`) to assign the current bidder.
   - Click **Mark Player SOLD** (`S`) and confirm — budgets update atomically across all screens.
   - Click **Mark UNSOLD** (`U`) to move a player to the re-auction pool.
   - Click **Proceed to Next Player** (`N`) when ready for the next draw.
   - Use **Undo Last Sale** or **History & Reports → Correct** if a bid or team needs adjustment.
   - Once the main pool is finished, click **Start Re-Auction** to bring back unsold players.

---

## Automated Tests

Run the Vitest + Supertest verification suite:
```bash
npm test
```
Tests cover:
- 6-team 8,000-point budget initialization (48,000 total)
- Non-repeating RNG draw & exclusion of already-sold players
- Real-time bid updates without premature deduction
- Multi-player purchases, budget math, insufficient-budget rejection, and duplicate-SOLD prevention
- Sale undo and team/price reassignment corrections
- Unsold player re-auction rounds
- Pending RNG recovery across server restarts
- Admin auth, duplicate serial prevention, CSV bulk import, bulk photo mapping, and Excel/CSV exports

---

## Optional Online Deployment

To deploy on a cloud VPS (Ubuntu/Windows/Render/Railway/Fly.io):
1. Set `NODE_ENV=production`, a strong `ADMIN_PASSWORD`, and a random `JWT_SECRET`.
2. Mount persistent volumes for `/data`, `/uploads`, and `/backups`.
3. Run `npm install && npm --prefix client install && npm run build && npx prisma migrate deploy && npm start`.
4. Put Nginx or Caddy in front with HTTPS and WebSocket upgrade headers (`Upgrade` / `Connection`) enabled for Socket.IO.
