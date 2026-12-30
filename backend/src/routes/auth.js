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
      `SELECT u.id, u.password_hash, u.activo, u.rol, u.negocio_id, u.sesion_version, n.estado AS negocio_estado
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

    setSessionCookie(res, signSession(user.id, user.sesion_version));
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${req.auth?.userId ?? 'sin-sesion'}`,
  message: { error: 'Demasiados intentos de cambio de contraseña. Intentá más tarde.' },
});

router.post('/password', requireAuth, passwordLimiter, async (req, res, next) => {
  const actual = String(req.body?.password_actual ?? '');
  const nueva = String(req.body?.password_nueva ?? '');
  const repetida = String(req.body?.password_repetida ?? '');

  if (!actual || !nueva || !repetida) {
    return res.status(400).json({ error: 'Contraseña actual, nueva y repetición son obligatorias' });
  }
  if (nueva.length < 8) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres' });
  }
  if (nueva !== repetida) {
    return res.status(400).json({ error: 'La nueva contraseña y la repetición no coinciden' });
  }
  if (nueva === actual) {
    return res.status(400).json({ error: 'La nueva contraseña debe ser distinta de la actual' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT password_hash, sesion_version FROM usuarios WHERE id = ?',
      [req.auth.userId]
    );
    const user = rows[0];
    if (!user) {
      return res.status(401).json({ error: 'Sesión inválida' });
    }
    if (!(await bcrypt.compare(actual, user.password_hash))) {
      return res.status(400).json({ error: 'La contraseña actual es incorrecta' });
    }
    if (await bcrypt.compare(nueva, user.password_hash)) {
      return res.status(400).json({ error: 'La nueva contraseña debe ser distinta de la actual' });
    }

    const hash = await bcrypt.hash(nueva, 12);
    const version = Number(user.sesion_version) + 1;
    const [result] = await pool.query(
      `UPDATE usuarios
       SET password_hash = ?, debe_cambiar_password = 0, sesion_version = ?
       WHERE id = ? AND sesion_version = ?`,
      [hash, version, req.auth.userId, user.sesion_version]
    );
    if (result.affectedRows === 0) {
      return res.status(409).json({ error: 'La contraseña ya fue cambiada en otra sesión. Ingresá nuevamente.' });
    }

    setSessionCookie(res, signSession(req.auth.userId, version));
    return res.json({ ok: true, debe_cambiar_password: false });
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
    debe_cambiar_password: req.auth.debeCambiarPassword,
  });
});

export default router;
