import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { requireAdmin } from '../auth.js';
import { TEAM_UPLOADS_DIR } from '../config.js';
import { prisma } from '../db.js';
import { AppError } from '../services/auctionEngine.js';
import { broadcastSnapshot } from '../socket.js';

const router = Router();

const logoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(TEAM_UPLOADS_DIR, { recursive: true });
    cb(null, TEAM_UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    cb(null, `team-${req.params.id}-${Date.now()}${ext}`);
  },
});

const uploadLogo = multer({
  storage: logoStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.get('/', async (_req, res, next) => {
  try {
    const teams = await prisma.team.findMany({
      orderBy: { slotNumber: 'asc' },
      include: {
        players: {
          where: { status: 'SOLD' },
          orderBy: { soldPrice: 'desc' },
        },
      },
    });
    res.json(teams);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.team.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Team not found.', 404);
    }

    const { name, shortCode, color, ownerName, coOwnerName } = req.body ?? {};
    const data: Record<string, unknown> = {};

    if (typeof name === 'string' && name.trim()) data.name = name.trim();
    if (typeof shortCode === 'string' && shortCode.trim()) {
      data.shortCode = shortCode.trim().toUpperCase().slice(0, 5);
    }
    if (typeof color === 'string' && color.trim()) data.color = color.trim();
    if (typeof ownerName === 'string' && ownerName.trim()) data.ownerName = ownerName.trim();
    if (coOwnerName !== undefined) {
      data.coOwnerName =
        typeof coOwnerName === 'string' && coOwnerName.trim() ? coOwnerName.trim() : null;
    }

    const updated = await prisma.team.update({ where: { id }, data });
    await broadcastSnapshot();
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/logo', requireAdmin, uploadLogo.single('logo'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.team.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Team not found.', 404);
    }
    if (!req.file) {
      throw new AppError('Logo file is required.', 400);
    }

    const logoUrl = `/uploads/teams/${req.file.filename}`;
    const updated = await prisma.team.update({
      where: { id },
      data: { logoUrl },
    });
    await broadcastSnapshot();
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
