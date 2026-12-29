import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { pool } from '../db.js';
import { requireAuth, setSessionCookie, clearSessionCookie, signSession } from '../auth.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${String(req.body?.email ?? '').trim().toLowerCase()}`,
  message: { error: 'Demasiados intentos de login. Intentá más tarde.' },
});

router.post('/login', loginLimiter, async (req, res, next) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Email y contraseña son obligatorios' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.password_hash, u.activo, u.rol, u.negocio_id, n.estado AS negocio_estado
       FROM usuarios u
       LEFT JOIN negocios n ON n.id = u.negocio_id
       WHERE LOWER(u.email) = ?`,
      [email]
    );
    const user = rows[0];
    const valid = user ? await bcrypt.compare(password, user.password_hash) : false;

    if (!user || !valid) {
      return res.status(401).json({ error: 'Email o contraseña inválidos' });
    }
    if (!user.activo) {
      return res.status(403).json({ error: 'Usuario desactivado' });
    }
    if (user.rol !== 'superadmin' && (user.negocio_id === null || user.negocio_estado !== 'activo')) {
      return res.status(403).json({ error: 'El negocio no está activo' });
    }

    setSessionCookie(res, signSession(user.id));
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

router.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  return res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({
    id: req.auth.userId,
    nombre: req.auth.nombre,
    email: req.auth.email,
    rol: req.auth.rol,
    negocio_id: req.auth.negocioId,
    negocio_nombre: req.auth.negocioNombre,
  });
});

export default router;
