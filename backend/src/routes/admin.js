import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { requireAuth, requireRole, requireNegocio } from '../auth.js';
import { isEmail, isPositiveInt } from '../validation.js';

const router = Router();
router.use(requireAuth);

router.get('/negocios', requireRole('superadmin'), async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, nombre, estado FROM negocios ORDER BY id');
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
});

router.post('/negocios', requireRole('superadmin'), async (req, res, next) => {
  const nombre = String(req.body?.nombre ?? '').trim();
  const estado = req.body?.estado ?? 'activo';

  if (!nombre || nombre.length > 120 || !['activo', 'suspendido'].includes(estado)) {
    return res.status(400).json({ error: 'Nombre o estado inválido' });
  }

  try {
    const [result] = await pool.query(
      'INSERT INTO negocios (nombre, estado) VALUES (?, ?)',
      [nombre, estado]
    );
    return res.status(201).json({ id: Number(result.insertId), nombre, estado });
  } catch (error) {
    return next(error);
  }
});

router.patch('/negocios/:id/estado', requireRole('superadmin'), async (req, res, next) => {
  const estado = req.body?.estado;
  if (!isPositiveInt(req.params.id) || !['activo', 'suspendido'].includes(estado)) {
    return res.status(400).json({ error: 'id o estado inválido' });
  }
  try {
    const [result] = await pool.query(
      'UPDATE negocios SET estado = ? WHERE id = ?',
      [estado, req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Negocio no encontrado' });
    }
    return res.json({ id: Number(req.params.id), estado });
  } catch (error) {
    return next(error);
  }
});

router.post('/usuarios', requireRole('superadmin', 'dueno'), async (req, res, next) => {
  const bodyRol = req.body?.rol ?? (req.auth.rol === 'dueno' ? 'empleado' : null);
  const nombre = String(req.body?.nombre ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const telegramUserId = req.body?.telegram_user_id ?? null;

  if (!['dueno', 'empleado'].includes(bodyRol)) {
    return res.status(403).json({ error: 'Rol no permitido' });
  }
  if (req.auth.rol === 'superadmin' && bodyRol !== 'dueno') {
    return res.status(403).json({ error: 'El superadmin solo crea dueños' });
  }
  if (req.auth.rol === 'dueno' && bodyRol !== 'empleado') {
    return res.status(403).json({ error: 'El dueño solo crea empleados' });
  }

  let negocioId = req.auth.negocioId;
  if (req.auth.rol === 'superadmin') {
    if (!isPositiveInt(req.body?.negocio_id)) {
      return res.status(400).json({ error: 'negocio_id válido es obligatorio' });
    }
    negocioId = Number(req.body.negocio_id);
  }

  if (!nombre || nombre.length > 120 || !isEmail(email) || password.length < 8) {
    return res.status(400).json({ error: 'Nombre, email o contraseña inválidos (mínimo 8 caracteres)' });
  }
  if (telegramUserId !== null && !isPositiveInt(telegramUserId)) {
    return res.status(400).json({ error: 'telegram_user_id inválido' });
  }

  try {
    const [negocios] = await pool.query('SELECT id, estado FROM negocios WHERE id = ?', [negocioId]);
    if (!negocios[0]) {
      return res.status(404).json({ error: 'Negocio no encontrado' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const [result] = await pool.query(
      `INSERT INTO usuarios (negocio_id, nombre, email, password_hash, rol, activo, telegram_user_id)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [negocioId, nombre, email, passwordHash, bodyRol, telegramUserId]
    );
    return res.status(201).json({
      id: Number(result.insertId),
      negocio_id: negocioId,
      nombre,
      email,
      rol: bodyRol,
      activo: 1,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email o telegram_user_id ya registrado' });
    }
    return next(error);
  }
});

router.get('/usuarios', requireRole('dueno'), requireNegocio, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, negocio_id, nombre, email, rol, activo, telegram_user_id
       FROM usuarios WHERE negocio_id = ? ORDER BY id`,
      [req.auth.negocioId]
    );
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
});

router.patch('/usuarios/:id/activo', requireRole('dueno'), requireNegocio, async (req, res, next) => {
  const activo = req.body?.activo;
  if (activo !== true && activo !== false && activo !== 1 && activo !== 0) {
    return res.status(400).json({ error: 'activo debe ser booleano' });
  }
  if (!isPositiveInt(req.params.id)) {
    return res.status(400).json({ error: 'id inválido' });
  }

  try {
    const [result] = await pool.query(
      `UPDATE usuarios SET activo = ?
       WHERE negocio_id = ? AND id = ? AND rol = 'empleado' AND id <> ?`,
      [activo ? 1 : 0, req.auth.negocioId, req.params.id, req.auth.userId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Empleado no encontrado' });
    }
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
