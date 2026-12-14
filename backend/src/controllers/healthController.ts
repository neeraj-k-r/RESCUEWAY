import { Request, Response } from 'express';
import { pool } from '../config/db';

export async function getHealth(_req: Request, res: Response): Promise<void> {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({
      status: 'ok',
      service: 'rescueway-backend',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: 'degraded',
      service: 'rescueway-backend',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
}
