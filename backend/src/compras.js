import { ApiError } from './errors.js';
import { pool, withTransaction } from './db.js';
import { isNonNegativeMoney, isPositiveInt } from './validation.js';
import { normalizarFecha } from './ventas.js';

const PRESENTACIONES_POR_BASE = {
  kg: ['kg', 'caja'],
  unidad: ['unidad', 'maple'],
};

function esDecimalPositivo(value) {
  const texto = String(value ?? '').trim();
  return /^\d{1,7}(\.\d{1,3})?$/.test(texto) && Number(texto) > 0;
}

function decimalAMilesimas(value, etiqueta = 'Cantidad') {
  const texto = String(value ?? '').trim();
  const match = /^(\d{1,7})(?:\.(\d{1,3}))?$/.exec(texto);
  if (!match) throw new ApiError(400, `${etiqueta} inválida`);
  return BigInt(match[1]) * 1000n + BigInt((match[2] ?? '').padEnd(3, '0') || '0');
}

function milesimasADecimal(milesimas) {
  return `${milesimas / 1000n}.${String(milesimas % 1000n).padStart(3, '0')}`;
}

function montoACentavos(valor) {
  const texto = String(valor ?? '').trim();
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(texto);
  if (!match) throw new ApiError(400, 'Costo total inválido');
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0') || '0');
}

function escaladosADecimal(valor, decimales) {
  const factor = 10n ** BigInt(decimales);
  return `${valor / factor}.${String(valor % factor).padStart(decimales, '0')}`;
}

function unidadBaseDeInsumo(unidad) {
  return unidad === 'kg' || unidad === 'caja' ? 'kg' : 'unidad';
}

function costoPorUnidadBase(totalCentavos, cantidadBaseMilesimas) {
  const escalado = (totalCentavos * 100000n + cantidadBaseMilesimas / 2n) / cantidadBaseMilesimas;
  return escaladosADecimal(escalado, 4);
}

function validarCantidadEnvases(raw, presentacion) {
  const texto = String(raw ?? '').trim();
  if (!texto) throw new ApiError(400, 'La cantidad es obligatoria');
  if (presentacion === 'kg') {
    if (!esDecimalPositivo(texto)) {
      throw new ApiError(400, 'La cantidad en kg debe ser mayor a 0 y tener hasta 3 decimales');
    }
  } else if (!/^\d{1,7}$/.test(texto) || Number(texto) <= 0) {
    throw new ApiError(400, 'La cantidad de envases o unidades debe ser un entero mayor a 0');
  }
  return decimalAMilesimas(texto, 'Cantidad');
}

function validarContenido(raw, presentacion) {
  if (presentacion === 'kg' || presentacion === 'unidad') return 1000n;
  const texto = String(raw ?? '').trim();
  if (!esDecimalPositivo(texto)) {
    throw new ApiError(400, 'El contenido por envase debe ser mayor a 0');
  }
  return decimalAMilesimas(texto, 'Contenido por envase');
}

async function obtenerCompra(ejecutor, negocioId, compraId) {
  const [rows] = await ejecutor.query(
    `SELECT c.id, c.negocio_id, c.proveedor_id, p.nombre AS proveedor_nombre,
            c.fecha, c.insumo_id, i.nombre AS insumo, i.nombre AS insumo_nombre,
            c.presentacion, c.cantidad_envases, c.contenido_por_envase,
            c.cantidad, c.cantidad AS cantidad_base, c.unidad_base,
            c.costo_total, c.costo_unitario_base, c.estado,
            c.anulada_at, c.anulada_por_usuario_id, c.created_at
     FROM compras c
     LEFT JOIN proveedores p ON p.negocio_id = c.negocio_id AND p.id = c.proveedor_id
     JOIN insumos i ON i.negocio_id = c.negocio_id AND i.id = c.insumo_id
     WHERE c.negocio_id = ? AND c.id = ?`,
    [negocioId, compraId]
  );
  return rows[0] ?? null;
}

export async function listarCompras({ negocioId, fecha, proveedorId }) {
  const condiciones = ['c.negocio_id = ?'];
  const params = [negocioId];
  if (fecha !== undefined && fecha !== null && String(fecha).trim() !== '') {
    const dia = normalizarFecha(fecha);
    condiciones.push('c.fecha >= ? AND c.fecha < DATE_ADD(?, INTERVAL 1 DAY)');
    params.push(dia, dia);
  }
  if (proveedorId !== undefined && proveedorId !== null && String(proveedorId).trim() !== '') {
    if (!isPositiveInt(proveedorId)) throw new ApiError(400, 'proveedor_id inválido');
    condiciones.push('c.proveedor_id = ?');
    params.push(Number(proveedorId));
  }
  const [rows] = await pool.query(
    `SELECT c.id, c.negocio_id, c.proveedor_id, p.nombre AS proveedor_nombre,
            c.fecha, c.insumo_id, i.nombre AS insumo, i.nombre AS insumo_nombre,
            c.presentacion, c.cantidad_envases, c.contenido_por_envase,
            c.cantidad, c.cantidad AS cantidad_base, c.unidad_base,
            c.costo_total, c.costo_unitario_base, c.estado,
            c.anulada_at, c.anulada_por_usuario_id, c.created_at
     FROM compras c
     LEFT JOIN proveedores p ON p.negocio_id = c.negocio_id AND p.id = c.proveedor_id
     JOIN insumos i ON i.negocio_id = c.negocio_id AND i.id = c.insumo_id
     WHERE ${condiciones.join(' AND ')}
     ORDER BY c.fecha DESC, c.id DESC
     LIMIT 200`,
    params
  );
  return rows;
}

export async function crearCompra({ negocioId, data }) {
  if (!isPositiveInt(data.insumo_id)) throw new ApiError(400, 'Insumo inválido');
  const insumoId = Number(data.insumo_id);
  if (!data.proveedor_id && data.proveedor_id !== 0) {
    // proveedor opcional
  }
  let proveedorId = null;
  if (data.proveedor_id !== null && data.proveedor_id !== undefined && data.proveedor_id !== '') {
    if (!isPositiveInt(data.proveedor_id)) throw new ApiError(400, 'Proveedor inválido');
    proveedorId = Number(data.proveedor_id);
  }
  if (!isNonNegativeMoney(data.costo_total)) throw new ApiError(400, 'Costo total inválido');
  const dia = normalizarFecha(data.fecha);

  const [insumos] = await pool.query(
    'SELECT id, nombre, unidad FROM insumos WHERE negocio_id = ? AND id = ?',
    [negocioId, insumoId]
  );
  const insumo = insumos[0];
  if (!insumo) throw new ApiError(400, 'El insumo no existe o pertenece a otro negocio');

  if (proveedorId !== null) {
    const [proveedores] = await pool.query(
      'SELECT id FROM proveedores WHERE negocio_id = ? AND id = ?',
      [negocioId, proveedorId]
    );
    if (!proveedores[0]) throw new ApiError(400, 'El proveedor no existe o pertenece a otro negocio');
  }

  const unidadBase = unidadBaseDeInsumo(insumo.unidad);
  const presentacion = data.presentacion;
  if (!PRESENTACIONES_POR_BASE[unidadBase].includes(presentacion)) {
    throw new ApiError(400, `Presentación inválida para un insumo medido en ${unidadBase}`);
  }
  const cantidadEnvasesMilesimas = validarCantidadEnvases(data.cantidad_envases, presentacion);
  const contenidoMilesimas = validarContenido(data.contenido_por_envase, presentacion);
  const cantidadBaseMilesimas = (cantidadEnvasesMilesimas * contenidoMilesimas + 500n) / 1000n;
  if (cantidadBaseMilesimas <= 0n) throw new ApiError(400, 'La cantidad total debe ser mayor a 0');
  const cantidadBase = milesimasADecimal(cantidadBaseMilesimas);
  const costoTotalCentavos = montoACentavos(data.costo_total);
  const costoTotal = escaladosADecimal(costoTotalCentavos, 2);
  const costoUnitario = costoPorUnidadBase(costoTotalCentavos, cantidadBaseMilesimas);

  const [result] = await pool.query(
    `INSERT INTO compras
      (negocio_id, proveedor_id, fecha, insumo_id, presentacion, cantidad_envases,
       contenido_por_envase, cantidad, unidad_base, costo_total, costo_unitario_base, estado)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmada')`,
    [
      negocioId, proveedorId, `${dia} 12:00:00`, insumoId, presentacion,
      milesimasADecimal(cantidadEnvasesMilesimas), milesimasADecimal(contenidoMilesimas),
      cantidadBase, unidadBase, costoTotal, costoUnitario,
    ]
  );
  return obtenerCompra(pool, negocioId, Number(result.insertId));
}

export async function anularCompra({ negocioId, usuarioId, compraId }) {
  if (!isPositiveInt(compraId)) throw new ApiError(400, 'id de compra inválido');
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      'SELECT estado FROM compras WHERE negocio_id = ? AND id = ? FOR UPDATE',
      [negocioId, Number(compraId)]
    );
    const compra = rows[0];
    if (!compra) throw new ApiError(404, 'Compra no encontrada');
    if (compra.estado === 'anulada') throw new ApiError(409, 'La compra ya está anulada');
    await conn.query(
      `UPDATE compras
       SET estado = 'anulada', anulada_at = NOW(), anulada_por_usuario_id = ?
       WHERE negocio_id = ? AND id = ?`,
      [usuarioId, negocioId, Number(compraId)]
    );
    return obtenerCompra(conn, negocioId, Number(compraId));
  });
}
