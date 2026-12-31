import { ApiError } from './errors.js';
import { pool, withTransaction } from './db.js';
import { isNonNegativeMoney, isPositiveInt } from './validation.js';

const UNIDADES_VENTA = ['kg', 'unidad'];

function esDecimalPositivo(value) {
  const text = String(value ?? '').trim();
  return /^\d{1,7}(\.\d{1,3})?$/.test(text) && Number(text) > 0;
}

function normalizarUnidades(value, campo = 'unidades') {
  const text = String(value ?? '').trim();
  if (!esDecimalPositivo(text)) {
    throw new ApiError(400, `${campo} inválidas (mayor a 0, hasta 3 decimales)`);
  }
  return text;
}

function normalizarPrecio(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  if (!isNonNegativeMoney(value)) throw new ApiError(400, 'Precio inválido');
  return String(value).trim();
}

function normalizarNombre(value, max = 150, etiqueta = 'Nombre') {
  const nombre = String(value ?? '').trim();
  if (!nombre || nombre.length > max) throw new ApiError(400, `${etiqueta} inválido`);
  return nombre;
}

function normalizarUnidadVenta(value) {
  if (!UNIDADES_VENTA.includes(value)) throw new ApiError(400, 'unidad_venta inválida');
  return value;
}

function normalizarActivo(value, defecto = 1) {
  if (value === undefined) return defecto;
  return value === true || value === 1 || value === '1' ? 1 : 0;
}

function normalizarIdCatalogo(value) {
  if (!isPositiveInt(value)) throw new ApiError(400, 'catalogo_producto_id inválido');
  return Number(value);
}

function normalizarInsumoId(value) {
  if (value === null || value === undefined || value === '') return null;
  if (!isPositiveInt(value)) throw new ApiError(400, 'insumo_id inválido');
  return Number(value);
}

function validarCatalogo(data, base = {}) {
  const nombre = normalizarNombre(data.nombre ?? base.nombre);
  const unidadVenta = normalizarUnidadVenta(data.unidad_venta ?? base.unidad_venta);
  const unidades = normalizarUnidades(
    data.unidades_que_descuenta ?? base.unidades_que_descuenta ?? '1',
    'unidades que descuenta'
  );
  const insumo = normalizarNombre(data.insumo_sugerido ?? base.insumo_sugerido, 120, 'Insumo sugerido');
  return { nombre, unidadVenta, unidades, insumo };
}

async function obtenerInsumoValido(conn, negocioId, insumoId) {
  if (insumoId === null) return null;
  const ejecutor = conn ?? pool;
  const [rows] = await ejecutor.query(
    'SELECT id FROM insumos WHERE negocio_id = ? AND id = ?',
    [negocioId, insumoId]
  );
  if (!rows[0]) throw new ApiError(400, 'Insumo inválido');
  return insumoId;
}

async function obtenerOCrearInsumo(conn, negocioId, nombre, unidad) {
  const [rows] = await conn.query(
    'SELECT id FROM insumos WHERE negocio_id = ? AND nombre = ?',
    [negocioId, nombre]
  );
  if (rows[0]) return Number(rows[0].id);
  try {
    const [result] = await conn.query(
      'INSERT INTO insumos (negocio_id, nombre, unidad) VALUES (?, ?, ?)',
      [negocioId, nombre, unidad]
    );
    return Number(result.insertId);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      const [again] = await conn.query(
        'SELECT id FROM insumos WHERE negocio_id = ? AND nombre = ?',
        [negocioId, nombre]
      );
      if (again[0]) return Number(again[0].id);
    }
    throw error;
  }
}

export async function listarCatalogo() {
  const [rows] = await pool.query(
    `SELECT id, nombre, unidad_venta, unidades_que_descuenta, insumo_sugerido, created_at, updated_at
     FROM catalogo_productos ORDER BY id`
  );
  return rows;
}

async function obtenerCatalogo(conn, id) {
  const [rows] = await conn.query(
    `SELECT id, nombre, unidad_venta, unidades_que_descuenta, insumo_sugerido, created_at, updated_at
     FROM catalogo_productos WHERE id = ?`,
    [id]
  );
  return rows[0] ?? null;
}

export async function crearCatalogoProducto(data) {
  const values = validarCatalogo(data);
  try {
    const [result] = await pool.query(
      `INSERT INTO catalogo_productos (nombre, unidad_venta, unidades_que_descuenta, insumo_sugerido)
       VALUES (?, ?, ?, ?)`,
      [values.nombre, values.unidadVenta, values.unidades, values.insumo]
    );
    return obtenerCatalogo(pool, result.insertId);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'Ya existe un producto de catálogo con ese nombre');
    }
    throw error;
  }
}

export async function actualizarCatalogoProducto(id, data) {
  if (!isPositiveInt(id)) throw new ApiError(400, 'id de catálogo inválido');
  const actual = await obtenerCatalogo(pool, Number(id));
  if (!actual) throw new ApiError(404, 'Producto de catálogo no encontrado');
  const values = validarCatalogo(data, actual);
  try {
    await pool.query(
      `UPDATE catalogo_productos
       SET nombre = ?, unidad_venta = ?, unidades_que_descuenta = ?, insumo_sugerido = ?
       WHERE id = ?`,
      [values.nombre, values.unidadVenta, values.unidades, values.insumo, Number(id)]
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'Ya existe un producto de catálogo con ese nombre');
    }
    throw error;
  }
  return obtenerCatalogo(pool, Number(id));
}

async function obtenerProducto(ejecutor, negocioId, id) {
  const [rows] = await ejecutor.query(
    `SELECT p.id, p.negocio_id, p.nombre, p.unidad_venta, p.precio, p.insumo_id,
            i.nombre AS insumo_nombre, p.catalogo_producto_id, c.nombre AS catalogo_nombre,
            p.unidades_por_venta, p.activo, p.creado_por_usuario_id, p.modificado_por_usuario_id,
            p.created_at, p.updated_at
     FROM productos p
     LEFT JOIN insumos i ON i.negocio_id = p.negocio_id AND i.id = p.insumo_id
     LEFT JOIN catalogo_productos c ON c.id = p.catalogo_producto_id
     WHERE p.negocio_id = ? AND p.id = ?`,
    [negocioId, id]
  );
  return rows[0] ?? null;
}

export async function listarProductos(negocioId) {
  const [rows] = await pool.query(
    `SELECT p.id, p.negocio_id, p.nombre, p.unidad_venta, p.precio, p.insumo_id,
            i.nombre AS insumo_nombre, p.catalogo_producto_id, c.nombre AS catalogo_nombre,
            p.unidades_por_venta, p.activo, p.creado_por_usuario_id, p.modificado_por_usuario_id,
            p.created_at, p.updated_at
     FROM productos p
     LEFT JOIN insumos i ON i.negocio_id = p.negocio_id AND i.id = p.insumo_id
     LEFT JOIN catalogo_productos c ON c.id = p.catalogo_producto_id
     WHERE p.negocio_id = ?
     ORDER BY p.id`,
    [negocioId]
  );
  return rows;
}

function validarProducto(data, base = {}) {
  const nombre = normalizarNombre(data.nombre ?? base.nombre);
  const unidadVenta = normalizarUnidadVenta(data.unidad_venta ?? base.unidad_venta);
  const precio = normalizarPrecio(data.precio !== undefined ? data.precio : base.precio);
  const unidadesPorVenta = normalizarUnidades(
    data.unidades_por_venta ?? base.unidades_por_venta ?? '1',
    'unidades por venta'
  );
  const insumoId = normalizarInsumoId(data.insumo_id !== undefined ? data.insumo_id : base.insumo_id);
  let activo = normalizarActivo(data.activo, base.activo !== undefined ? Number(base.activo) : 1);
  if (precio === null) {
    activo = 0;
  } else if (data.activo === undefined && base.precio === null && data.precio !== undefined) {
    activo = 1;
  }
  return { nombre, unidadVenta, precio, unidadesPorVenta, insumoId, activo };
}

export async function crearProducto({ negocioId, actorId, data }) {
  const values = validarProducto(data);
  await obtenerInsumoValido(null, negocioId, values.insumoId);
  try {
    const [result] = await pool.query(
      `INSERT INTO productos
        (negocio_id, nombre, unidad_venta, precio, insumo_id, catalogo_producto_id,
         unidades_por_venta, activo, creado_por_usuario_id, modificado_por_usuario_id)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
      [
        negocioId, values.nombre, values.unidadVenta, values.precio, values.insumoId,
        values.unidadesPorVenta, values.activo, actorId, actorId,
      ]
    );
    return obtenerProducto(pool, negocioId, Number(result.insertId));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'Ya existe un producto con ese nombre en el negocio');
    }
    throw error;
  }
}

export async function actualizarProducto({ negocioId, actorId, productoId, data }) {
  if (!isPositiveInt(productoId)) throw new ApiError(400, 'id de producto inválido');
  const actual = await obtenerProducto(pool, negocioId, Number(productoId));
  if (!actual) throw new ApiError(404, 'Producto no encontrado');
  const values = validarProducto(data, actual);
  await obtenerInsumoValido(null, negocioId, values.insumoId);
  try {
    await pool.query(
      `UPDATE productos
       SET nombre = ?, unidad_venta = ?, precio = ?, insumo_id = ?,
           unidades_por_venta = ?, activo = ?, modificado_por_usuario_id = ?
       WHERE negocio_id = ? AND id = ?`,
      [
        values.nombre, values.unidadVenta, values.precio, values.insumoId,
        values.unidadesPorVenta, values.activo, actorId, negocioId, Number(productoId),
      ]
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'Ya existe un producto con ese nombre en el negocio');
    }
    throw error;
  }
  return obtenerProducto(pool, negocioId, Number(productoId));
}

export async function agregarProductosDesdeCatalogo({ negocioId, actorId, items, catalogoIds }) {
  const rawItems = items !== undefined ? items : catalogoIds;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new ApiError(400, 'Elegí al menos un producto del catálogo');
  }
  const seleccion = [];
  const ids = new Set();
  for (const raw of rawItems) {
    const esObjeto = raw !== null && typeof raw === 'object';
    const id = normalizarIdCatalogo(esObjeto ? raw.catalogo_producto_id : raw);
    if (ids.has(id)) throw new ApiError(400, 'Producto de catálogo repetido');
    ids.add(id);
    const precio = esObjeto ? normalizarPrecio(raw.precio) : null;
    seleccion.push({ id, precio });
  }
  if (seleccion.length > 100) throw new ApiError(400, 'Demasiados productos en una sola operación');

  const catIds = seleccion.map((item) => item.id);
  return withTransaction(async (conn) => {
    const placeholders = catIds.map(() => '?').join(', ');
    const [catalogoRows] = await conn.query(
      `SELECT id, nombre, unidad_venta, unidades_que_descuenta, insumo_sugerido
       FROM catalogo_productos WHERE id IN (${placeholders})`,
      catIds
    );
    const porId = new Map(catalogoRows.map((row) => [Number(row.id), row]));
    if (porId.size !== seleccion.length) {
      throw new ApiError(404, 'Algún producto del catálogo no existe');
    }

    const creados = [];
    const existentes = [];
    for (const seleccionado of seleccion) {
      const id = seleccionado.id;
      const item = porId.get(id);
      const [existentesRows] = await conn.query(
        `SELECT id, nombre, catalogo_producto_id
         FROM productos
         WHERE negocio_id = ? AND (catalogo_producto_id = ? OR nombre = ?)
         LIMIT 1`,
        [negocioId, id, item.nombre]
      );
      const existente = existentesRows[0];
      if (existente) {
        const yaVinculado = existente.catalogo_producto_id !== null
          && Number(existente.catalogo_producto_id) === id;
        existentes.push({
          catalogo_producto_id: id,
          catalogo_nombre: item.nombre,
          producto_id: Number(existente.id),
          motivo: yaVinculado ? 'ya_vinculado' : 'nombre_existente',
        });
        continue;
      }

      const unidadInsumo = item.unidad_venta === 'unidad' ? 'unidad' : 'kg';
      const insumoId = await obtenerOCrearInsumo(conn, negocioId, item.insumo_sugerido, unidadInsumo);
      const [result] = await conn.query(
        `INSERT INTO productos
          (negocio_id, nombre, unidad_venta, precio, insumo_id, catalogo_producto_id,
           unidades_por_venta, activo, creado_por_usuario_id, modificado_por_usuario_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          negocioId, item.nombre, item.unidad_venta, seleccionado.precio, insumoId, id,
          item.unidades_que_descuenta, seleccionado.precio === null ? 0 : 1, actorId, actorId,
        ]
      );
      creados.push(await obtenerProducto(conn, negocioId, Number(result.insertId)));
    }
    return { creados, existentes };
  });
}

async function validarPromoItems(conn, negocioId, rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length < 2) {
    throw new ApiError(400, 'La promo debe tener al menos dos productos distintos');
  }
  const items = [];
  const vistos = new Set();
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') throw new ApiError(400, 'Ítem de promo inválido');
    if (!isPositiveInt(raw.producto_id)) throw new ApiError(400, 'Producto de promo inválido');
    const productoId = Number(raw.producto_id);
    if (vistos.has(productoId)) {
      throw new ApiError(400, 'No repitas un producto en la misma promo');
    }
    vistos.add(productoId);
    const cantidad = String(raw.cantidad ?? '').trim();
    if (!esDecimalPositivo(cantidad)) {
      throw new ApiError(400, 'Cantidad de promo inválida (mayor a 0, hasta 3 decimales)');
    }
    items.push({ productoId, cantidad });
  }

  const placeholders = items.map(() => '?').join(', ');
  const [productos] = await conn.query(
    `SELECT id, unidad_venta FROM productos
     WHERE negocio_id = ? AND id IN (${placeholders})`,
    [negocioId, ...items.map((item) => item.productoId)]
  );
  const porId = new Map(productos.map((row) => [Number(row.id), row]));
  if (porId.size !== items.length) {
    throw new ApiError(400, 'Algún producto de la promo no pertenece al negocio');
  }
  for (const item of items) {
    const producto = porId.get(item.productoId);
    if (producto.unidad_venta === 'unidad' && !/^\d+$/.test(item.cantidad)) {
      throw new ApiError(400, 'Los productos por unidad solo admiten cantidades enteras');
    }
  }
  return items;
}

async function obtenerPromo(ejecutor, negocioId, id) {
  const [rows] = await ejecutor.query(
    `SELECT id, negocio_id, nombre, precio, activo, creado_por_usuario_id,
            modificado_por_usuario_id, created_at, updated_at
     FROM promos WHERE negocio_id = ? AND id = ?`,
    [negocioId, id]
  );
  const promo = rows[0];
  if (!promo) return null;
  const [items] = await ejecutor.query(
    `SELECT pi.id, pi.producto_id, pr.nombre AS producto_nombre, pr.unidad_venta, pi.cantidad
     FROM promo_items pi
     JOIN productos pr ON pr.negocio_id = pi.negocio_id AND pr.id = pi.producto_id
     WHERE pi.negocio_id = ? AND pi.promo_id = ?
     ORDER BY pi.id`,
    [negocioId, id]
  );
  return { ...promo, items };
}

export async function listarPromos(negocioId) {
  const [promos] = await pool.query(
    `SELECT id, negocio_id, nombre, precio, activo, creado_por_usuario_id,
            modificado_por_usuario_id, created_at, updated_at
     FROM promos WHERE negocio_id = ? ORDER BY id`,
    [negocioId]
  );
  if (!promos.length) return [];
  const [items] = await pool.query(
    `SELECT pi.id, pi.promo_id, pi.producto_id, pr.nombre AS producto_nombre, pr.unidad_venta, pi.cantidad
     FROM promo_items pi
     JOIN productos pr ON pr.negocio_id = pi.negocio_id AND pr.id = pi.producto_id
     WHERE pi.negocio_id = ?
     ORDER BY pi.promo_id, pi.id`,
    [negocioId]
  );
  const porPromo = new Map();
  for (const item of items) {
    const key = Number(item.promo_id);
    if (!porPromo.has(key)) porPromo.set(key, []);
    porPromo.get(key).push({
      id: item.id,
      producto_id: item.producto_id,
      producto_nombre: item.producto_nombre,
      unidad_venta: item.unidad_venta,
      cantidad: item.cantidad,
    });
  }
  return promos.map((promo) => ({ ...promo, items: porPromo.get(Number(promo.id)) ?? [] }));
}

function validarPromo(data, base = {}) {
  const nombre = normalizarNombre(data.nombre ?? base.nombre);
  const precioRaw = data.precio !== undefined ? data.precio : base.precio;
  if (precioRaw === null || precioRaw === undefined || String(precioRaw).trim() === '' || !isNonNegativeMoney(precioRaw)) {
    throw new ApiError(400, 'Precio de promo inválido');
  }
  const precio = String(precioRaw).trim();
  const activo = normalizarActivo(data.activo, base.activo !== undefined ? Number(base.activo) : 1);
  return { nombre, precio, activo };
}

async function reemplazarPromoItems(conn, negocioId, promoId, items) {
  await conn.query('DELETE FROM promo_items WHERE negocio_id = ? AND promo_id = ?', [negocioId, promoId]);
  for (const item of items) {
    await conn.query(
      `INSERT INTO promo_items (negocio_id, promo_id, producto_id, cantidad)
       VALUES (?, ?, ?, ?)`,
      [negocioId, promoId, item.productoId, item.cantidad]
    );
  }
}

export async function crearPromo({ negocioId, actorId, data }) {
  const values = validarPromo(data);
  return withTransaction(async (conn) => {
    const items = await validarPromoItems(conn, negocioId, data.items);
    let result;
    try {
      [result] = await conn.query(
        `INSERT INTO promos
          (negocio_id, nombre, precio, activo, creado_por_usuario_id, modificado_por_usuario_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [negocioId, values.nombre, values.precio, values.activo, actorId, actorId]
      );
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ApiError(409, 'Ya existe una promo con ese nombre en el negocio');
      }
      throw error;
    }
    const promoId = Number(result.insertId);
    await reemplazarPromoItems(conn, negocioId, promoId, items);
    return obtenerPromo(conn, negocioId, promoId);
  });
}

export async function actualizarPromo({ negocioId, actorId, promoId, data }) {
  if (!isPositiveInt(promoId)) throw new ApiError(400, 'id de promo inválido');
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      'SELECT * FROM promos WHERE negocio_id = ? AND id = ?',
      [negocioId, Number(promoId)]
    );
    const actual = rows[0];
    if (!actual) throw new ApiError(404, 'Promo no encontrada');
    const values = validarPromo(data, actual);
    const items = data.items !== undefined
      ? await validarPromoItems(conn, negocioId, data.items)
      : null;
    try {
      await conn.query(
        `UPDATE promos
         SET nombre = ?, precio = ?, activo = ?, modificado_por_usuario_id = ?
         WHERE negocio_id = ? AND id = ?`,
        [values.nombre, values.precio, values.activo, actorId, negocioId, Number(promoId)]
      );
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ApiError(409, 'Ya existe una promo con ese nombre en el negocio');
      }
      throw error;
    }
    if (items) await reemplazarPromoItems(conn, negocioId, Number(promoId), items);
    return obtenerPromo(conn, negocioId, Number(promoId));
  });
}
