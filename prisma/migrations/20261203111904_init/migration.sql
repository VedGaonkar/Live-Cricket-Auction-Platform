-- CreateTable
CREATE TABLE "TournamentSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "name" TEXT NOT NULL DEFAULT 'Premier Local Cricket League 2026',
    "subtitle" TEXT NOT NULL DEFAULT 'Official Live Player Auction',
    "logoUrl" TEXT,
    "rngDurationMs" INTEGER NOT NULL DEFAULT 4000,
    "quickBidIncrements" TEXT NOT NULL DEFAULT '[50,100,200,500]',
    "soundEnabled" BOOLEAN NOT NULL DEFAULT true,
    "customRoles" TEXT NOT NULL DEFAULT '["Batsman","Bowler","All-rounder","Wicketkeeper","Wicketkeeper-Batsman"]',
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Team" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "slotNumber" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "shortCode" TEXT NOT NULL,
    "logoUrl" TEXT,
    "color" TEXT NOT NULL DEFAULT '#D4AF37',
    "ownerName" TEXT NOT NULL,
    "coOwnerName" TEXT,
    "startingBudget" INTEGER NOT NULL DEFAULT 8000,
    "amountSpent" INTEGER NOT NULL DEFAULT 0,
    "remainingBudget" INTEGER NOT NULL DEFAULT 8000,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Player" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "serialNumber" INTEGER NOT NULL,
    "formNumber" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "fitness" TEXT NOT NULL DEFAULT 'Fit',
    "photoUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "soldPrice" INTEGER,
    "teamId" INTEGER,
    "wasDrawnInRound" BOOLEAN NOT NULL DEFAULT false,
    "drawOrder" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Player_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuctionState" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "phase" TEXT NOT NULL DEFAULT 'WELCOME',
    "stage" TEXT NOT NULL DEFAULT 'IDLE',
    "currentPlayerId" INTEGER,
    "currentBid" INTEGER NOT NULL DEFAULT 0,
    "currentBiddingTeamId" INTEGER,
    "isPaused" BOOLEAN NOT NULL DEFAULT false,
    "roundNumber" INTEGER NOT NULL DEFAULT 1,
    "isReauction" BOOLEAN NOT NULL DEFAULT false,
    "rngTargetSerial" INTEGER,
    "rngStartedAt" DATETIME,
    "rngDurationMs" INTEGER NOT NULL DEFAULT 4000,
    "lastSaleTeamId" INTEGER,
    "lastSaleAmount" INTEGER,
    "lastSalePlayerId" INTEGER,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AuctionTransaction" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "type" TEXT NOT NULL,
    "playerId" INTEGER NOT NULL,
    "teamId" INTEGER,
    "amount" INTEGER NOT NULL DEFAULT 0,
    "previousTeamId" INTEGER,
    "previousAmount" INTEGER,
    "roundNumber" INTEGER NOT NULL DEFAULT 1,
    "note" TEXT,
    "isUndone" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuctionTransaction_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AuctionTransaction_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DrawHistory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "playerId" INTEGER NOT NULL,
    "serialNumber" INTEGER NOT NULL,
    "roundNumber" INTEGER NOT NULL,
    "drawnAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DrawHistory_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Team_slotNumber_key" ON "Team"("slotNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Player_serialNumber_key" ON "Player"("serialNumber");
