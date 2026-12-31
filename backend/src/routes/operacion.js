import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, requireRole, requireNegocio } from '../auth.js';
import { isPositiveInt, isNonNegativeMoney } from '../validation.js';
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
router.use(requireAuth, requireNegocio);

router.get('/productos', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    return res.json(await listarProductos(req.auth.negocioId));
  } catch (error) {
    return next(error);
  }
});

router.post('/productos', requireRole('dueno'), async (req, res, next) => {
  try {
    const producto = await crearProducto({
      negocioId: req.auth.negocioId,
      actorId: req.auth.userId,
      data: req.body ?? {},
    });
    return res.status(201).json(producto);
  } catch (error) {
    return next(error);
  }
});

router.post('/productos/desde-catalogo', requireRole('dueno'), async (req, res, next) => {
  try {
    const resultado = await agregarProductosDesdeCatalogo({
      negocioId: req.auth.negocioId,
      actorId: req.auth.userId,
      items: req.body?.items ?? req.body?.catalogo_ids,
    });
    return res.status(201).json(resultado);
  } catch (error) {
    return next(error);
  }
});

router.patch('/productos/:id/precio', requireRole('dueno'), async (req, res, next) => {
  if (!isPositiveInt(req.params.id) || !isNonNegativeMoney(req.body?.precio)) {
    return res.status(400).json({ error: 'id o precio inválido' });
  }
  try {
    const producto = await actualizarProducto({
      negocioId: req.auth.negocioId,
      actorId: req.auth.userId,
      productoId: req.params.id,
      data: { precio: req.body.precio },
    });
    return res.json(producto);
  } catch (error) {
    return next(error);
  }
});

router.patch('/productos/:id', requireRole('dueno'), async (req, res, next) => {
  try {
    const producto = await actualizarProducto({
      negocioId: req.auth.negocioId,
      actorId: req.auth.userId,
      productoId: req.params.id,
      data: req.body ?? {},
    });
    return res.json(producto);
  } catch (error) {
    return next(error);
  }
});

router.get('/promos', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    return res.json(await listarPromos(req.auth.negocioId));
  } catch (error) {
    return next(error);
  }
});

router.post('/promos', requireRole('dueno'), async (req, res, next) => {
  try {
    const promo = await crearPromo({
      negocioId: req.auth.negocioId,
      actorId: req.auth.userId,
      data: req.body ?? {},
    });
    return res.status(201).json(promo);
  } catch (error) {
    return next(error);
  }
});

router.patch('/promos/:id', requireRole('dueno'), async (req, res, next) => {
  try {
    const promo = await actualizarPromo({
      negocioId: req.auth.negocioId,
      actorId: req.auth.userId,
      promoId: req.params.id,
      data: req.body ?? {},
    });
    return res.json(promo);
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
