import { pool } from './db.js';
import { normalizarFecha, listarVentasDia } from './ventas.js';

function decimalAMilesimas(valor) {
  const match = /^(\d{1,12})(?:\.(\d{1,3}))?$/.exec(String(valor ?? '').trim());
  if (!match) return 0n;
  return BigInt(match[1]) * 1000n + BigInt((match[2] ?? '').padEnd(3, '0') || '0');
}

function milesimasADecimal(milesimas) {
  const signo = milesimas < 0n ? '-' : '';
  const abs = milesimas < 0n ? -milesimas : milesimas;
  return `${signo}${abs / 1000n}.${String(abs % 1000n).padStart(3, '0')}`;
}

function montoACentavos(valor) {
  const match = /^(-?)(\d{1,12})(?:\.(\d{1,2}))?$/.exec(String(valor ?? '').trim());
  if (!match) return 0n;
  const abs = BigInt(match[2]) * 100n + BigInt((match[3] ?? '').padEnd(2, '0') || '0');
  return match[1] ? -abs : abs;
}

function centavosADecimal(centavos) {
  const signo = centavos < 0n ? '-' : '';
  const abs = centavos < 0n ? -centavos : centavos;
  return `${signo}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
}

function cantidadBaseVendida(cantidad, unidadVenta, unidadesPorVenta) {
  const cantidadMilli = decimalAMilesimas(cantidad);
  if (unidadVenta !== 'unidad') return cantidadMilli;
  const unidadesMilli = decimalAMilesimas(unidadesPorVenta ?? '1');
  return (cantidadMilli * unidadesMilli + 500n) / 1000n;
}

function unidadBaseDeInsumo(unidad) {
  return unidad === 'kg' || unidad === 'caja' ? 'kg' : 'unidad';
}

export async function obtenerResumenDia({ negocioId, fecha }) {
  const dia = normalizarFecha(fecha);
  const ventasDia = await listarVentasDia({ negocioId, fecha: dia });
  const totalVendido = montoACentavos(ventasDia.resumen.total_vendido);
  const pendienteCobro = montoACentavos(ventasDia.resumen.total_pendiente);

  const [compras] = await pool.query(
    `SELECT insumo_id, cantidad, costo_total
     FROM compras
     WHERE negocio_id = ? AND estado = 'confirmada'
       AND fecha >= ? AND fecha < DATE_ADD(?, INTERVAL 1 DAY)`,
    [negocioId, dia, dia]
  );
  let totalComprado = 0n;
  const compradoPorInsumo = new Map();
  for (const compra of compras) {
    totalComprado += montoACentavos(compra.costo_total);
    const key = Number(compra.insumo_id);
    compradoPorInsumo.set(
      key,
      (compradoPorInsumo.get(key) ?? 0n) + decimalAMilesimas(compra.cantidad)
    );
  }
  const ganancia = totalVendido - totalComprado;

  const [itemsProducto] = await pool.query(
    `SELECT vi.insumo_id, vi.descripcion, vi.cantidad, vi.unidad_venta, vi.unidades_por_venta
     FROM venta_items vi
     JOIN ventas v ON v.negocio_id = vi.negocio_id AND v.id = vi.venta_id
     WHERE v.negocio_id = ? AND v.estado = 'confirmada'
       AND v.created_at >= ? AND v.created_at < DATE_ADD(?, INTERVAL 1 DAY)
       AND vi.tipo = 'producto'`,
    [negocioId, dia, dia]
  );
  const [componentesPromo] = await pool.query(
    `SELECT vc.insumo_id, vc.descripcion, vc.cantidad, vc.unidad_venta, vc.unidades_por_venta
     FROM venta_item_componentes vc
     JOIN venta_items vi ON vi.negocio_id = vc.negocio_id AND vi.id = vc.venta_item_id
     JOIN ventas v ON v.negocio_id = vi.negocio_id AND v.id = vi.venta_id
     WHERE v.negocio_id = ? AND v.estado = 'confirmada'
       AND v.created_at >= ? AND v.created_at < DATE_ADD(?, INTERVAL 1 DAY)
       AND vi.tipo = 'promo'`,
    [negocioId, dia, dia]
  );

  const vendidoPorInsumo = new Map();
  const sinInsumo = new Set();
  for (const item of [...itemsProducto, ...componentesPromo]) {
    if (item.insumo_id === null || item.insumo_id === undefined) {
      if (item.descripcion) sinInsumo.add(item.descripcion);
      continue;
    }
    const key = Number(item.insumo_id);
    const cantidadBase = cantidadBaseVendida(item.cantidad, item.unidad_venta, item.unidades_por_venta);
    vendidoPorInsumo.set(key, (vendidoPorInsumo.get(key) ?? 0n) + cantidadBase);
  }

  const [insumos] = await pool.query(
    'SELECT id, nombre, unidad FROM insumos WHERE negocio_id = ? ORDER BY nombre, id',
    [negocioId]
  );

  return {
    fecha: dia,
    total_comprado: centavosADecimal(totalComprado),
    total_vendido: centavosADecimal(totalVendido),
    pendiente_cobro: centavosADecimal(pendienteCobro),
    ganancia_estimada: centavosADecimal(ganancia),
    por_insumo: insumos.map((insumo) => ({
      insumo_id: Number(insumo.id),
      insumo_nombre: insumo.nombre,
      unidad: unidadBaseDeInsumo(insumo.unidad),
      cantidad_comprada: milesimasADecimal(compradoPorInsumo.get(Number(insumo.id)) ?? 0n),
      cantidad_vendida: milesimasADecimal(vendidoPorInsumo.get(Number(insumo.id)) ?? 0n),
    })),
    productos_sin_insumo: [...sinInsumo],
  };
}
