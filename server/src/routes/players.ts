import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { requireAdmin } from '../auth.js';
import { PLAYER_UPLOADS_DIR } from '../config.js';
import { prisma } from '../db.js';
import { AppError } from '../services/auctionEngine.js';
import { generateSampleTemplateCsv, parsePlayersSpreadsheet } from '../services/exportService.js';
import { broadcastSnapshot } from '../socket.js';

const router = Router();

const photoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(PLAYER_UPLOADS_DIR, { recursive: true });
    cb(null, PLAYER_UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    const cleanBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    cb(null, `player-${cleanBase}-${Date.now()}${ext}`);
  },
});

const uploadPhoto = multer({
  storage: photoStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

router.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const role = typeof req.query.role === 'string' ? req.query.role.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const teamId = req.query.teamId ? Number(req.query.teamId) : undefined;

    const all = await prisma.player.findMany({
      orderBy: { serialNumber: 'asc' },
      include: { team: true },
    });

    const filtered = all.filter((p) => {
      if (role && role !== 'ALL' && p.role !== role) return false;
      if (status && status !== 'ALL' && p.status !== status) return false;
      if (teamId && p.teamId !== teamId) return false;
      if (search) {
        const hay = `${p.serialNumber} ${p.formNumber} ${p.name} ${p.role} ${p.fitness}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.json(filtered);
  } catch (err) {
    next(err);
  }
});

router.get('/template/csv', (_req, res) => {
  const csv = generateSampleTemplateCsv();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="player-import-template.csv"');
  res.send(csv);
});

router.post('/', requireAdmin, async (req, res, next) => {
  try {
    const { serialNumber, formNumber, name, role, fitness } = req.body ?? {};
    const serial = Math.trunc(Number(serialNumber));
    if (!Number.isInteger(serial) || serial <= 0) {
      throw new AppError('Serial Number must be a positive integer.', 400);
    }
    if (typeof name !== 'string' || !name.trim()) {
      throw new AppError('Player Name is required.', 400);
    }
    const existing = await prisma.player.findUnique({ where: { serialNumber: serial } });
    if (existing) {
      throw new AppError(`Duplicate Serial Number: #${serial} is already assigned to ${existing.name}.`, 409);
    }

    const created = await prisma.player.create({
      data: {
        serialNumber: serial,
        formNumber: typeof formNumber === 'string' && formNumber.trim() ? formNumber.trim() : `F-${serial}`,
        name: name.trim(),
        role: typeof role === 'string' && role.trim() ? role.trim() : 'Batsman',
        fitness: typeof fitness === 'string' ? fitness : 'Fit',
        status: 'AVAILABLE',
      },
    });
    await broadcastSnapshot();
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.player.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Player not found.', 404);
    }

    const { serialNumber, formNumber, name, role, fitness } = req.body ?? {};
    const data: Record<string, unknown> = {};

    if (serialNumber !== undefined) {
      const serial = Math.trunc(Number(serialNumber));
      if (!Number.isInteger(serial) || serial <= 0) {
        throw new AppError('Serial Number must be a positive integer.', 400);
      }
      if (serial !== existing.serialNumber) {
        const conflict = await prisma.player.findUnique({ where: { serialNumber: serial } });
        if (conflict && conflict.id !== id) {
          throw new AppError(`Duplicate Serial Number: #${serial} already belongs to ${conflict.name}.`, 409);
        }
        data.serialNumber = serial;
      }
    }
    if (typeof formNumber === 'string' && formNumber.trim()) data.formNumber = formNumber.trim();
    if (typeof name === 'string' && name.trim()) data.name = name.trim();
    if (typeof role === 'string' && role.trim()) data.role = role.trim();
    if (typeof fitness === 'string') data.fitness = fitness; // Preserve exact text entered by admin

    const updated = await prisma.player.update({ where: { id }, data });
    await broadcastSnapshot();
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const player = await prisma.player.findUnique({ where: { id } });
    if (!player) {
      throw new AppError('Player not found.', 404);
    }
    if (player.status === 'SOLD') {
      throw new AppError('Cannot delete a SOLD player. Undo the sale first.', 400);
    }

    const state = await prisma.auctionState.findUnique({ where: { id: 1 } });
    if (state?.currentPlayerId === id) {
      throw new AppError('Cannot delete the player currently on the live auction stage.', 400);
    }

    await prisma.player.delete({ where: { id } });
    await broadcastSnapshot();
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/photo', requireAdmin, uploadPhoto.single('photo'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const player = await prisma.player.findUnique({ where: { id } });
    if (!player) {
      throw new AppError('Player not found.', 404);
    }
    if (!req.file) {
      throw new AppError('Photo file is required.', 400);
    }

    const photoUrl = `/uploads/players/${req.file.filename}`;
    const updated = await prisma.player.update({
      where: { id },
      data: { photoUrl },
    });
    await broadcastSnapshot();
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/bulk-photos', requireAdmin, uploadPhoto.array('photos', 500), async (req, res, next) => {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      throw new AppError('No image files were uploaded.', 400);
    }

    const matchBy = typeof req.body?.matchBy === 'string' ? req.body.matchBy : 'auto';
    const players = await prisma.player.findMany();

    const bySerial = new Map<string, (typeof players)[number]>();
    const byForm = new Map<string, (typeof players)[number]>();

    for (const p of players) {
      bySerial.set(String(p.serialNumber), p);
      byForm.set(p.formNumber.trim().toLowerCase(), p);
      byForm.set(p.formNumber.trim().toLowerCase().replace(/[^a-z0-9]/g, ''), p);
    }

    const matched: Array<{ filename: string; playerId: number; playerName: string; serialNumber: number }> = [];
    const unmatched: string[] = [];

    for (const file of files) {
      const origExt = path.extname(file.originalname);
      const rawStem = path.basename(file.originalname, origExt).trim();
      const lowerStem = rawStem.toLowerCase();
      const alnumStem = lowerStem.replace(/[^a-z0-9]/g, '');
      const numericMatch = rawStem.match(/\d+/);

      let targetPlayer: (typeof players)[number] | undefined;

      if (matchBy === 'serial' || matchBy === 'auto') {
        targetPlayer =
          bySerial.get(rawStem) ??
          (numericMatch ? bySerial.get(String(Number(numericMatch[0]))) : undefined);
      }

      if (!targetPlayer && (matchBy === 'form' || matchBy === 'auto')) {
        targetPlayer = byForm.get(lowerStem) ?? byForm.get(alnumStem);
      }

      if (targetPlayer) {
        const photoUrl = `/uploads/players/${file.filename}`;
        await prisma.player.update({
          where: { id: targetPlayer.id },
          data: { photoUrl },
        });
        matched.push({
          filename: file.originalname,
          playerId: targetPlayer.id,
          playerName: targetPlayer.name,
          serialNumber: targetPlayer.serialNumber,
        });
      } else {
        // Remove orphaned file
        try {
          fs.unlinkSync(file.path);
        } catch {
          // ignore
        }
        unmatched.push(file.originalname);
      }
    }

    await broadcastSnapshot();
    res.json({
      totalUploaded: files.length,
      matchedCount: matched.length,
      unmatchedCount: unmatched.length,
      matched,
      unmatched,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/import', requireAdmin, uploadMemory.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError('Excel or CSV file is required.', 400);
    }
    const mode = req.body?.mode === 'upsert' ? 'upsert' : 'skip';
    const { rows, errors } = parsePlayersSpreadsheet(req.file.buffer);

    if (rows.length === 0 && errors.length > 0) {
      res.status(400).json({ error: 'No valid rows found in file.', errors });
      return;
    }

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const importErrors = [...errors];

    for (const row of rows) {
      const existing = await prisma.player.findUnique({
        where: { serialNumber: row.serialNumber },
      });
      if (existing) {
        if (mode === 'upsert') {
          await prisma.player.update({
            where: { id: existing.id },
            data: {
              formNumber: row.formNumber,
              name: row.name,
              role: row.role,
              fitness: row.fitness,
            },
          });
          updatedCount += 1;
        } else {
          skippedCount += 1;
          importErrors.push(
            `Serial #${row.serialNumber} (${row.name}) skipped: already exists (${existing.name})`
          );
        }
      } else {
        await prisma.player.create({
          data: {
            serialNumber: row.serialNumber,
            formNumber: row.formNumber,
            name: row.name,
            role: row.role,
            fitness: row.fitness,
            status: 'AVAILABLE',
          },
        });
        createdCount += 1;
      }
    }

    await broadcastSnapshot();
    res.json({
      totalRows: rows.length,
      createdCount,
      updatedCount,
      skippedCount,
      errors: importErrors,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
