import { Router } from 'express';
import { requireAdmin } from '../auth.js';
import {
  confirmSale,
  correctSale,
  getFullSnapshot,
  markUnsold,
  proceedToNextPlayer,
  resetEntireAuction,
  selectPlayerManually,
  setAuctionPaused,
  setAuctionPhase,
  startRandomizer,
  startReauctionRound,
  undoSale,
  updateLiveBid,
} from '../services/auctionEngine.js';

const router = Router();

// Public snapshot endpoint (initial load & fallback)
router.get('/state', async (_req, res, next) => {
  try {
    const snapshot = await getFullSnapshot();
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
});

// Admin-protected auction control endpoints
router.post('/phase', requireAdmin, async (req, res, next) => {
  try {
    const { phase } = req.body ?? {};
    const state = await setAuctionPhase(phase);
    res.json(state);
  } catch (err) {
    next(err);
  }
});

router.post('/pause', requireAdmin, async (req, res, next) => {
  try {
    const { isPaused } = req.body ?? {};
    const state = await setAuctionPaused(Boolean(isPaused));
    res.json(state);
  } catch (err) {
    next(err);
  }
});

router.post('/randomizer/start', requireAdmin, async (req, res, next) => {
  try {
    const skipTimer = Boolean(req.body?.skipTimer);
    const result = await startRandomizer({ skipTimer });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/select-player', requireAdmin, async (req, res, next) => {
  try {
    const playerId = Number(req.body?.playerId);
    const result = await selectPlayerManually(playerId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/bid', requireAdmin, async (req, res, next) => {
  try {
    const { currentBid, currentBiddingTeamId } = req.body ?? {};
    const state = await updateLiveBid({
      currentBid: Number(currentBid),
      currentBiddingTeamId:
        currentBiddingTeamId === undefined
          ? undefined
          : currentBiddingTeamId === null
          ? null
          : Number(currentBiddingTeamId),
    });
    res.json(state);
  } catch (err) {
    next(err);
  }
});

router.post('/sold', requireAdmin, async (req, res, next) => {
  try {
    const { playerId, teamId, amount } = req.body ?? {};
    const result = await confirmSale({
      playerId: playerId != null ? Number(playerId) : undefined,
      teamId: teamId != null ? Number(teamId) : undefined,
      amount: amount != null ? Number(amount) : undefined,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/unsold', requireAdmin, async (req, res, next) => {
  try {
    const { playerId } = req.body ?? {};
    const result = await markUnsold(playerId != null ? Number(playerId) : undefined);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/next', requireAdmin, async (_req, res, next) => {
  try {
    const state = await proceedToNextPlayer();
    res.json(state);
  } catch (err) {
    next(err);
  }
});

router.post('/undo', requireAdmin, async (req, res, next) => {
  try {
    const transactionId =
      req.body?.transactionId != null ? Number(req.body.transactionId) : undefined;
    const result = await undoSale(transactionId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/correct-sale', requireAdmin, async (req, res, next) => {
  try {
    const { playerId, newTeamId, newAmount } = req.body ?? {};
    const result = await correctSale({
      playerId: Number(playerId),
      newTeamId: Number(newTeamId),
      newAmount: Number(newAmount),
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/reauction/start', requireAdmin, async (_req, res, next) => {
  try {
    const result = await startReauctionRound();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/reset', requireAdmin, async (req, res, next) => {
  try {
    const { confirmation } = req.body ?? {};
    if (confirmation !== 'RESET AUCTION') {
      res.status(400).json({ error: 'Type "RESET AUCTION" exactly to confirm reset.' });
      return;
    }
    await resetEntireAuction();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
