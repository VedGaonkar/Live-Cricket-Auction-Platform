import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { beforeAll, beforeEach, afterAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../src/services/seedService.js';
import {
  clearRngTimer,
  completeRandomizerStage,
  confirmSale,
  correctSale,
  getFullSnapshot,
  markUnsold,
  proceedToNextPlayer,
  recoverPendingRandomizer,
  resetEntireAuction,
  selectPlayerManually,
  startRandomizer,
  startReauctionRound,
  undoSale,
  updateLiveBid,
} from '../src/services/auctionEngine.js';

const app = createApp();

describe('Cricket Auction Engine & API Integration Tests', () => {
  beforeAll(async () => {
    await seedDatabase();
  });

  beforeEach(async () => {
    clearRngTimer();
    await resetEntireAuction();
  });

  afterAll(async () => {
    clearRngTimer();
    await prisma.$disconnect();
  });

  it('initializes 6 teams with 8,000 budget each (48,000 total) and 30 demo players', async () => {
    const snap = await getFullSnapshot();
    expect(snap.teams).toHaveLength(6);
    expect(snap.players).toHaveLength(30);
    expect(snap.stats.totalInitialBudget).toBe(48000);
    for (const t of snap.teams) {
      expect(t.startingBudget).toBe(8000);
      expect(t.amountSpent).toBe(0);
      expect(t.remainingBudget).toBe(8000);
    }
  });

  it('performs random number selection without duplicates and never picks SOLD players', async () => {
    const drawnSerials = new Set<number>();

    // Pre-sell first 5 players manually to confirm RNG never selects SOLD players
    const firstFive = await prisma.player.findMany({ take: 5, orderBy: { serialNumber: 'asc' } });
    const team = await prisma.team.findFirstOrThrow({ orderBy: { slotNumber: 'asc' } });
    for (const p of firstFive) {
      await selectPlayerManually(p.id);
      await confirmSale({ playerId: p.id, teamId: team.id, amount: 100 });
      await proceedToNextPlayer();
    }

    const soldIds = new Set(firstFive.map((p) => p.id));

    // Remaining 25 players should be drawn uniquely without repeats
    for (let i = 0; i < 25; i++) {
      const res = await startRandomizer({ skipTimer: true });
      expect(soldIds.has(res.chosen.id)).toBe(false);
      expect(drawnSerials.has(res.chosen.serialNumber)).toBe(false);
      drawnSerials.add(res.chosen.serialNumber);

      // Reveal matches the exact drawn serial number
      const snap = await getFullSnapshot();
      expect(snap.auctionState.stage).toBe('PLAYER_REVEAL');
      expect(snap.auctionState.currentPlayer?.serialNumber).toBe(res.chosen.serialNumber);

      await markUnsold(res.chosen.id);
      await proceedToNextPlayer();
    }

    expect(drawnSerials.size).toBe(25);
    // 26th draw in main round must fail cleanly
    await expect(startRandomizer({ skipTimer: true })).rejects.toThrow(/No available players/);
  });

  it('handles live bids without premature deduction, multi-player purchases, and accurate budgets', async () => {
    const team = await prisma.team.findFirstOrThrow({ orderBy: { slotNumber: 'asc' } });
    const [p1, p2] = await prisma.player.findMany({ take: 2, orderBy: { serialNumber: 'asc' } });

    // Player 1: bid 1200 -> budget must NOT be deducted yet
    await selectPlayerManually(p1.id);
    await updateLiveBid({ currentBid: 1200, currentBiddingTeamId: team.id });

    let snap = await getFullSnapshot();
    const teamBeforeSale = snap.teams.find((t) => t.id === team.id)!;
    expect(teamBeforeSale.remainingBudget).toBe(8000);
    expect(teamBeforeSale.amountSpent).toBe(0);

    // Confirm sale 1: 8000 - 1200 = 6800
    await confirmSale({ playerId: p1.id, teamId: team.id, amount: 1200 });
    await proceedToNextPlayer();

    snap = await getFullSnapshot();
    let updatedTeam = snap.teams.find((t) => t.id === team.id)!;
    expect(updatedTeam.amountSpent).toBe(1200);
    expect(updatedTeam.remainingBudget).toBe(6800);

    // Confirm sale 2: 6800 - 850 = 5950
    await selectPlayerManually(p2.id);
    await confirmSale({ playerId: p2.id, teamId: team.id, amount: 850 });
    await proceedToNextPlayer();

    snap = await getFullSnapshot();
    updatedTeam = snap.teams.find((t) => t.id === team.id)!;
    expect(updatedTeam.amountSpent).toBe(2050);
    expect(updatedTeam.remainingBudget).toBe(5950);
    expect(updatedTeam.players).toHaveLength(2);
  });

  it('prevents insufficient budget sales and prevents duplicate SOLD submissions', async () => {
    const team = await prisma.team.findFirstOrThrow({ orderBy: { slotNumber: 'asc' } });
    const [p1, p2] = await prisma.player.findMany({ take: 2, orderBy: { serialNumber: 'asc' } });

    // Attempt bid > 8000
    await selectPlayerManually(p1.id);
    await expect(confirmSale({ playerId: p1.id, teamId: team.id, amount: 8500 })).rejects.toThrow(
      /Insufficient budget/
    );

    // Valid sale for 7500
    await confirmSale({ playerId: p1.id, teamId: team.id, amount: 7500 });

    // Duplicate SOLD click for same player must fail with 409
    await expect(confirmSale({ playerId: p1.id, teamId: team.id, amount: 7500 })).rejects.toThrow(
      /already SOLD/
    );

    // Remaining budget is 500; buying p2 for 600 must fail
    await proceedToNextPlayer();
    await selectPlayerManually(p2.id);
    await expect(confirmSale({ playerId: p2.id, teamId: team.id, amount: 600 })).rejects.toThrow(
      /Insufficient budget/
    );
  });

  it('undoes a sale and reassigns a player to another team with exact budget adjustments', async () => {
    const [team1, team2] = await prisma.team.findMany({ take: 2, orderBy: { slotNumber: 'asc' } });
    const [p1] = await prisma.player.findMany({ take: 1, orderBy: { serialNumber: 'asc' } });

    await selectPlayerManually(p1.id);
    await confirmSale({ playerId: p1.id, teamId: team1.id, amount: 2500 });

    // Reassign p1 from team1 (2500) to team2 (3000)
    await correctSale({ playerId: p1.id, newTeamId: team2.id, newAmount: 3000 });
    let snap = await getFullSnapshot();
    expect(snap.teams.find((t) => t.id === team1.id)!.remainingBudget).toBe(8000);
    expect(snap.teams.find((t) => t.id === team2.id)!.remainingBudget).toBe(5000);
    expect(snap.players.find((p) => p.id === p1.id)!.teamId).toBe(team2.id);

    // Undo the sale -> restores team2 to 8000 and player back to AVAILABLE
    await undoSale();
    snap = await getFullSnapshot();
    expect(snap.teams.find((t) => t.id === team2.id)!.remainingBudget).toBe(8000);
    const restoredP1 = snap.players.find((p) => p.id === p1.id)!;
    expect(restoredP1.status).toBe('AVAILABLE');
    expect(restoredP1.teamId).toBeNull();
    expect(restoredP1.soldPrice).toBeNull();
  });

  it('supports unsold players and separate re-auction round', async () => {
    const [p1, p2] = await prisma.player.findMany({ take: 2, orderBy: { serialNumber: 'asc' } });
    const team = await prisma.team.findFirstOrThrow({ orderBy: { slotNumber: 'asc' } });

    await selectPlayerManually(p1.id);
    await markUnsold(p1.id);
    await proceedToNextPlayer();

    await selectPlayerManually(p2.id);
    await markUnsold(p2.id);
    await proceedToNextPlayer();

    await startReauctionRound();
    let snap = await getFullSnapshot();
    expect(snap.auctionState.isReauction).toBe(true);
    expect(snap.auctionState.roundNumber).toBe(2);
    expect(snap.stats.eligibleSerials).toEqual([p1.serialNumber, p2.serialNumber]);

    const draw1 = await startRandomizer({ skipTimer: true });
    expect([p1.id, p2.id]).toContain(draw1.chosen.id);
    await confirmSale({ playerId: draw1.chosen.id, teamId: team.id, amount: 500 });
    await proceedToNextPlayer();

    const draw2 = await startRandomizer({ skipTimer: true });
    expect(draw2.chosen.id).not.toBe(draw1.chosen.id);
    await completeRandomizerStage();
  });

  it('recovers pending randomizer state after simulated server restart', async () => {
    await startRandomizer({ skipTimer: false });
    clearRngTimer();

    // Backdate rngStartedAt so recovery immediately completes to PLAYER_REVEAL
    await prisma.auctionState.update({
      where: { id: 1 },
      data: { rngStartedAt: new Date(Date.now() - 10000) },
    });

    await recoverPendingRandomizer();
    const snap = await getFullSnapshot();
    expect(snap.auctionState.stage).toBe('PLAYER_REVEAL');
    expect(snap.auctionState.currentPlayer).not.toBeNull();
  });

  it('enforces admin auth, prevents duplicate serials, supports CSV import, bulk photos & exports via HTTP', async () => {
    // Unauthenticated admin call must fail
    const unauth = await request(app).post('/api/players').send({
      serialNumber: 999,
      formNumber: 'F-999',
      name: 'Unauth Test',
      role: 'Batsman',
    });
    expect(unauth.status).toBe(401);

    // Sign in via cookie agent
    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      username: process.env.ADMIN_USERNAME || 'admin',
      password: process.env.ADMIN_PASSWORD || 'cricket-auction-admin',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.authenticated).toBe(true);

    // Duplicate serial number #101 rejected
    const dupRes = await agent.post('/api/players').send({
      serialNumber: 101,
      formNumber: 'F-DUP',
      name: 'Duplicate Player',
      role: 'Batsman',
      fitness: 'Fit',
    });
    expect(dupRes.status).toBe(409);

    // Bulk CSV import
    const csvContent =
      'Serial Number,Form Number,Player Name,Role,Fitness\n' +
      '201,F-201,Bulk Import One,All-rounder,Fit - Imported\n' +
      '202,F-202,Bulk Import Two,Bowler,Recovering\n';
    const importRes = await agent
      .post('/api/players/import')
      .attach('file', Buffer.from(csvContent, 'utf-8'), 'players.csv');
    expect(importRes.status).toBe(200);
    expect(importRes.body.createdCount).toBe(2);

    // Bulk photo upload matching by serial (201.png) and form (F-202.png)
    const fakePng = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const photoRes = await agent
      .post('/api/players/bulk-photos')
      .attach('photos', fakePng, '201.png')
      .attach('photos', fakePng, 'F-202.png');
    expect(photoRes.status).toBe(200);
    expect(photoRes.body.matchedCount).toBe(2);

    // Verify Excel & CSV exports return valid files
    const xlsxRes = await agent.get('/api/reports/export/excel');
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['content-type']).toContain('spreadsheetml.sheet');

    const csvExportRes = await agent.get('/api/reports/export/csv');
    expect(csvExportRes.status).toBe(200);
    expect(csvExportRes.text).toContain('Bulk Import One');

    // Clean up test-uploaded dummy photos & imported players
    const p201 = await prisma.player.findUnique({ where: { serialNumber: 201 } });
    const p202 = await prisma.player.findUnique({ where: { serialNumber: 202 } });
    for (const p of [p201, p202]) {
      if (p?.photoUrl) {
        const diskPath = path.resolve(process.cwd(), p.photoUrl.replace(/^\//, ''));
        if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
      }
      if (p) await prisma.player.delete({ where: { id: p.id } });
    }
  });
});
