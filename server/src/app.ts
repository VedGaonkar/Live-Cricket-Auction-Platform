import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import {
  BACKUPS_DIR,
  CLIENT_DIST_DIR,
  CONFIG,
  DATA_DIR,
  PLAYER_UPLOADS_DIR,
  TEAM_UPLOADS_DIR,
  TOURNAMENT_UPLOADS_DIR,
  UPLOADS_DIR,
} from './config.js';
import { AppError } from './services/auctionEngine.js';
import authRoutes from './routes/auth.js';
import auctionRoutes from './routes/auction.js';
import playersRoutes from './routes/players.js';
import teamsRoutes from './routes/teams.js';
import settingsRoutes from './routes/settings.js';
import reportsRoutes from './routes/reports.js';

export function ensureRuntimeDirectories(): void {
  [
    DATA_DIR,
    BACKUPS_DIR,
    UPLOADS_DIR,
    PLAYER_UPLOADS_DIR,
    TEAM_UPLOADS_DIR,
    TOURNAMENT_UPLOADS_DIR,
  ].forEach((dir) => fs.mkdirSync(dir, { recursive: true }));
}

export function createApp() {
  ensureRuntimeDirectories();
  const app = express();

  app.use(
    cors({
      origin: CONFIG.corsOrigins.length > 0 ? CONFIG.corsOrigins : true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(cookieParser());

  // Static uploaded media (player photos, team logos, tournament logo)
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/auction', auctionRoutes);
  app.use('/api/players', playersRoutes);
  app.use('/api/teams', teamsRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/reports', reportsRoutes);

  // Serve built React frontend if available (single-server production & Wi-Fi mode)
  if (fs.existsSync(CLIENT_DIST_DIR)) {
    app.use(express.static(CLIENT_DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/') || req.path.startsWith('/socket.io/')) {
        next();
        return;
      }
      res.sendFile(path.join(CLIENT_DIST_DIR, 'index.html'));
    });
  }

  // Centralized error handler
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err instanceof AppError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      if (err instanceof Error) {
        console.error('Unhandled API error:', err);
        res.status(500).json({ error: err.message || 'Internal server error' });
        return;
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  );

  return app;
}
