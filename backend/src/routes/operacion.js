import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, requireRole, requireNegocio } from '../auth.js';
import { isPositiveInt, isNonNegativeMoney } from '../validation.js';
import {
  listarClientes,
  crearCliente,
  actualizarCliente,
  obtenerCliente,
} from '../clientes.js';
import {
  listarVentasDia,
  listarVentasCliente,
  obtenerVentaDetalle,
  crearVenta,
  cobrarVenta,
  anularVenta,
} from '../ventas.js';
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
    return res.json(await listarVentasDia({
      negocioId: req.auth.negocioId,
      fecha: req.query.fecha,
    }));
  } catch (error) {
    return next(error);
  }
});

router.post('/ventas', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    const venta = await crearVenta({
      negocioId: req.auth.negocioId,
      usuarioId: req.auth.userId,
      data: req.body ?? {},
    });
    return res.status(201).json(venta);
  } catch (error) {
    return next(error);
  }
});

router.get('/ventas/:id', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    const venta = await obtenerVentaDetalle(req.auth.negocioId, req.params.id);
    if (!venta) return res.status(404).json({ error: 'Venta no encontrada' });
    return res.json(venta);
  } catch (error) {
    return next(error);
  }
});

router.patch('/ventas/:id/medio-pago', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    const venta = await cobrarVenta({
      negocioId: req.auth.negocioId,
      ventaId: req.params.id,
      medioPago: req.body?.medio_pago,
    });
    return res.json(venta);
  } catch (error) {
    return next(error);
  }
});

router.patch('/ventas/:id/anular', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    const venta = await anularVenta({
      negocioId: req.auth.negocioId,
      usuarioId: req.auth.userId,
      ventaId: req.params.id,
    });
    return res.json(venta);
  } catch (error) {
    return next(error);
  }
});

router.get('/clientes', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    return res.json(await listarClientes({ negocioId: req.auth.negocioId, q: req.query.q }));
  } catch (error) {
    return next(error);
  }
});

router.post('/clientes', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    const cliente = await crearCliente({ negocioId: req.auth.negocioId, data: req.body ?? {} });
    return res.status(201).json(cliente);
  } catch (error) {
    return next(error);
  }
});

router.patch('/clientes/:id', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    const cliente = await actualizarCliente({
      negocioId: req.auth.negocioId,
      clienteId: req.params.id,
      data: req.body ?? {},
    });
    return res.json(cliente);
  } catch (error) {
    return next(error);
  }
});

router.get('/clientes/:id/ventas', requireRole('dueno', 'empleado'), async (req, res, next) => {
  try {
    const cliente = await obtenerCliente(req.auth.negocioId, req.params.id);
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado' });
    return res.json(await listarVentasCliente({
      negocioId: req.auth.negocioId,
      clienteId: req.params.id,
    }));
  } catch (error) {
    return next(error);
  }
});

export default router;
