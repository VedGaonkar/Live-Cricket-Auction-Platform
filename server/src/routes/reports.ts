import fs from 'fs';
import { Router } from 'express';
import multer from 'multer';
import { requireAdmin } from '../auth.js';
import {
  createBackupSnapshot,
  getBackupFilePath,
  listBackups,
  restoreFromBackupObject,
} from '../services/backupService.js';
import { generateAuctionCsvString, generateAuctionExcelBuffer } from '../services/exportService.js';
import { broadcastSnapshot } from '../socket.js';

const router = Router();
const uploadJson = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

router.get('/export/excel', async (_req, res, next) => {
  try {
    const buffer = await generateAuctionExcelBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="cricket-auction-results-${Date.now()}.xlsx"`
    );
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

router.get('/export/csv', async (_req, res, next) => {
  try {
    const csv = await generateAuctionCsvString();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="cricket-auction-results-${Date.now()}.csv"`
    );
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.get('/backups', requireAdmin, (_req, res, next) => {
  try {
    res.json(listBackups());
  } catch (err) {
    next(err);
  }
});

router.post('/backups', requireAdmin, async (_req, res, next) => {
  try {
    const meta = await createBackupSnapshot('manual');
    res.status(201).json(meta);
  } catch (err) {
    next(err);
  }
});

router.get('/backups/:filename/download', requireAdmin, (req, res, next) => {
  try {
    const filename = String(req.params.filename);
    const fullPath = getBackupFilePath(filename);
    res.download(fullPath);
  } catch (err) {
    next(err);
  }
});

router.post('/backups/:filename/restore', requireAdmin, async (req, res, next) => {
  try {
    const filename = String(req.params.filename);
    const fullPath = getBackupFilePath(filename);
    const raw = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
    await restoreFromBackupObject(raw);
    await broadcastSnapshot();
    res.json({ restored: true, filename });
  } catch (err) {
    next(err);
  }
});

router.post('/backups/upload-restore', requireAdmin, uploadJson.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Backup JSON file is required.' });
      return;
    }
    const raw = JSON.parse(req.file.buffer.toString('utf-8'));
    await restoreFromBackupObject(raw);
    await broadcastSnapshot();
    res.json({ restored: true });
  } catch (err) {
    next(err);
  }
});

export default router;
