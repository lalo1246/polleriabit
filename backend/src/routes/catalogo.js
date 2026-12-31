import { Router } from 'express';
import { requireAuth, requireRole } from '../auth.js';
import {
  listarCatalogo,
  crearCatalogoProducto,
  actualizarCatalogoProducto,
} from '../catalogo.js';

const router = Router();
router.use(requireAuth);

router.get('/catalogo-productos', async (_req, res, next) => {
  try {
    return res.json(await listarCatalogo());
  } catch (error) {
    return next(error);
  }
});

router.post('/catalogo-productos', requireRole('superadmin'), async (req, res, next) => {
  try {
    const producto = await crearCatalogoProducto(req.body ?? {});
    return res.status(201).json(producto);
  } catch (error) {
    return next(error);
  }
});

router.patch('/catalogo-productos/:id', requireRole('superadmin'), async (req, res, next) => {
  try {
    const producto = await actualizarCatalogoProducto(req.params.id, req.body ?? {});
    return res.json(producto);
  } catch (error) {
    return next(error);
  }
});

export default router;
