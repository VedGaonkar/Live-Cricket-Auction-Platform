import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.resolve(ROOT_DIR, 'data');
export const UPLOADS_DIR = path.resolve(ROOT_DIR, 'uploads');
export const PLAYER_UPLOADS_DIR = path.resolve(UPLOADS_DIR, 'players');
export const TEAM_UPLOADS_DIR = path.resolve(UPLOADS_DIR, 'teams');
export const TOURNAMENT_UPLOADS_DIR = path.resolve(UPLOADS_DIR, 'tournament');
export const BACKUPS_DIR = path.resolve(ROOT_DIR, 'backups');
export const CLIENT_DIST_DIR = path.resolve(ROOT_DIR, 'client', 'dist');

export const CONFIG = {
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || '0.0.0.0',
  nodeEnv: process.env.NODE_ENV || 'development',
  adminUsername: process.env.ADMIN_USERNAME || 'admin',
  adminPassword: process.env.ADMIN_PASSWORD || 'cricket-auction-admin',
  jwtSecret: process.env.JWT_SECRET || 'local-tournament-auction-secret-key-2026-dev',
  corsOrigins: process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
    : [],
};
