import { Router } from 'express';
import {
  ADMIN_COOKIE_NAME,
  extractToken,
  signAdminToken,
  verifyAdminCredentials,
  verifyAdminToken,
} from '../auth.js';
import { CONFIG } from '../config.js';

const router = Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Username and password are required' });
    return;
  }
  if (!verifyAdminCredentials(username, password)) {
    res.status(401).json({ error: 'Invalid administrator credentials' });
    return;
  }
  const token = signAdminToken(username.trim());
  res.cookie(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: false, // Allow over local HTTP Wi-Fi network
    maxAge: 24 * 60 * 60 * 1000,
    path: '/',
  });
  res.json({ authenticated: true, username: username.trim(), token });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(ADMIN_COOKIE_NAME, { path: '/' });
  res.json({ authenticated: false });
});

router.get('/me', (req, res) => {
  const token = extractToken(req);
  if (!token) {
    res.json({ authenticated: false });
    return;
  }
  const payload = verifyAdminToken(token);
  if (!payload) {
    res.json({ authenticated: false });
    return;
  }
  res.json({ authenticated: true, username: payload.username });
});

// Expose non-sensitive network info for shareable URLs on local Wi-Fi
router.get('/network-info', (_req, res) => {
  res.json({ port: CONFIG.port });
});

export default router;
