import jwt from 'jsonwebtoken';
import { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { env } from '../config/env';
import { locationCache } from '../services/locationCache';
import { evaluateForwardYieldGeofence } from '../services/yieldAlertService';
import type { JwtPayload } from '../types';

const locationUpdateSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().min(0).max(360).optional().default(0),
});

interface AuthenticatedSocket extends Socket {
  user?: JwtPayload;
}

function extractToken(socket: Socket): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim().length > 0) {
    return authToken.startsWith('Bearer ') ? authToken.slice(7) : authToken;
  }

  const headerAuth = socket.handshake.headers.authorization;
  if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
    return headerAuth.slice(7);
  }

  return null;
}

export function initializeSockets(io: Server): void {
  // JWT authentication middleware on socket handshake
  io.use((socket: AuthenticatedSocket, next) => {
    const token = extractToken(socket);
    if (!token) {
      next(new Error('Unauthorized: Missing JWT token'));
      return;
    }

    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
      socket.user = decoded;
      next();
    } catch {
      next(new Error('Unauthorized: Invalid or expired JWT token'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    const user = socket.user;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    // Automatically join user-specific and role-specific rooms
    socket.join(`user:${user.userId}`);
    socket.join(`role:${user.role}`);
    console.log(`[Sockets] Connected ${user.role} (${user.userId}) -> rooms user:${user.userId}, role:${user.role}`);

    socket.on('location:update', async (payload: unknown) => {
      const parsed = locationUpdateSchema.safeParse(payload);
      if (!parsed.success) {
        socket.emit('location:error', {
          error: 'Invalid location:update payload',
          details: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const { lat, lng, heading } = parsed.data;
      try {
        const { entry, flushedToDb } = await locationCache.upsertLocation(
          user.userId,
          user.role,
          lat,
          lng,
          heading
        );

        socket.emit('location:ack', {
          updatedAt: entry.updatedAt,
          flushedToDb,
        });

        // Broadcast live driver telemetry and evaluate 1.2km forward yield geofence
        if (user.role === 'DRIVER') {
          io.to('role:CITIZEN')
            .to('role:POLICE')
            .to('role:HOSPITAL')
            .emit('ambulance:location', {
              driverId: user.userId,
              lat: entry.lat,
              lng: entry.lng,
              heading: entry.heading,
              updatedAt: entry.updatedAt,
            });

          await evaluateForwardYieldGeofence(user.userId, entry.lat, entry.lng);
        }
      } catch (err) {
        console.error('[Sockets] location:update failed:', err);
        socket.emit('location:error', { error: 'Failed to persist location update' });
      }
    });

    socket.on('disconnect', () => {
      console.log(`[Sockets] Disconnected ${user.role} (${user.userId})`);
    });
  });
}
