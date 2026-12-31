import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '../db.js';
import { requireAuth, requireRole, requireNegocio } from '../auth.js';
import { isEmail, isPositiveInt } from '../validation.js';
import { listarClientes, obtenerCliente } from '../clientes.js';
import { listarProveedores, obtenerProveedor } from '../proveedores.js';
import { listarCompras } from '../compras.js';
import { obtenerResumenDia } from '../resumen.js';
import { listarVentasDia, listarVentasCliente } from '../ventas.js';
import {
  listarProductos,
  crearProducto,
  actualizarProducto,
  agregarProductosDesdeCatalogo,
  listarPromos,
  crearPromo,
  actualizarPromo,
} from '../catalogo.js';

const router = Router();
router.use(requireAuth);

router.get('/negocios', requireRole('superadmin'), async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT n.id, n.nombre, n.estado,
              d.id AS dueno_id, d.nombre AS dueno_nombre, d.email AS dueno_email
       FROM negocios n
       LEFT JOIN usuarios d ON d.negocio_id = n.id AND d.rol = 'dueno'
       ORDER BY n.id`
    );
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
});

router.post('/negocios', requireRole('superadmin'), async (req, res, next) => {
  const nombre = String(req.body?.nombre ?? '').trim();
  const duenoNombre = String(req.body?.dueno?.nombre ?? '').trim();
  const duenoEmail = String(req.body?.dueno?.email ?? '').trim().toLowerCase();
  const duenoPassword = String(req.body?.dueno?.password ?? '');

  if (!nombre || nombre.length > 120) {
    return res.status(400).json({ error: 'Nombre de negocio inválido' });
  }
  if (!duenoNombre || duenoNombre.length > 120 || !isEmail(duenoEmail) || duenoPassword.length < 8) {
    return res.status(400).json({ error: 'Nombre, email o contraseña del dueño inválidos (mínimo 8 caracteres)' });
  }

  try {
    const passwordHash = await bcrypt.hash(duenoPassword, 12);
    const creado = await withTransaction(async (conn) => {
      const [negocioResult] = await conn.query(
        'INSERT INTO negocios (nombre, estado) VALUES (?, ?)',
        [nombre, 'activo']
      );
      const negocioId = Number(negocioResult.insertId);
      const [duenoResult] = await conn.query(
        `INSERT INTO usuarios (negocio_id, nombre, email, password_hash, rol, activo, debe_cambiar_password)
         VALUES (?, ?, ?, ?, 'dueno', 1, 1)`,
        [negocioId, duenoNombre, duenoEmail, passwordHash]
      );
      return {
        id: negocioId,
        nombre,
        estado: 'activo',
        dueno: { id: Number(duenoResult.insertId), nombre: duenoNombre, email: duenoEmail },
      };
    });
    return res.status(201).json(creado);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'El email del dueño ya está registrado' });
    }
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

async function cargarNegocio(req, res, next) {
  if (!isPositiveInt(req.params.id)) {
    return res.status(400).json({ error: 'id de negocio inválido' });
  }
  try {
    const [rows] = await pool.query(
      'SELECT id, nombre, estado FROM negocios WHERE id = ?',
      [req.params.id]
    );
    if (!rows[0]) {
      return res.status(404).json({ error: 'Negocio no encontrado' });
    }
    req.negocio = { id: Number(rows[0].id), nombre: rows[0].nombre, estado: rows[0].estado };
    return next();
  } catch (error) {
    return next(error);
  }
}

router.get('/negocios/:id', requireRole('superadmin'), cargarNegocio, async (req, res) => {
  return res.json(req.negocio);
});

router.get('/negocios/:id/usuarios', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, negocio_id, nombre, email, rol, activo, telegram_user_id
       FROM usuarios WHERE negocio_id = ? ORDER BY id`,
      [req.negocio.id]
    );
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
});

router.get('/negocios/:id/productos', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    return res.json(await listarProductos(req.negocio.id));
  } catch (error) {
    return next(error);
  }
});

router.post('/negocios/:id/productos', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    const producto = await crearProducto({
      negocioId: req.negocio.id,
      actorId: req.auth.userId,
      data: req.body ?? {},
    });
    return res.status(201).json(producto);
  } catch (error) {
    return next(error);
  }
});

router.post('/negocios/:id/productos/desde-catalogo', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    const resultado = await agregarProductosDesdeCatalogo({
      negocioId: req.negocio.id,
      actorId: req.auth.userId,
      items: req.body?.items ?? req.body?.catalogo_ids,
    });
    return res.status(201).json(resultado);
  } catch (error) {
    return next(error);
  }
});

router.patch('/negocios/:id/productos/:productoId', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    const producto = await actualizarProducto({
      negocioId: req.negocio.id,
      actorId: req.auth.userId,
      productoId: req.params.productoId,
      data: req.body ?? {},
    });
    return res.json(producto);
  } catch (error) {
    return next(error);
  }
});

router.get('/negocios/:id/promos', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    return res.json(await listarPromos(req.negocio.id));
  } catch (error) {
    return next(error);
  }
});

router.post('/negocios/:id/promos', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    const promo = await crearPromo({
      negocioId: req.negocio.id,
      actorId: req.auth.userId,
      data: req.body ?? {},
    });
    return res.status(201).json(promo);
  } catch (error) {
    return next(error);
  }
});

router.patch('/negocios/:id/promos/:promoId', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    const promo = await actualizarPromo({
      negocioId: req.negocio.id,
      actorId: req.auth.userId,
      promoId: req.params.promoId,
      data: req.body ?? {},
    });
    return res.json(promo);
  } catch (error) {
    return next(error);
  }
});

router.get('/negocios/:id/ventas', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    return res.json(await listarVentasDia({
      negocioId: req.negocio.id,
      fecha: req.query.fecha,
    }));
  } catch (error) {
    return next(error);
  }
});

router.get('/negocios/:id/clientes', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    return res.json(await listarClientes({ negocioId: req.negocio.id, q: req.query.q }));
  } catch (error) {
    return next(error);
  }
});

router.get('/negocios/:id/clientes/:clienteId/ventas', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    const cliente = await obtenerCliente(req.negocio.id, req.params.clienteId);
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado' });
    return res.json(await listarVentasCliente({
      negocioId: req.negocio.id,
      clienteId: req.params.clienteId,
    }));
  } catch (error) {
    return next(error);
  }
});

router.get('/negocios/:id/compras', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    return res.json(await listarCompras({
      negocioId: req.negocio.id,
      fecha: req.query.fecha,
      proveedorId: req.query.proveedor_id,
    }));
  } catch (error) {
    return next(error);
  }
});

router.get('/negocios/:id/proveedores', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    return res.json(await listarProveedores({ negocioId: req.negocio.id, q: req.query.q }));
  } catch (error) {
    return next(error);
  }
});

router.get('/negocios/:id/proveedores/:proveedorId/compras', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    const proveedor = await obtenerProveedor(req.negocio.id, req.params.proveedorId);
    if (!proveedor) return res.status(404).json({ error: 'Proveedor no encontrado' });
    return res.json(await listarCompras({
      negocioId: req.negocio.id,
      proveedorId: req.params.proveedorId,
    }));
  } catch (error) {
    return next(error);
  }
});

router.get('/negocios/:id/resumen', requireRole('superadmin'), cargarNegocio, async (req, res, next) => {
  try {
    return res.json(await obtenerResumenDia({
      negocioId: req.negocio.id,
      fecha: req.query.fecha,
    }));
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
      `INSERT INTO usuarios (negocio_id, nombre, email, password_hash, rol, activo, telegram_user_id, debe_cambiar_password)
       VALUES (?, ?, ?, ?, ?, 1, ?, 1)`,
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
