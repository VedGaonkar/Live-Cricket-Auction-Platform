import http from 'http';
import os from 'os';
import { CONFIG } from './config.js';
import { prisma } from './db.js';
import { createApp } from './app.js';
import { setupSocketIO } from './socket.js';
import { recoverPendingRandomizer } from './services/auctionEngine.js';
import { createBackupSnapshot } from './services/backupService.js';
import { seedDatabase } from './services/seedService.js';

function getLocalNetworkIps(): string[] {
  const interfaces = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] ?? []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips;
}

async function bootstrap() {
  const app = createApp();
  const server = http.createServer(app);
  setupSocketIO(server);

  // Ensure initial default data (6 teams, 30 demo players, settings, auctionState) exists if DB is empty
  await seedDatabase();
  // Recover any in-progress RNG draw if the server restarted mid-animation
  await recoverPendingRandomizer();

  // Periodic automatic local backup every 5 minutes during active server runtime
  const backupInterval = setInterval(() => {
    void createBackupSnapshot('auto', 'periodic').catch(() => {});
  }, 5 * 60 * 1000);
  backupInterval.unref();

  server.listen(CONFIG.port, CONFIG.host, () => {
    const ips = getLocalNetworkIps();
    console.log('===========================================================');
    console.log('  CRICKET AUCTION PLATFORM SERVER RUNNING');
    console.log(`  Local:   http://localhost:${CONFIG.port}`);
    for (const ip of ips) {
      console.log(`  Network: http://${ip}:${CONFIG.port}`);
    }
    console.log('  Interfaces:');
    console.log(`    Public Display: http://localhost:${CONFIG.port}/display`);
    console.log(`    Teams Overview: http://localhost:${CONFIG.port}/teams`);
    console.log(`    Admin Control:  http://localhost:${CONFIG.port}/admin`);
    console.log('===========================================================');
  });

  const shutdown = async () => {
    console.log('Shutting down server gracefully...');
    clearInterval(backupInterval);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
