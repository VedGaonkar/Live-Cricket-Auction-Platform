import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { CONFIG } from './config.js';
import { getFullSnapshot, registerStateChangeCallback } from './services/auctionEngine.js';

let io: SocketIOServer | null = null;

export function setupSocketIO(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: CONFIG.corsOrigins.length > 0 ? CONFIG.corsOrigins : true,
      credentials: true,
    },
    pingInterval: 10000,
    pingTimeout: 5000,
  });

  io.on('connection', async (socket) => {
    try {
      const snapshot = await getFullSnapshot();
      socket.emit('auction:sync', snapshot);
    } catch (err) {
      console.error('Socket initial sync error:', err);
    }

    socket.on('auction:request-sync', async () => {
      try {
        const snapshot = await getFullSnapshot();
        socket.emit('auction:sync', snapshot);
      } catch (err) {
        console.error('Socket manual sync error:', err);
      }
    });
  });

  registerStateChangeCallback(broadcastSnapshot);
  return io;
}

export async function broadcastSnapshot(): Promise<void> {
  if (!io) return;
  try {
    const snapshot = await getFullSnapshot();
    io.emit('auction:sync', snapshot);
  } catch (err) {
    console.error('Broadcast snapshot error:', err);
  }
}

export function getIO(): SocketIOServer | null {
  return io;
}
