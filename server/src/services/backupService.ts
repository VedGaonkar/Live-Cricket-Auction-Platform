import fs from 'fs';
import path from 'path';
import { BACKUPS_DIR, DATA_DIR } from '../config.js';
import { prisma } from '../db.js';

export interface BackupMetadata {
  filename: string;
  createdAt: string;
  sizeBytes: number;
  type: 'auto' | 'manual';
  playerCount?: number;
  soldCount?: number;
}

function ensureBackupsDir(): void {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

export async function createBackupSnapshot(type: 'auto' | 'manual' = 'manual', label?: string) {
  ensureBackupsDir();

  const [settings, teams, players, auctionState, transactions, drawHistory] = await Promise.all([
    prisma.tournamentSettings.findUnique({ where: { id: 1 } }),
    prisma.team.findMany({ orderBy: { slotNumber: 'asc' } }),
    prisma.player.findMany({ orderBy: { serialNumber: 'asc' } }),
    prisma.auctionState.findUnique({ where: { id: 1 } }),
    prisma.auctionTransaction.findMany({ orderBy: { id: 'asc' } }),
    prisma.drawHistory.findMany({ orderBy: { id: 'asc' } }),
  ]);

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeLabel = label ? `-${label.replace(/[^a-zA-Z0-9_-]/g, '')}` : '';
  const filename = `auction-${type}-${timestamp}${safeLabel}.json`;
  const filepath = path.join(BACKUPS_DIR, filename);

  const payload = {
    version: 1,
    createdAt: new Date().toISOString(),
    type,
    data: {
      settings,
      teams,
      players,
      auctionState,
      transactions,
      drawHistory,
    },
  };

  fs.writeFileSync(filepath, JSON.stringify(payload, null, 2), 'utf-8');

  // Also keep a rolling SQLite file copy for manual disaster recovery
  const sqliteFile = path.join(DATA_DIR, 'auction.db');
  if (fs.existsSync(sqliteFile)) {
    const dbCopyName = `auction-${type}-latest.db`;
    try {
      fs.copyFileSync(sqliteFile, path.join(BACKUPS_DIR, dbCopyName));
    } catch {
      // Ignore transient lock on Windows if SQLite is mid-checkpoint
    }
  }

  // Prune old auto backups (keep newest 25)
  if (type === 'auto') {
    const autoFiles = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.startsWith('auction-auto-') && f.endsWith('.json'))
      .sort()
      .reverse();
    for (const oldFile of autoFiles.slice(25)) {
      try {
        fs.unlinkSync(path.join(BACKUPS_DIR, oldFile));
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  const stat = fs.statSync(filepath);
  return {
    filename,
    createdAt: payload.createdAt,
    sizeBytes: stat.size,
    type,
    playerCount: players.length,
    soldCount: players.filter((p) => p.status === 'SOLD').length,
  };
}

export function listBackups(): BackupMetadata[] {
  ensureBackupsDir();
  const files = fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse();

  return files.map((filename) => {
    const fullPath = path.join(BACKUPS_DIR, filename);
    const stat = fs.statSync(fullPath);
    const type: 'auto' | 'manual' = filename.includes('-auto-') ? 'auto' : 'manual';
    let playerCount: number | undefined;
    let soldCount: number | undefined;
    let createdAt = stat.mtime.toISOString();
    try {
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      if (parsed.createdAt) createdAt = parsed.createdAt;
      if (Array.isArray(parsed.data?.players)) {
        playerCount = parsed.data.players.length;
        soldCount = parsed.data.players.filter((p: { status: string }) => p.status === 'SOLD').length;
      }
    } catch {
      // Ignore malformed metadata
    }
    return {
      filename,
      createdAt,
      sizeBytes: stat.size,
      type,
      playerCount,
      soldCount,
    };
  });
}

export function getBackupFilePath(filename: string): string {
  const safeName = path.basename(filename);
  const fullPath = path.join(BACKUPS_DIR, safeName);
  if (!fullPath.startsWith(BACKUPS_DIR) || !fs.existsSync(fullPath)) {
    throw new Error('Backup file not found');
  }
  return fullPath;
}

export async function restoreFromBackupObject(raw: unknown) {
  const parsed = raw as {
    version?: number;
    data?: {
      settings?: Record<string, unknown>;
      teams?: Array<Record<string, unknown>>;
      players?: Array<Record<string, unknown>>;
      auctionState?: Record<string, unknown>;
      transactions?: Array<Record<string, unknown>>;
      drawHistory?: Array<Record<string, unknown>>;
    };
  };

  if (!parsed?.data || !Array.isArray(parsed.data.teams) || !Array.isArray(parsed.data.players)) {
    throw new Error('Invalid backup format: missing teams or players data');
  }

  const { settings, teams, players, auctionState, transactions = [], drawHistory = [] } = parsed.data;

  await prisma.$transaction(async (tx) => {
    await tx.drawHistory.deleteMany();
    await tx.auctionTransaction.deleteMany();
    await tx.player.deleteMany();
    await tx.team.deleteMany();

    if (settings) {
      await tx.tournamentSettings.upsert({
        where: { id: 1 },
        update: {
          name: String(settings.name ?? 'Premier Local Cricket League 2026'),
          subtitle: String(settings.subtitle ?? 'Official Live Player Auction'),
          logoUrl: settings.logoUrl ? String(settings.logoUrl) : null,
          rngDurationMs: Number(settings.rngDurationMs ?? 4000),
          quickBidIncrements: String(settings.quickBidIncrements ?? '[50,100,200,500]'),
          soundEnabled: Boolean(settings.soundEnabled ?? true),
          customRoles: String(
            settings.customRoles ??
              '["Batsman","Bowler","All-rounder","Wicketkeeper","Wicketkeeper-Batsman"]'
          ),
        },
        create: {
          id: 1,
          name: String(settings.name ?? 'Premier Local Cricket League 2026'),
          subtitle: String(settings.subtitle ?? 'Official Live Player Auction'),
          logoUrl: settings.logoUrl ? String(settings.logoUrl) : null,
          rngDurationMs: Number(settings.rngDurationMs ?? 4000),
          quickBidIncrements: String(settings.quickBidIncrements ?? '[50,100,200,500]'),
          soundEnabled: Boolean(settings.soundEnabled ?? true),
          customRoles: String(
            settings.customRoles ??
              '["Batsman","Bowler","All-rounder","Wicketkeeper","Wicketkeeper-Batsman"]'
          ),
        },
      });
    }

    for (const t of teams) {
      const startingBudget = Number(t.startingBudget ?? 8000);
      const amountSpent = Number(t.amountSpent ?? 0);
      await tx.team.create({
        data: {
          id: Number(t.id),
          slotNumber: Number(t.slotNumber),
          name: String(t.name),
          shortCode: String(t.shortCode),
          logoUrl: t.logoUrl ? String(t.logoUrl) : null,
          color: String(t.color ?? '#D4AF37'),
          ownerName: String(t.ownerName ?? ''),
          coOwnerName: t.coOwnerName ? String(t.coOwnerName) : null,
          startingBudget,
          amountSpent,
          remainingBudget: startingBudget - amountSpent,
        },
      });
    }

    for (const p of players) {
      await tx.player.create({
        data: {
          id: Number(p.id),
          serialNumber: Number(p.serialNumber),
          formNumber: String(p.formNumber),
          name: String(p.name),
          role: String(p.role),
          fitness: String(p.fitness ?? 'Fit'),
          photoUrl: p.photoUrl ? String(p.photoUrl) : null,
          status: String(p.status ?? 'AVAILABLE'),
          soldPrice: p.soldPrice != null ? Number(p.soldPrice) : null,
          teamId: p.teamId != null ? Number(p.teamId) : null,
          wasDrawnInRound: Boolean(p.wasDrawnInRound ?? false),
          drawOrder: p.drawOrder != null ? Number(p.drawOrder) : null,
        },
      });
    }

    for (const tr of transactions) {
      await tx.auctionTransaction.create({
        data: {
          id: Number(tr.id),
          type: String(tr.type),
          playerId: Number(tr.playerId),
          teamId: tr.teamId != null ? Number(tr.teamId) : null,
          amount: Number(tr.amount ?? 0),
          previousTeamId: tr.previousTeamId != null ? Number(tr.previousTeamId) : null,
          previousAmount: tr.previousAmount != null ? Number(tr.previousAmount) : null,
          roundNumber: Number(tr.roundNumber ?? 1),
          note: tr.note ? String(tr.note) : null,
          isUndone: Boolean(tr.isUndone ?? false),
        },
      });
    }

    for (const dh of drawHistory) {
      await tx.drawHistory.create({
        data: {
          id: Number(dh.id),
          playerId: Number(dh.playerId),
          serialNumber: Number(dh.serialNumber),
          roundNumber: Number(dh.roundNumber ?? 1),
        },
      });
    }

    const stateData = auctionState
      ? {
          phase: String(auctionState.phase ?? 'WELCOME'),
          stage:
            auctionState.stage === 'RANDOMIZING'
              ? 'PLAYER_REVEAL'
              : String(auctionState.stage ?? 'IDLE'),
          currentPlayerId:
            auctionState.currentPlayerId != null ? Number(auctionState.currentPlayerId) : null,
          currentBid: Number(auctionState.currentBid ?? 0),
          currentBiddingTeamId:
            auctionState.currentBiddingTeamId != null
              ? Number(auctionState.currentBiddingTeamId)
              : null,
          isPaused: Boolean(auctionState.isPaused ?? false),
          roundNumber: Number(auctionState.roundNumber ?? 1),
          isReauction: Boolean(auctionState.isReauction ?? false),
          rngTargetSerial:
            auctionState.rngTargetSerial != null ? Number(auctionState.rngTargetSerial) : null,
          rngStartedAt: null,
          rngDurationMs: Number(auctionState.rngDurationMs ?? 4000),
          lastSaleTeamId:
            auctionState.lastSaleTeamId != null ? Number(auctionState.lastSaleTeamId) : null,
          lastSaleAmount:
            auctionState.lastSaleAmount != null ? Number(auctionState.lastSaleAmount) : null,
          lastSalePlayerId:
            auctionState.lastSalePlayerId != null ? Number(auctionState.lastSalePlayerId) : null,
        }
      : {
          phase: 'WELCOME',
          stage: 'IDLE',
          currentPlayerId: null,
          currentBid: 0,
          currentBiddingTeamId: null,
          isPaused: false,
          roundNumber: 1,
          isReauction: false,
          rngTargetSerial: null,
          rngStartedAt: null,
          rngDurationMs: 4000,
          lastSaleTeamId: null,
          lastSaleAmount: null,
          lastSalePlayerId: null,
        };

    await tx.auctionState.upsert({
      where: { id: 1 },
      update: stateData,
      create: { id: 1, ...stateData },
    });
  });
}
