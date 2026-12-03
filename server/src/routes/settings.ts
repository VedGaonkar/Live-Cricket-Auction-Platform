import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { requireAdmin } from '../auth.js';
import { TOURNAMENT_UPLOADS_DIR } from '../config.js';
import { prisma } from '../db.js';
import { broadcastSnapshot } from '../socket.js';

const router = Router();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(TOURNAMENT_UPLOADS_DIR, { recursive: true });
    cb(null, TOURNAMENT_UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    cb(null, `tournament-logo-${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.put('/', requireAdmin, async (req, res, next) => {
  try {
    const { name, subtitle, rngDurationMs, quickBidIncrements, soundEnabled, customRoles } =
      req.body ?? {};

    const updateData: Record<string, unknown> = {};
    if (typeof name === 'string' && name.trim()) updateData.name = name.trim();
    if (typeof subtitle === 'string') updateData.subtitle = subtitle.trim();
    if (rngDurationMs !== undefined) {
      const parsed = Math.max(1000, Math.min(15000, Math.trunc(Number(rngDurationMs))));
      if (Number.isFinite(parsed)) updateData.rngDurationMs = parsed;
    }
    if (Array.isArray(quickBidIncrements)) {
      const cleaned = quickBidIncrements
        .map((n) => Math.trunc(Number(n)))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (cleaned.length > 0) {
        updateData.quickBidIncrements = JSON.stringify(cleaned);
      }
    }
    if (typeof soundEnabled === 'boolean') {
      updateData.soundEnabled = soundEnabled;
    }
    if (Array.isArray(customRoles)) {
      const cleanedRoles = customRoles.map((r) => String(r).trim()).filter(Boolean);
      if (cleanedRoles.length > 0) {
        updateData.customRoles = JSON.stringify([...new Set(cleanedRoles)]);
      }
    }

    const updated = await prisma.tournamentSettings.upsert({
      where: { id: 1 },
      update: updateData,
      create: { id: 1, ...updateData },
    });

    await broadcastSnapshot();
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/logo', requireAdmin, upload.single('logo'), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Logo image file is required' });
      return;
    }
    const logoUrl = `/uploads/tournament/${req.file.filename}`;
    const updated = await prisma.tournamentSettings.upsert({
      where: { id: 1 },
      update: { logoUrl },
      create: { id: 1, logoUrl },
    });
    await broadcastSnapshot();
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
