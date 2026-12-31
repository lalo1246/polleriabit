import { ApiError } from './errors.js';
import { pool, withTransaction } from './db.js';
import { isPositiveInt } from './validation.js';

const MEDIOS_PAGO = ['sin_definir', 'efectivo', 'transferencia'];

function fechaHoyArgentina() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function normalizarFecha(value) {
  if (value === undefined || value === null || String(value).trim() === '') return fechaHoyArgentina();
  const texto = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) throw new ApiError(400, 'Fecha inválida');
  const fecha = new Date(`${texto}T12:00:00-03:00`);
  if (Number.isNaN(fecha.getTime())) throw new ApiError(400, 'Fecha inválida');
  const control = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(fecha);
  if (control !== texto) throw new ApiError(400, 'Fecha inválida');
  return texto;
}

function precioACentavos(valor) {
  const text = String(valor ?? '').trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new ApiError(500, 'Precio inválido en la base');
  const centavos = (match[2] ?? '').padEnd(2, '0');
  return BigInt(match[1]) * 100n + BigInt(centavos || '0');
}

function centavosADecimal(centavos) {
  return `${centavos / 100n}.${String(centavos % 100n).padStart(2, '0')}`;
}

function decimalAMilesimas(valor, etiqueta = 'Cantidad') {
  const text = String(valor ?? '').trim();
  const match = /^(\d{1,7})(?:\.(\d{1,3}))?$/.exec(text);
  if (!match) throw new ApiError(400, `${etiqueta} inválida`);
  const milesimas = (match[2] ?? '').padEnd(3, '0');
  return BigInt(match[1]) * 1000n + BigInt(milesimas || '0');
}

function milesimasADecimal(milesimas) {
  return `${milesimas / 1000n}.${String(milesimas % 1000n).padStart(3, '0')}`;
}

function cantidadVenta(rawCantidad, unidadVenta) {
  const texto = String(rawCantidad ?? '').trim();
  if (!texto) throw new ApiError(400, 'La cantidad es obligatoria');
  if (unidadVenta === 'unidad') {
    if (!/^\d{1,7}$/.test(texto) || Number(texto) <= 0) {
      throw new ApiError(400, 'Los productos por unidad solo admiten cantidades enteras mayores a 0');
    }
    const entero = BigInt(texto);
    return { cantidadDB: milesimasADecimal(entero * 1000n), milesimas: entero * 1000n };
  }
  if (!/^\d{1,7}(\.\d{1,3})?$/.test(texto) || Number(texto) <= 0) {
    throw new ApiError(400, 'Los productos por kg admiten hasta 3 decimales y deben ser mayores a 0');
  }
  const milesimas = decimalAMilesimas(texto, 'Cantidad');
  return { cantidadDB: milesimasADecimal(milesimas), milesimas };
}

function cantidadEntera(rawCantidad, etiqueta = 'La cantidad de promos') {
  const texto = String(rawCantidad ?? '').trim();
  if (!/^\d{1,7}$/.test(texto) || Number(texto) <= 0) {
    throw new ApiError(400, `${etiqueta} debe ser un entero mayor a 0`);
  }
  return BigInt(texto);
}

async function cargarItemsVentas(ejecutor, negocioId, ventaIds) {
  if (!ventaIds.length) return new Map();
  const placeholders = ventaIds.map(() => '?').join(', ');
  const [items] = await ejecutor.query(
    `SELECT id, venta_id, tipo, producto_id, promo_id, insumo_id, descripcion, cantidad,
            precio_unitario, importe, unidad_venta, unidades_por_venta
     FROM venta_items
     WHERE negocio_id = ? AND venta_id IN (${placeholders})
     ORDER BY id`,
    [negocioId, ...ventaIds]
  );
  const porVenta = new Map();
  for (const item of items) {
    const key = Number(item.venta_id);
    if (!porVenta.has(key)) porVenta.set(key, []);
    porVenta.get(key).push({ ...item, componentes: [] });
  }
  return porVenta;
}

async function cargarComponentes(ejecutor, negocioId, itemIds) {
  if (!itemIds.length) return new Map();
  const placeholders = itemIds.map(() => '?').join(', ');
  const [rows] = await ejecutor.query(
    `SELECT id, venta_item_id, producto_id, insumo_id, descripcion, cantidad,
            unidad_venta, unidades_por_venta
     FROM venta_item_componentes
     WHERE negocio_id = ? AND venta_item_id IN (${placeholders})
     ORDER BY id`,
    [negocioId, ...itemIds]
  );
  const porItem = new Map();
  for (const row of rows) {
    const key = Number(row.venta_item_id);
    if (!porItem.has(key)) porItem.set(key, []);
    porItem.get(key).push(row);
  }
  return porItem;
}

async function consultarVentas(ejecutor, { negocioId, where, params, order = 'v.id DESC', limit = null, includeComponents = false }) {
  const [ventas] = await ejecutor.query(
    `SELECT v.id, v.negocio_id, v.numero_pedido, v.cliente_id,
            COALESCE(c.nombre, 'Mostrador') AS cliente_nombre,
            v.usuario_id, u.nombre AS usuario_nombre, v.origen, v.estado,
            v.medio_pago, v.subtotal, v.adicional_envio, v.total, v.pago_cadete,
            v.anulada_at, v.anulada_por_usuario_id, au.nombre AS anulada_por_nombre,
            v.created_at, v.updated_at
     FROM ventas v
     LEFT JOIN clientes c ON c.negocio_id = v.negocio_id AND c.id = v.cliente_id
     LEFT JOIN usuarios u ON u.id = v.usuario_id
     LEFT JOIN usuarios au ON au.id = v.anulada_por_usuario_id
     WHERE v.negocio_id = ? AND ${where}
     ORDER BY ${order}
     ${limit ? `LIMIT ${Number(limit)}` : ''}`,
    [negocioId, ...params]
  );
  const ids = ventas.map((v) => Number(v.id));
  const itemsPorVenta = await cargarItemsVentas(ejecutor, negocioId, ids);
  if (includeComponents) {
    const itemIds = [];
    for (const items of itemsPorVenta.values()) {
      for (const item of items) itemIds.push(Number(item.id));
    }
    const componentesPorItem = await cargarComponentes(ejecutor, negocioId, itemIds);
    for (const items of itemsPorVenta.values()) {
      for (const item of items) {
        item.componentes = componentesPorItem.get(Number(item.id)) ?? [];
      }
    }
  }
  return ventas.map((venta) => ({
    ...venta,
    cliente_nombre: venta.cliente_nombre ?? 'Mostrador',
    items: itemsPorVenta.get(Number(venta.id)) ?? [],
  }));
}

export async function obtenerVentaDetalle(negocioId, ventaId, ejecutor = pool) {
  if (!isPositiveInt(ventaId)) throw new ApiError(400, 'id de venta inválido');
  const ventas = await consultarVentas(ejecutor, {
    negocioId,
    where: 'v.id = ?',
    params: [Number(ventaId)],
    includeComponents: true,
  });
  return ventas[0] ?? null;
}

export async function listarVentasDia({ negocioId, fecha }) {
  const dia = normalizarFecha(fecha);
  const ventas = await consultarVentas(pool, {
    negocioId,
    where: 'v.created_at >= ? AND v.created_at < DATE_ADD(?, INTERVAL 1 DAY)',
    params: [dia, dia],
  });
  let totalVendido = 0n;
  let totalPendiente = 0n;
  for (const venta of ventas) {
    if (venta.estado !== 'confirmada') continue;
    const total = precioACentavos(venta.total);
    totalVendido += total;
    if (venta.medio_pago === 'sin_definir') totalPendiente += total;
  }
  return {
    fecha: dia,
    resumen: {
      total_vendido: centavosADecimal(totalVendido),
      total_pendiente: centavosADecimal(totalPendiente),
    },
    ventas,
  };
}

export async function listarVentasCliente({ negocioId, clienteId }) {
  if (!isPositiveInt(clienteId)) throw new ApiError(400, 'id de cliente inválido');
  return consultarVentas(pool, {
    negocioId,
    where: 'v.cliente_id = ?',
    params: [Number(clienteId)],
    limit: 100,
  });
}

async function resolverItemsVenta(conn, negocioId, rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new ApiError(400, 'La venta debe tener al menos un ítem');
  }
  if (rawItems.length > 200) throw new ApiError(400, 'Demasiados ítems en la venta');

  const lineas = [];
  let subtotalCentavos = 0n;

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') throw new ApiError(400, 'Ítem de venta inválido');
    const tipo = raw.tipo;
    if (tipo === 'producto') {
      if (!isPositiveInt(raw.producto_id)) throw new ApiError(400, 'Producto inválido');
      const productoId = Number(raw.producto_id);
      const [rows] = await conn.query(
        `SELECT id, nombre, unidad_venta, precio, unidades_por_venta, activo, insumo_id
         FROM productos WHERE negocio_id = ? AND id = ?`,
        [negocioId, productoId]
      );
      const producto = rows[0];
      if (!producto) throw new ApiError(400, 'Producto inválido o de otro negocio');
      if (!Number(producto.activo)) throw new ApiError(400, `El producto ${producto.nombre} está inactivo`);
      if (producto.precio === null) throw new ApiError(400, `El producto ${producto.nombre} no tiene precio`);
      const cantidad = cantidadVenta(raw.cantidad, producto.unidad_venta);
      const precioCentavos = precioACentavos(producto.precio);
      const importeCentavos = (precioCentavos * cantidad.milesimas + 500n) / 1000n;
      subtotalCentavos += importeCentavos;
      lineas.push({
        tipo: 'producto',
        productoId,
        promoId: null,
        insumoId: producto.insumo_id,
        descripcion: producto.nombre,
        cantidadDB: cantidad.cantidadDB,
        precioUnitario: producto.precio,
        importe: centavosADecimal(importeCentavos),
        unidadVenta: producto.unidad_venta,
        unidadesPorVenta: producto.unidades_por_venta,
        componentes: [],
      });
    } else if (tipo === 'promo') {
      if (!isPositiveInt(raw.promo_id)) throw new ApiError(400, 'Promo inválida');
      const promoId = Number(raw.promo_id);
      const [rows] = await conn.query(
        'SELECT id, nombre, precio, activo FROM promos WHERE negocio_id = ? AND id = ?',
        [negocioId, promoId]
      );
      const promo = rows[0];
      if (!promo) throw new ApiError(400, 'Promo inválida o de otro negocio');
      if (!Number(promo.activo)) throw new ApiError(400, `La promo ${promo.nombre} está inactiva`);
      const cantidadPromos = cantidadEntera(raw.cantidad);
      const precioCentavos = precioACentavos(promo.precio);
      const importeCentavos = precioCentavos * cantidadPromos;
      subtotalCentavos += importeCentavos;

      const [componentesRows] = await conn.query(
        `SELECT pi.producto_id, pi.cantidad, p.nombre, p.unidad_venta, p.unidades_por_venta, p.insumo_id
         FROM promo_items pi
         JOIN productos p ON p.negocio_id = pi.negocio_id AND p.id = pi.producto_id
         WHERE pi.negocio_id = ? AND pi.promo_id = ?
         ORDER BY pi.id`,
        [negocioId, promoId]
      );
      if (!componentesRows.length) throw new ApiError(400, 'La promo no tiene productos configurados');
      const componentes = componentesRows.map((componente) => {
        const cantidadItem = decimalAMilesimas(componente.cantidad, 'Cantidad de componente');
        return {
          productoId: Number(componente.producto_id),
          insumoId: componente.insumo_id,
          descripcion: componente.nombre,
          cantidadDB: milesimasADecimal(cantidadItem * cantidadPromos),
          unidadVenta: componente.unidad_venta,
          unidadesPorVenta: componente.unidades_por_venta,
        };
      });
      lineas.push({
        tipo: 'promo',
        productoId: null,
        promoId,
        insumoId: null,
        descripcion: promo.nombre,
        cantidadDB: milesimasADecimal(cantidadPromos * 1000n),
        precioUnitario: promo.precio,
        importe: centavosADecimal(importeCentavos),
        unidadVenta: null,
        unidadesPorVenta: null,
        componentes,
      });
    } else {
      throw new ApiError(400, 'Tipo de ítem inválido');
    }
  }

  return {
    lineas,
    subtotal: centavosADecimal(subtotalCentavos),
    total: centavosADecimal(subtotalCentavos),
  };
}

export async function crearVenta({ negocioId, usuarioId, data }) {
  const medioPago = data.medio_pago ?? 'sin_definir';
  if (!MEDIOS_PAGO.includes(medioPago)) throw new ApiError(400, 'Medio de pago inválido');

  let clienteId = null;
  if (data.cliente_id !== null && data.cliente_id !== undefined && data.cliente_id !== '') {
    if (!isPositiveInt(data.cliente_id)) throw new ApiError(400, 'Cliente inválido');
    clienteId = Number(data.cliente_id);
  }

  return withTransaction(async (conn) => {
    if (clienteId !== null) {
      const [clientes] = await conn.query(
        'SELECT id FROM clientes WHERE negocio_id = ? AND id = ?',
        [negocioId, clienteId]
      );
      if (!clientes[0]) throw new ApiError(400, 'El cliente no pertenece al negocio');
    }

    const { lineas, subtotal, total } = await resolverItemsVenta(conn, negocioId, data.items);
    const [ventaResult] = await conn.query(
      `INSERT INTO ventas
        (negocio_id, cliente_id, usuario_id, origen, estado, medio_pago,
         subtotal, adicional_envio, total, pago_cadete)
       VALUES (?, ?, ?, 'web', 'confirmada', ?, ?, 0.00, ?, 0.00)`,
      [negocioId, clienteId, usuarioId, medioPago, subtotal, total]
    );
    const ventaId = Number(ventaResult.insertId);
    for (const linea of lineas) {
      const [itemResult] = await conn.query(
        `INSERT INTO venta_items
          (negocio_id, venta_id, tipo, producto_id, promo_id, insumo_id, descripcion, cantidad,
           precio_unitario, importe, unidad_venta, unidades_por_venta)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          negocioId, ventaId, linea.tipo, linea.productoId, linea.promoId, linea.insumoId,
          linea.descripcion, linea.cantidadDB, linea.precioUnitario, linea.importe,
          linea.unidadVenta, linea.unidadesPorVenta,
        ]
      );
      const ventaItemId = Number(itemResult.insertId);
      for (const componente of linea.componentes) {
        await conn.query(
          `INSERT INTO venta_item_componentes
            (negocio_id, venta_item_id, producto_id, insumo_id, descripcion, cantidad,
             unidad_venta, unidades_por_venta)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            negocioId, ventaItemId, componente.productoId, componente.insumoId,
            componente.descripcion, componente.cantidadDB, componente.unidadVenta,
            componente.unidadesPorVenta,
          ]
        );
      }
    }
    return obtenerVentaDetalle(negocioId, ventaId, conn);
  });
}

export async function cobrarVenta({ negocioId, ventaId, medioPago }) {
  if (!isPositiveInt(ventaId)) throw new ApiError(400, 'id de venta inválido');
  if (!['efectivo', 'transferencia'].includes(medioPago)) {
    throw new ApiError(400, 'El medio de pago debe ser efectivo o transferencia');
  }
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      'SELECT estado, medio_pago FROM ventas WHERE negocio_id = ? AND id = ? FOR UPDATE',
      [negocioId, Number(ventaId)]
    );
    const venta = rows[0];
    if (!venta) throw new ApiError(404, 'Venta no encontrada');
    if (venta.estado !== 'confirmada') throw new ApiError(409, 'No se puede cobrar una venta anulada');
    if (venta.medio_pago !== 'sin_definir') throw new ApiError(409, 'La venta ya fue cobrada');
    await conn.query(
      'UPDATE ventas SET medio_pago = ? WHERE negocio_id = ? AND id = ?',
      [medioPago, negocioId, Number(ventaId)]
    );
    return obtenerVentaDetalle(negocioId, Number(ventaId), conn);
  });
}

export async function anularVenta({ negocioId, usuarioId, ventaId }) {
  if (!isPositiveInt(ventaId)) throw new ApiError(400, 'id de venta inválido');
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      'SELECT estado FROM ventas WHERE negocio_id = ? AND id = ? FOR UPDATE',
      [negocioId, Number(ventaId)]
    );
    const venta = rows[0];
    if (!venta) throw new ApiError(404, 'Venta no encontrada');
    if (venta.estado === 'anulada') throw new ApiError(409, 'La venta ya está anulada');
    await conn.query(
      `UPDATE ventas
       SET estado = 'anulada', anulada_at = NOW(), anulada_por_usuario_id = ?
       WHERE negocio_id = ? AND id = ?`,
      [usuarioId, negocioId, Number(ventaId)]
    );
    return obtenerVentaDetalle(negocioId, Number(ventaId), conn);
  });
}
