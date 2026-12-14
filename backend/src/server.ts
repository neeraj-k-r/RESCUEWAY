import http from 'node:http';
import { Server } from 'socket.io';
import app from './app';
import { verifyDatabaseConnection } from './config/db';
import { env } from './config/env';
import { initializeSockets } from './sockets';
import { setIoInstance } from './sockets/ioRegistry';

async function startServer(): Promise<void> {
  try {
    await verifyDatabaseConnection();

    const httpServer = http.createServer(app);
    const io = new Server(httpServer, {
      cors: {
        origin: '*',
        methods: ['GET', 'POST', 'PATCH'],
      },
    });

    setIoInstance(io);
    initializeSockets(io);

    httpServer.listen(env.PORT, () => {
      console.log(`[Server] RescueWay HTTP + Socket.io listening on port ${env.PORT}`);
    });
  } catch (err) {
    console.error('[Startup] Failed to connect to PostgreSQL/PostGIS:', err);
    process.exit(1);
  }
}

startServer();
