import crypto from 'crypto';
import { prisma } from '../db.js';
import { createBackupSnapshot } from './backupService.js';

export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'AppError';
  }
}

export type BroadcastFn = () => Promise<void> | void;

let onStateChangeCallback: BroadcastFn | null = null;
let rngTimer: NodeJS.Timeout | null = null;

export function registerStateChangeCallback(cb: BroadcastFn | null): void {
  onStateChangeCallback = cb;
}

export function clearRngTimer(): void {
  if (rngTimer) {
    clearTimeout(rngTimer);
    rngTimer = null;
  }
}

async function notifyChange(): Promise<void> {
  if (onStateChangeCallback) {
    await onStateChangeCallback();
  }
}

function safeParseJsonArray<T>(raw: string | null | undefined, fallback: T[]): T[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export async function getFullSnapshot() {
  const [settingsRow, stateRow, teams, players, transactions, drawHistory] = await Promise.all([
    prisma.tournamentSettings.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    }),
    prisma.auctionState.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    }),
    prisma.team.findMany({
      orderBy: { slotNumber: 'asc' },
      include: {
        players: {
          where: { status: 'SOLD' },
          orderBy: { soldPrice: 'desc' },
        },
      },
    }),
    prisma.player.findMany({
      orderBy: { serialNumber: 'asc' },
      include: {
        team: {
          select: {
            id: true,
            slotNumber: true,
            name: true,
            shortCode: true,
            color: true,
            logoUrl: true,
          },
        },
      },
    }),
    prisma.auctionTransaction.findMany({
      orderBy: { id: 'desc' },
      take: 250,
      include: {
        player: {
          select: {
            id: true,
            serialNumber: true,
            formNumber: true,
            name: true,
            role: true,
            photoUrl: true,
          },
        },
        team: {
          select: {
            id: true,
            slotNumber: true,
            name: true,
            shortCode: true,
            color: true,
            logoUrl: true,
          },
        },
      },
    }),
    prisma.drawHistory.findMany({
      orderBy: { id: 'desc' },
      take: 250,
      include: {
        player: {
          select: {
            id: true,
            serialNumber: true,
            formNumber: true,
            name: true,
            role: true,
            status: true,
            photoUrl: true,
          },
        },
      },
    }),
  ]);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const currentPlayer = stateRow.currentPlayerId
    ? playerMap.get(stateRow.currentPlayerId) ?? null
    : null;
  const currentBiddingTeam = stateRow.currentBiddingTeamId
    ? teamMap.get(stateRow.currentBiddingTeamId) ?? null
    : null;
  const lastSaleTeam = stateRow.lastSaleTeamId
    ? teamMap.get(stateRow.lastSaleTeamId) ?? null
    : null;
  const lastSalePlayer = stateRow.lastSalePlayerId
    ? playerMap.get(stateRow.lastSalePlayerId) ?? null
    : null;

  const soldPlayers = players.filter((p) => p.status === 'SOLD');
  const unsoldPlayers = players.filter((p) => p.status === 'UNSOLD');
  const availablePlayers = players.filter((p) => p.status === 'AVAILABLE');

  const eligiblePlayers = players.filter((p) =>
    stateRow.isReauction
      ? p.status === 'UNSOLD' && !p.wasDrawnInRound
      : p.status === 'AVAILABLE' && !p.wasDrawnInRound
  );

  const totalAuctionAmount = soldPlayers.reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);
  const totalInitialBudget = teams.reduce((sum, t) => sum + t.startingBudget, 0);
  const totalRemainingBudget = teams.reduce((sum, t) => sum + t.remainingBudget, 0);

  const highestBidLeaderboard = [...soldPlayers]
    .sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0))
    .slice(0, 10);

  const highestSoldPlayer = highestBidLeaderboard[0] ?? null;

  const completedCount = stateRow.isReauction
    ? players.filter((p) => p.status === 'SOLD' || (p.status === 'UNSOLD' && p.wasDrawnInRound)).length
    : soldPlayers.length + unsoldPlayers.length;

  const progressPercent =
    players.length > 0 ? Math.round((soldPlayers.length / players.length) * 100) : 0;

  return {
    serverTime: Date.now(),
    settings: {
      ...settingsRow,
      quickBidIncrements: safeParseJsonArray<number>(
        settingsRow.quickBidIncrements,
        [50, 100, 200, 500]
      ),
      customRoles: safeParseJsonArray<string>(settingsRow.customRoles, [
        'Batsman',
        'Bowler',
        'All-rounder',
        'Wicketkeeper',
        'Wicketkeeper-Batsman',
      ]),
    },
    auctionState: {
      ...stateRow,
      currentPlayer,
      currentBiddingTeam,
      lastSaleTeam,
      lastSalePlayer,
    },
    teams,
    players,
    transactions,
    drawHistory,
    stats: {
      totalPlayers: players.length,
      soldCount: soldPlayers.length,
      unsoldCount: unsoldPlayers.length,
      availableCount: availablePlayers.length,
      eligibleInRoundCount: eligiblePlayers.length,
      completedInRoundCount: completedCount,
      totalAuctionAmount,
      totalInitialBudget,
      totalRemainingBudget,
      progressPercent,
      highestSoldPlayer,
      highestBidLeaderboard,
      eligibleSerials: eligiblePlayers.map((p) => p.serialNumber),
    },
  };
}

export async function completeRandomizerStage() {
  clearRngTimer();
  const state = await prisma.auctionState.findUnique({ where: { id: 1 } });
  if (!state || state.stage !== 'RANDOMIZING') return;

  await prisma.auctionState.update({
    where: { id: 1 },
    data: {
      stage: 'PLAYER_REVEAL',
    },
  });
  await notifyChange();
}

export function scheduleRngCompletion(durationMs: number): void {
  clearRngTimer();
  const delay = Math.max(100, durationMs);
  rngTimer = setTimeout(() => {
    void completeRandomizerStage();
  }, delay);
}

export async function recoverPendingRandomizer(): Promise<void> {
  const state = await prisma.auctionState.findUnique({ where: { id: 1 } });
  if (!state || state.stage !== 'RANDOMIZING') return;

  if (!state.rngStartedAt) {
    await completeRandomizerStage();
    return;
  }

  const elapsed = Date.now() - state.rngStartedAt.getTime();
  const remaining = state.rngDurationMs - elapsed;
  if (remaining <= 0) {
    await completeRandomizerStage();
  } else {
    scheduleRngCompletion(remaining);
  }
}

export async function setAuctionPhase(
  phase: 'WELCOME' | 'STARTING' | 'LIVE' | 'BREAK' | 'COMPLETED'
) {
  const valid = ['WELCOME', 'STARTING', 'LIVE', 'BREAK', 'COMPLETED'];
  if (!valid.includes(phase)) {
    throw new AppError(`Invalid auction phase: ${phase}`);
  }
  const updated = await prisma.auctionState.update({
    where: { id: 1 },
    data: { phase },
  });
  await notifyChange();
  return updated;
}

export async function setAuctionPaused(isPaused: boolean) {
  const updated = await prisma.auctionState.update({
    where: { id: 1 },
    data: { isPaused },
  });
  await notifyChange();
  return updated;
}

export async function startRandomizer(options?: { skipTimer?: boolean }) {
  const result = await prisma.$transaction(async (tx) => {
    const [state, settings] = await Promise.all([
      tx.auctionState.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } }),
      tx.tournamentSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } }),
    ]);

    if (state.isPaused) {
      throw new AppError('Auction is paused. Resume the auction before drawing a player.', 400);
    }
    if (state.stage === 'RANDOMIZING') {
      throw new AppError('Randomizer is already running.', 409);
    }

    const eligible = await tx.player.findMany({
      where: state.isReauction
        ? { status: 'UNSOLD', wasDrawnInRound: false }
        : { status: 'AVAILABLE', wasDrawnInRound: false },
      orderBy: { serialNumber: 'asc' },
    });

    if (eligible.length === 0) {
      throw new AppError(
        state.isReauction
          ? 'No unsold players remaining in this re-auction round.'
          : 'No available players remaining in the main auction round. You can start a re-auction for unsold players.',
        400
      );
    }

    const randomIndex = crypto.randomInt(0, eligible.length);
    const chosen = eligible[randomIndex];

    // Defensive double-check against already-sold invariant
    if (chosen.status === 'SOLD') {
      throw new AppError('Selected player is already sold.', 409);
    }

    const maxDraw = await tx.player.aggregate({ _max: { drawOrder: true } });
    const nextDrawOrder = (maxDraw._max.drawOrder ?? 0) + 1;

    await tx.player.update({
      where: { id: chosen.id },
      data: {
        wasDrawnInRound: true,
        drawOrder: nextDrawOrder,
      },
    });

    await tx.drawHistory.create({
      data: {
        playerId: chosen.id,
        serialNumber: chosen.serialNumber,
        roundNumber: state.roundNumber,
      },
    });

    const rngDurationMs = Math.max(1000, Math.min(15000, settings.rngDurationMs || 4000));
    const startedAt = new Date();

    const updatedState = await tx.auctionState.update({
      where: { id: 1 },
      data: {
        phase: 'LIVE',
        stage: options?.skipTimer ? 'PLAYER_REVEAL' : 'RANDOMIZING',
        currentPlayerId: chosen.id,
        currentBid: 0,
        currentBiddingTeamId: null,
        rngTargetSerial: chosen.serialNumber,
        rngStartedAt: startedAt,
        rngDurationMs,
      },
    });

    return { chosen, updatedState, rngDurationMs };
  });

  await notifyChange();
  if (!options?.skipTimer) {
    scheduleRngCompletion(result.rngDurationMs);
  }
  return result;
}

export async function selectPlayerManually(playerId: number) {
  clearRngTimer();
  const result = await prisma.$transaction(async (tx) => {
    const state = await tx.auctionState.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });

    if (state.isPaused) {
      throw new AppError('Auction is paused. Resume the auction before selecting a player.', 400);
    }

    const player = await tx.player.findUnique({ where: { id: playerId } });
    if (!player) {
      throw new AppError('Player not found.', 404);
    }
    if (player.status === 'SOLD') {
      throw new AppError('Cannot select an already SOLD player for live bidding. Use correction/undo instead.', 400);
    }

    const maxDraw = await tx.player.aggregate({ _max: { drawOrder: true } });
    const nextDrawOrder = player.drawOrder ?? (maxDraw._max.drawOrder ?? 0) + 1;

    if (!player.wasDrawnInRound) {
      await tx.player.update({
        where: { id: player.id },
        data: {
          wasDrawnInRound: true,
          drawOrder: nextDrawOrder,
        },
      });
      await tx.drawHistory.create({
        data: {
          playerId: player.id,
          serialNumber: player.serialNumber,
          roundNumber: state.roundNumber,
        },
      });
    }

    const updatedState = await tx.auctionState.update({
      where: { id: 1 },
      data: {
        phase: 'LIVE',
        stage: 'PLAYER_REVEAL',
        currentPlayerId: player.id,
        currentBid: 0,
        currentBiddingTeamId: null,
        rngTargetSerial: player.serialNumber,
        rngStartedAt: null,
      },
    });

    return { player, updatedState };
  });

  await notifyChange();
  return result;
}

export async function updateLiveBid(params: {
  currentBid: number;
  currentBiddingTeamId?: number | null;
}) {
  const bidAmount = Math.trunc(Number(params.currentBid));
  if (!Number.isFinite(bidAmount) || bidAmount < 0) {
    throw new AppError('Bid amount must be a non-negative integer.', 400);
  }

  const state = await prisma.auctionState.findUnique({ where: { id: 1 } });
  if (!state || !state.currentPlayerId) {
    throw new AppError('No player is currently on the auction podium.', 400);
  }
  if (state.stage !== 'PLAYER_REVEAL') {
    throw new AppError('Live bids can only be adjusted during the Player Reveal stage.', 400);
  }

  let teamId: number | null = state.currentBiddingTeamId ?? null;
  if (params.currentBiddingTeamId !== undefined) {
    if (params.currentBiddingTeamId === null) {
      teamId = null;
    } else {
      const team = await prisma.team.findUnique({ where: { id: params.currentBiddingTeamId } });
      if (!team) {
        throw new AppError('Selected bidding team does not exist.', 404);
      }
      teamId = team.id;
    }
  }

  // IMPORTANT: Updating a live bid never deducts from team budgets.
  const updated = await prisma.auctionState.update({
    where: { id: 1 },
    data: {
      currentBid: bidAmount,
      currentBiddingTeamId: teamId,
    },
  });

  await notifyChange();
  return updated;
}

export async function confirmSale(params: {
  playerId?: number;
  teamId?: number;
  amount?: number;
}) {
  clearRngTimer();

  const txResult = await prisma.$transaction(async (tx) => {
    const state = await tx.auctionState.findUnique({ where: { id: 1 } });
    if (!state) {
      throw new AppError('Auction state not initialized.', 500);
    }
    if (state.stage === 'RANDOMIZING') {
      throw new AppError('Cannot finalize sale while randomizer is running.', 400);
    }

    const targetPlayerId = params.playerId ?? state.currentPlayerId;
    if (!targetPlayerId) {
      throw new AppError('No active player selected to mark as SOLD.', 400);
    }

    const targetTeamId = params.teamId ?? state.currentBiddingTeamId;
    if (!targetTeamId) {
      throw new AppError('Please select a purchasing team before confirming the sale.', 400);
    }

    const finalAmount = Math.trunc(Number(params.amount ?? state.currentBid));
    if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
      throw new AppError('Final sold price must be greater than 0.', 400);
    }

    const [player, team] = await Promise.all([
      tx.player.findUnique({ where: { id: targetPlayerId } }),
      tx.team.findUnique({ where: { id: targetTeamId } }),
    ]);

    if (!player) {
      throw new AppError('Player not found.', 404);
    }
    if (!team) {
      throw new AppError('Purchasing team not found.', 404);
    }

    // Prevent duplicate sale / double submission
    if (player.status === 'SOLD') {
      throw new AppError(`Player ${player.name} (#${player.serialNumber}) is already SOLD.`, 409);
    }

    // Enforce budget accounting atomically
    const currentRemaining = team.startingBudget - team.amountSpent;
    if (finalAmount > currentRemaining) {
      throw new AppError(
        `Insufficient budget for ${team.name}. Remaining: ${currentRemaining}, Bid: ${finalAmount}.`,
        400
      );
    }

    const newAmountSpent = team.amountSpent + finalAmount;
    const newRemainingBudget = team.startingBudget - newAmountSpent;

    const updatedTeam = await tx.team.update({
      where: { id: team.id },
      data: {
        amountSpent: newAmountSpent,
        remainingBudget: newRemainingBudget,
      },
    });

    const updatedPlayer = await tx.player.update({
      where: { id: player.id },
      data: {
        status: 'SOLD',
        soldPrice: finalAmount,
        teamId: team.id,
        wasDrawnInRound: true,
      },
    });

    const transaction = await tx.auctionTransaction.create({
      data: {
        type: 'SALE',
        playerId: player.id,
        teamId: team.id,
        amount: finalAmount,
        roundNumber: state.roundNumber,
        note: `Sold ${player.name} (#${player.serialNumber}) to ${team.name} for ${finalAmount} pts`,
      },
    });

    const updatedState = await tx.auctionState.update({
      where: { id: 1 },
      data: {
        phase: 'LIVE',
        stage: 'SOLD',
        currentPlayerId: player.id,
        currentBid: finalAmount,
        currentBiddingTeamId: team.id,
        lastSaleTeamId: team.id,
        lastSaleAmount: finalAmount,
        lastSalePlayerId: player.id,
      },
    });

    return { updatedPlayer, updatedTeam, transaction, updatedState };
  });

  await notifyChange();
  // Fire-and-forget automatic local backup after every sale
  void createBackupSnapshot('auto', `sale-p${txResult.updatedPlayer.serialNumber}`).catch(() => {});
  return txResult;
}

export async function markUnsold(playerId?: number) {
  clearRngTimer();

  const result = await prisma.$transaction(async (tx) => {
    const state = await tx.auctionState.findUnique({ where: { id: 1 } });
    if (!state) {
      throw new AppError('Auction state not initialized.', 500);
    }
    if (state.stage === 'RANDOMIZING') {
      throw new AppError('Cannot mark UNSOLD while randomizer is running.', 400);
    }

    const targetPlayerId = playerId ?? state.currentPlayerId;
    if (!targetPlayerId) {
      throw new AppError('No active player selected to mark as UNSOLD.', 400);
    }

    const player = await tx.player.findUnique({ where: { id: targetPlayerId } });
    if (!player) {
      throw new AppError('Player not found.', 404);
    }
    if (player.status === 'SOLD') {
      throw new AppError('Cannot mark an already SOLD player as UNSOLD. Undo the sale first.', 409);
    }

    const updatedPlayer = await tx.player.update({
      where: { id: player.id },
      data: {
        status: 'UNSOLD',
        soldPrice: null,
        teamId: null,
        wasDrawnInRound: true,
      },
    });

    const transaction = await tx.auctionTransaction.create({
      data: {
        type: 'UNSOLD',
        playerId: player.id,
        teamId: null,
        amount: 0,
        roundNumber: state.roundNumber,
        note: `Marked ${player.name} (#${player.serialNumber}) UNSOLD`,
      },
    });

    const updatedState = await tx.auctionState.update({
      where: { id: 1 },
      data: {
        phase: 'LIVE',
        stage: 'UNSOLD',
        currentPlayerId: player.id,
        currentBid: 0,
        currentBiddingTeamId: null,
      },
    });

    return { updatedPlayer, transaction, updatedState };
  });

  await notifyChange();
  return result;
}

export async function proceedToNextPlayer() {
  clearRngTimer();
  const updated = await prisma.auctionState.update({
    where: { id: 1 },
    data: {
      stage: 'IDLE',
      currentPlayerId: null,
      currentBid: 0,
      currentBiddingTeamId: null,
      rngTargetSerial: null,
      rngStartedAt: null,
    },
  });
  await notifyChange();
  return updated;
}

export async function undoSale(transactionId?: number) {
  const result = await prisma.$transaction(async (tx) => {
    const state = await tx.auctionState.findUnique({ where: { id: 1 } });

    const saleTx = transactionId
      ? await tx.auctionTransaction.findUnique({ where: { id: transactionId } })
      : await tx.auctionTransaction.findFirst({
          where: { type: 'SALE', isUndone: false },
          orderBy: { id: 'desc' },
        });

    if (!saleTx) {
      throw new AppError('No active sale transaction found to undo.', 404);
    }
    if (saleTx.type !== 'SALE') {
      throw new AppError('Only SALE transactions can be undone.', 400);
    }
    if (saleTx.isUndone) {
      throw new AppError('This sale has already been undone.', 409);
    }
    if (!saleTx.teamId) {
      throw new AppError('Sale transaction is missing team reference.', 500);
    }

    const [player, team] = await Promise.all([
      tx.player.findUnique({ where: { id: saleTx.playerId } }),
      tx.team.findUnique({ where: { id: saleTx.teamId } }),
    ]);

    if (!player || !team) {
      throw new AppError('Associated player or team no longer exists.', 404);
    }

    // Use the player's actual current soldPrice/teamId in case a correction happened after the initial sale
    const activeTeamId = player.teamId ?? saleTx.teamId;
    const activeAmount = player.soldPrice ?? saleTx.amount;
    const activeTeam =
      activeTeamId === team.id
        ? team
        : await tx.team.findUnique({ where: { id: activeTeamId } });

    if (!activeTeam) {
      throw new AppError('Current assigned team not found.', 404);
    }

    const newAmountSpent = Math.max(0, activeTeam.amountSpent - activeAmount);
    const newRemainingBudget = activeTeam.startingBudget - newAmountSpent;

    await tx.team.update({
      where: { id: activeTeam.id },
      data: {
        amountSpent: newAmountSpent,
        remainingBudget: newRemainingBudget,
      },
    });

    const restoredStatus = state?.isReauction ? 'UNSOLD' : 'AVAILABLE';
    const updatedPlayer = await tx.player.update({
      where: { id: player.id },
      data: {
        status: restoredStatus,
        soldPrice: null,
        teamId: null,
        wasDrawnInRound: false,
      },
    });

    await tx.auctionTransaction.update({
      where: { id: saleTx.id },
      data: { isUndone: true },
    });

    const undoTx = await tx.auctionTransaction.create({
      data: {
        type: 'UNDO',
        playerId: player.id,
        teamId: activeTeam.id,
        amount: activeAmount,
        roundNumber: state?.roundNumber ?? saleTx.roundNumber,
        note: `Undid sale of ${player.name} (#${player.serialNumber}) from ${activeTeam.name} (${activeAmount} pts restored)`,
      },
    });

    // If the undone player is currently shown in SOLD stage on screen, return podium to PLAYER_REVEAL
    if (state && state.currentPlayerId === player.id && state.stage === 'SOLD') {
      await tx.auctionState.update({
        where: { id: 1 },
        data: {
          stage: 'PLAYER_REVEAL',
          currentBid: 0,
          currentBiddingTeamId: null,
          lastSalePlayerId: null,
          lastSaleTeamId: null,
          lastSaleAmount: null,
        },
      });
    }

    return { updatedPlayer, undoTx, restoredAmount: activeAmount, restoredTeamId: activeTeam.id };
  });

  await notifyChange();
  void createBackupSnapshot('auto', 'undo-sale').catch(() => {});
  return result;
}

export async function correctSale(params: {
  playerId: number;
  newTeamId: number;
  newAmount: number;
}) {
  const newAmount = Math.trunc(Number(params.newAmount));
  if (!Number.isFinite(newAmount) || newAmount <= 0) {
    throw new AppError('Corrected sold price must be greater than 0.', 400);
  }

  const result = await prisma.$transaction(async (tx) => {
    const state = await tx.auctionState.findUnique({ where: { id: 1 } });
    const player = await tx.player.findUnique({ where: { id: params.playerId } });
    if (!player) {
      throw new AppError('Player not found.', 404);
    }
    if (player.status !== 'SOLD' || !player.teamId || player.soldPrice == null) {
      throw new AppError('Only currently SOLD players can be corrected.', 400);
    }

    const oldTeamId = player.teamId;
    const oldAmount = player.soldPrice;

    const newTeam = await tx.team.findUnique({ where: { id: params.newTeamId } });
    if (!newTeam) {
      throw new AppError('Target team not found.', 404);
    }

    if (oldTeamId === newTeam.id) {
      const adjustedSpent = newTeam.amountSpent - oldAmount + newAmount;
      if (adjustedSpent < 0 || adjustedSpent > newTeam.startingBudget) {
        throw new AppError(
          `Insufficient budget for ${newTeam.name}. Available after refund: ${
            newTeam.remainingBudget + oldAmount
          }, New Amount: ${newAmount}.`,
          400
        );
      }
      await tx.team.update({
        where: { id: newTeam.id },
        data: {
          amountSpent: adjustedSpent,
          remainingBudget: newTeam.startingBudget - adjustedSpent,
        },
      });
    } else {
      const oldTeam = await tx.team.findUnique({ where: { id: oldTeamId } });
      if (!oldTeam) {
        throw new AppError('Previous team not found.', 404);
      }
      if (newAmount > newTeam.remainingBudget) {
        throw new AppError(
          `Insufficient budget for ${newTeam.name}. Remaining: ${newTeam.remainingBudget}, New Amount: ${newAmount}.`,
          400
        );
      }

      const oldTeamSpent = Math.max(0, oldTeam.amountSpent - oldAmount);
      await tx.team.update({
        where: { id: oldTeam.id },
        data: {
          amountSpent: oldTeamSpent,
          remainingBudget: oldTeam.startingBudget - oldTeamSpent,
        },
      });

      const newTeamSpent = newTeam.amountSpent + newAmount;
      await tx.team.update({
        where: { id: newTeam.id },
        data: {
          amountSpent: newTeamSpent,
          remainingBudget: newTeam.startingBudget - newTeamSpent,
        },
      });
    }

    const updatedPlayer = await tx.player.update({
      where: { id: player.id },
      data: {
        teamId: newTeam.id,
        soldPrice: newAmount,
      },
    });

    const correctionTx = await tx.auctionTransaction.create({
      data: {
        type: 'CORRECTION',
        playerId: player.id,
        teamId: newTeam.id,
        amount: newAmount,
        previousTeamId: oldTeamId,
        previousAmount: oldAmount,
        roundNumber: state?.roundNumber ?? 1,
        note: `Corrected ${player.name} (#${player.serialNumber}) from ${oldAmount} pts (team #${oldTeamId}) to ${newAmount} pts (${newTeam.name})`,
      },
    });

    if (state && state.currentPlayerId === player.id && state.stage === 'SOLD') {
      await tx.auctionState.update({
        where: { id: 1 },
        data: {
          currentBid: newAmount,
          currentBiddingTeamId: newTeam.id,
          lastSaleTeamId: newTeam.id,
          lastSaleAmount: newAmount,
        },
      });
    }

    return { updatedPlayer, correctionTx };
  });

  await notifyChange();
  void createBackupSnapshot('auto', 'correction').catch(() => {});
  return result;
}

export async function startReauctionRound() {
  clearRngTimer();
  const result = await prisma.$transaction(async (tx) => {
    const unsoldCount = await tx.player.count({ where: { status: 'UNSOLD' } });
    if (unsoldCount === 0) {
      throw new AppError('There are no UNSOLD players to re-auction.', 400);
    }

    const state = await tx.auctionState.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });

    await tx.player.updateMany({
      where: { status: 'UNSOLD' },
      data: { wasDrawnInRound: false },
    });

    const updatedState = await tx.auctionState.update({
      where: { id: 1 },
      data: {
        phase: 'LIVE',
        stage: 'IDLE',
        isReauction: true,
        roundNumber: state.roundNumber + 1,
        currentPlayerId: null,
        currentBid: 0,
        currentBiddingTeamId: null,
        rngTargetSerial: null,
        rngStartedAt: null,
      },
    });

    return { unsoldCount, updatedState };
  });

  await notifyChange();
  return result;
}

export async function resetEntireAuction() {
  clearRngTimer();
  // Create a safety backup right before wiping auction progress
  await createBackupSnapshot('auto', 'pre-reset').catch(() => {});

  await prisma.$transaction(async (tx) => {
    await tx.drawHistory.deleteMany();
    await tx.auctionTransaction.deleteMany();
    await tx.player.updateMany({
      data: {
        status: 'AVAILABLE',
        soldPrice: null,
        teamId: null,
        wasDrawnInRound: false,
        drawOrder: null,
      },
    });

    const teams = await tx.team.findMany();
    for (const t of teams) {
      await tx.team.update({
        where: { id: t.id },
        data: {
          amountSpent: 0,
          remainingBudget: t.startingBudget,
        },
      });
    }

    await tx.auctionState.upsert({
      where: { id: 1 },
      update: {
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
        lastSaleTeamId: null,
        lastSaleAmount: null,
        lastSalePlayerId: null,
      },
      create: {
        id: 1,
        phase: 'WELCOME',
        stage: 'IDLE',
        currentBid: 0,
        isPaused: false,
        roundNumber: 1,
        isReauction: false,
      },
    });
  });

  await notifyChange();
}
