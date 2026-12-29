import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, requireRole, requireNegocio } from '../auth.js';
import { isPositiveInt, isNonNegativeMoney } from '../validation.js';

const router = Router();
router.use(requireAuth, requireNegocio);

router.get('/productos', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, nombre, unidad_venta, precio, insumo_id, activo
       FROM productos WHERE negocio_id = ? ORDER BY id`,
      [req.auth.negocioId]
    );
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
});

router.patch('/productos/:id/precio', requireRole('dueno'), async (req, res, next) => {
  if (!isPositiveInt(req.params.id) || !isNonNegativeMoney(req.body?.precio)) {
    return res.status(400).json({ error: 'id o precio inválido' });
  }
  try {
    const [result] = await pool.query(
      'UPDATE productos SET precio = ? WHERE negocio_id = ? AND id = ?',
      [req.body.precio, req.auth.negocioId, req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

router.get('/compras', requireRole('dueno'), async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.fecha, c.insumo_id, i.nombre AS insumo, c.cantidad, c.costo_total
       FROM compras c
       JOIN insumos i ON i.negocio_id = c.negocio_id AND i.id = c.insumo_id
       WHERE c.negocio_id = ?
       ORDER BY c.fecha DESC, c.id DESC`,
      [req.auth.negocioId]
    );
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
});

router.get('/ventas', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, numero_pedido, origen, estado, medio_pago, subtotal,
              adicional_envio, total, pago_cadete, created_at
       FROM ventas WHERE negocio_id = ? ORDER BY id DESC LIMIT 50`,
      [req.auth.negocioId]
    );
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
});

export default router;
