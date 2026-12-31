import express from 'express';
import cookieParser from 'cookie-parser';
import { pool } from './db.js';
import { ApiError } from './errors.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import catalogoRoutes from './routes/catalogo.js';
import operacionRoutes from './routes/operacion.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res, next) => {
    try {
      await pool.query('SELECT 1');
      return res.json({ status: 'ok', database: 'ok' });
    } catch (error) {
      return next(error);
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api', adminRoutes);
  app.use('/api', catalogoRoutes);
  app.use('/api', operacionRoutes);

  app.use((_req, res) => res.status(404).json({ error: 'No encontrado' }));

  app.use((error, _req, res, _next) => {
    if (error instanceof ApiError) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'JSON inválido' });
    }
    console.error(error);
    return res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}
