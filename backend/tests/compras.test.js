import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

if (!process.env.MYSQL_ROOT_PASSWORD) {
  throw new Error('MYSQL_ROOT_PASSWORD es obligatorio para crear polleriabit_test');
}

process.env.MYSQL_DATABASE = 'polleriabit_test';
process.env.MYSQL_USER = 'root';
process.env.MYSQL_PASSWORD = process.env.MYSQL_ROOT_PASSWORD;
process.env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL = 'true';

const { createApp } = await import('../src/app.js');
const { pool } = await import('../src/db.js');
const { resetTestDatabase } = await import('./setup.js');

const testPassword = 'TestPass123!';
let server;
let baseUrl;
let superadmin;
let duenoA;
let duenoB;
let empleadoA;
let negocioA;
let negocioB;
let polloInsumo;
let patitasInsumo;
let huevoInsumo;
let polloProducto;
let huevoDocena;
let productoSinInsumo;
let promoHuevos;
let polloInsumoB;

async function api(path, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  const setCookie = response.headers.get('set-cookie');
  return { status: response.status, data, cookie: setCookie ? setCookie.split(';')[0] : null };
}

async function login(email) {
  return api('/api/auth/login', { method: 'POST', body: { email, password: testPassword } });
}

async function insertUser(negocioId, rol, nombre, email) {
  const hash = await bcrypt.hash(testPassword, 8);
  const [result] = await pool.query(
    `INSERT INTO usuarios (negocio_id, nombre, email, password_hash, rol, activo)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [negocioId, nombre, email, hash, rol]
  );
  return { id: Number(result.insertId), email, rol, negocioId };
}

async function insertInsumo(negocioId, nombre, unidad) {
  const [result] = await pool.query(
    'INSERT INTO insumos (negocio_id, nombre, unidad) VALUES (?, ?, ?)',
    [negocioId, nombre, unidad]
  );
  return { id: Number(result.insertId), nombre, unidad };
}

async function insertProducto(negocioId, { nombre, unidad = 'kg', precio = '1000.00', unidades = '1', insumoId = null }) {
  const [result] = await pool.query(
    `INSERT INTO productos
      (negocio_id, nombre, unidad_venta, precio, insumo_id, unidades_por_venta, activo)
     VALUES (?, ?, ?, ?, ?, ?, 1)`,
    [negocioId, nombre, unidad, precio, insumoId, unidades]
  );
  return { id: Number(result.insertId), nombre };
}

async function crearCompra(cookie, body) {
  return api('/api/compras', { method: 'POST', cookie, body });
}

before(async () => {
  await resetTestDatabase();
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  superadmin = await insertUser(null, 'superadmin', 'Super', 'super@test.local');
  const [na] = await pool.query("INSERT INTO negocios (nombre, estado) VALUES ('Negocio A', 'activo')");
  negocioA = Number(na.insertId);
  const [nb] = await pool.query("INSERT INTO negocios (nombre, estado) VALUES ('Negocio B', 'activo')");
  negocioB = Number(nb.insertId);
  duenoA = await insertUser(negocioA, 'dueno', 'Dueno A', 'duenoa@test.local');
  duenoB = await insertUser(negocioB, 'dueno', 'Dueno B', 'duenob@test.local');
  empleadoA = await insertUser(negocioA, 'empleado', 'Empleado A', 'empleadoa@test.local');

  polloInsumo = await insertInsumo(negocioA, 'Pollo', 'kg');
  patitasInsumo = await insertInsumo(negocioA, 'Patitas', 'kg');
  huevoInsumo = await insertInsumo(negocioA, 'Huevo', 'unidad');
  polloInsumoB = await insertInsumo(negocioB, 'Pollo B', 'kg');

  polloProducto = await insertProducto(negocioA, {
    nombre: 'Pollo entero', unidad: 'kg', precio: '4500.00', insumoId: polloInsumo.id,
  });
  huevoDocena = await insertProducto(negocioA, {
    nombre: 'Huevo docena', unidad: 'unidad', precio: '250.00', unidades: '12', insumoId: huevoInsumo.id,
  });
  productoSinInsumo = await insertProducto(negocioA, {
    nombre: 'Producto sin insumo', unidad: 'kg', precio: '1000.00', insumoId: null,
  });

  const [promoResult] = await pool.query(
    "INSERT INTO promos (negocio_id, nombre, precio, activo) VALUES (?, 'Combo huevos', 5000.00, 1)",
    [negocioA]
  );
  const promoId = Number(promoResult.insertId);
  await pool.query(
    'INSERT INTO promo_items (negocio_id, promo_id, producto_id, cantidad) VALUES (?, ?, ?, 1.000)',
    [negocioA, promoId, huevoDocena.id]
  );
  await pool.query(
    'INSERT INTO promo_items (negocio_id, promo_id, producto_id, cantidad) VALUES (?, ?, ?, 0.250)',
    [negocioA, promoId, polloProducto.id]
  );
  promoHuevos = { id: promoId };
});

after(async () => {
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeIdleConnections?.();
  });
  await pool.end().catch(() => {});
});

describe('proveedores y compras', () => {
  it('gestiona proveedores y su búsqueda, sin borrado físico', async () => {
    const cookie = (await login(duenoA.email)).cookie;
    const creado = await api('/api/proveedores', {
      method: 'POST',
      cookie,
      body: { nombre: 'Avícola del Sur', telefono: '11 4444-1000', observaciones: 'Entrega lunes' },
    });
    assert.equal(creado.status, 201);
    assert.equal(creado.data.negocio_id, negocioA);
    assert.equal(creado.data.nombre, 'Avícola del Sur');
    const proveedor = creado.data;

    const editado = await api(`/api/proveedores/${proveedor.id}`, {
      method: 'PATCH',
      cookie,
      body: { telefono: '11 4444-2000' },
    });
    assert.equal(editado.status, 200);
    assert.equal(editado.data.telefono, '11 4444-2000');
    assert.equal(editado.data.nombre, 'Avícola del Sur');

    const porNombre = await api('/api/proveedores?q=Av%C3%ADcola', { cookie });
    assert.equal(porNombre.status, 200);
    assert.ok(porNombre.data.some((p) => p.id === proveedor.id));
    const porTelefono = await api('/api/proveedores?q=4444-2000', { cookie });
    assert.ok(porTelefono.data.some((p) => p.id === proveedor.id));

    assert.equal((await api(`/api/proveedores/${proveedor.id}`, { method: 'DELETE', cookie })).status, 404);
    const [rows] = await pool.query('SELECT COUNT(*) AS total FROM proveedores WHERE id = ?', [proveedor.id]);
    assert.equal(Number(rows[0].total), 1);
  });

  it('convierte cajas/maples a unidad base y calcula el costo por kg o unidad', async () => {
    const cookie = (await login(duenoA.email)).cookie;
    const proveedor = (await api('/api/proveedores', {
      method: 'POST', cookie, body: { nombre: 'Proveedor Conversión', telefono: '123' },
    })).data;

    const caja = await crearCompra(cookie, {
      fecha: '2030-04-10',
      proveedor_id: proveedor.id,
      insumo_id: polloInsumo.id,
      presentacion: 'caja',
      cantidad_envases: '2',
      contenido_por_envase: '20',
      costo_total: '40000.00',
    });
    assert.equal(caja.status, 201);
    assert.equal(caja.data.proveedor_id, proveedor.id);
    assert.equal(caja.data.proveedor_nombre, 'Proveedor Conversión');
    assert.equal(caja.data.insumo, 'Pollo');
    assert.equal(caja.data.presentacion, 'caja');
    assert.equal(caja.data.cantidad_envases, '2.000');
    assert.equal(caja.data.contenido_por_envase, '20.000');
    assert.equal(caja.data.cantidad_base ?? caja.data.cantidad, '40.000');
    assert.equal(caja.data.cantidad, '40.000');
    assert.equal(caja.data.unidad_base, 'kg');
    assert.equal(caja.data.costo_total, '40000.00');
    assert.equal(caja.data.costo_unitario_base, '1000.0000');
    assert.equal(caja.data.estado, 'confirmada');

    const maple = await crearCompra(cookie, {
      fecha: '2030-04-10',
      proveedor_id: proveedor.id,
      insumo_id: huevoInsumo.id,
      presentacion: 'maple',
      cantidad_envases: '1',
      contenido_por_envase: '30',
      costo_total: '15000',
    });
    assert.equal(maple.status, 201);
    assert.equal(maple.data.cantidad, '30.000');
    assert.equal(maple.data.unidad_base, 'unidad');
    assert.equal(maple.data.costo_unitario_base, '500.0000');

    const directo = await crearCompra(cookie, {
      fecha: '2030-04-10',
      insumo_id: patitasInsumo.id,
      presentacion: 'kg',
      cantidad_envases: '10.5',
      costo_total: '10500',
    });
    assert.equal(directo.status, 201);
    assert.equal(directo.data.proveedor_id, null);
    assert.equal(directo.data.cantidad, '10.500');
    assert.equal(directo.data.costo_unitario_base, '1000.0000');

    for (const body of [
      { fecha: '2030-04-10', insumo_id: huevoInsumo.id, presentacion: 'caja', cantidad_envases: '1', contenido_por_envase: '20', costo_total: '100' },
      { fecha: '2030-04-10', insumo_id: polloInsumo.id, presentacion: 'caja', cantidad_envases: '1.5', contenido_por_envase: '20', costo_total: '100' },
      { fecha: '2030-04-10', insumo_id: polloInsumo.id, presentacion: 'caja', cantidad_envases: '1', contenido_por_envase: '20', costo_total: '-1' },
      { fecha: '2030-04-10', insumo_id: polloInsumoB.id, presentacion: 'kg', cantidad_envases: '1', costo_total: '100' },
    ]) {
      assert.equal((await crearCompra(cookie, body)).status, 400, JSON.stringify(body));
    }

    const historial = await api(`/api/proveedores/${proveedor.id}/compras`, { cookie });
    assert.equal(historial.status, 200);
    assert.equal(historial.data.length, 2);
    assert.ok(historial.data.every((c) => c.proveedor_id === proveedor.id && c.negocio_id === negocioA));
  });

  it('anula compras con auditoría, sin borrar y sin sumar en el resumen', async () => {
    const cookie = (await login(duenoA.email)).cookie;
    const compra = await crearCompra(cookie, {
      fecha: '2030-04-10',
      insumo_id: polloInsumo.id,
      presentacion: 'caja',
      cantidad_envases: '1',
      contenido_por_envase: '20',
      costo_total: '20000',
    });
    assert.equal(compra.status, 201);
    const anulada = await api(`/api/compras/${compra.data.id}/anular`, { method: 'PATCH', cookie });
    assert.equal(anulada.status, 200);
    assert.equal(anulada.data.estado, 'anulada');
    assert.equal(anulada.data.anulada_por_usuario_id, duenoA.id);
    assert.ok(anulada.data.anulada_at);
    assert.equal((await api(`/api/compras/${compra.data.id}/anular`, { method: 'PATCH', cookie })).status, 409);
    assert.equal((await api(`/api/compras/${compra.data.id}`, { method: 'PATCH', cookie, body: { costo_total: '1' } })).status, 404);
    assert.equal((await api(`/api/compras/${compra.data.id}`, { method: 'DELETE', cookie })).status, 404);
    const [rows] = await pool.query('SELECT estado FROM compras WHERE id = ?', [compra.data.id]);
    assert.equal(rows[0].estado, 'anulada');
  });
});

describe('resumen por fecha', () => {
  it('calcula totales, ganancia estimada y cantidades por insumo usando snapshots', async () => {
    const cookie = (await login(duenoA.email)).cookie;

    // Compras confirmadas del día: pollo 2 cajas x20kg =40kg ($40000) + huevo 1 maple x30 ($15000) + patitas 10.5kg ($10500)
    // Además hay una compra anulada de 20kg ($20000) que no debe sumar.
    const resumen = await api('/api/resumen?fecha=2030-04-10', { cookie });
    assert.equal(resumen.status, 200);
    assert.equal(resumen.data.fecha, '2030-04-10');
    assert.equal(resumen.data.total_comprado, '65500.00');

    // Ventas del día: 3 confirmadas + 1 anulada, todas movidas al día 2030-04-10.
    const venta1 = await api('/api/ventas', {
      method: 'POST', cookie,
      body: {
        items: [
          { tipo: 'producto', producto_id: polloProducto.id, cantidad: '1.234' },
          { tipo: 'promo', promo_id: promoHuevos.id, cantidad: '2' },
          { tipo: 'producto', producto_id: productoSinInsumo.id, cantidad: '1' },
        ],
      },
    });
    assert.equal(venta1.status, 201);
    assert.equal(venta1.data.total, '16553.00');

    const venta2 = await api('/api/ventas', {
      method: 'POST', cookie,
      body: {
        medio_pago: 'efectivo',
        items: [{ tipo: 'producto', producto_id: polloProducto.id, cantidad: '2' }],
      },
    });
    assert.equal(venta2.status, 201);
    assert.equal(venta2.data.total, '9000.00');

    const venta3 = await api('/api/ventas', {
      method: 'POST', cookie,
      body: {
        medio_pago: 'transferencia',
        items: [{ tipo: 'producto', producto_id: polloProducto.id, cantidad: '3' }],
      },
    });
    assert.equal(venta3.status, 201);
    assert.equal(venta3.data.total, '13500.00');

    const ventaAnulada = await api('/api/ventas', {
      method: 'POST', cookie,
      body: { items: [{ tipo: 'producto', producto_id: polloProducto.id, cantidad: '1' }] },
    });
    const anulada = await api(`/api/ventas/${ventaAnulada.data.id}/anular`, { method: 'PATCH', cookie });
    assert.equal(anulada.status, 200);

    for (const venta of [venta1, venta2, venta3, ventaAnulada]) {
      await pool.query("UPDATE ventas SET created_at = '2030-04-10 13:00:00' WHERE id = ?", [venta.data.id]);
    }

    const resumenFinal = await api('/api/resumen?fecha=2030-04-10', { cookie });
    assert.equal(resumenFinal.status, 200);
    assert.equal(resumenFinal.data.total_comprado, '65500.00');
    assert.equal(resumenFinal.data.total_vendido, '39053.00');
    assert.equal(resumenFinal.data.pendiente_cobro, '16553.00');
    assert.equal(resumenFinal.data.ganancia_estimada, '-26447.00');
    assert.deepEqual(resumenFinal.data.productos_sin_insumo, ['Producto sin insumo']);

    const porInsumo = new Map(resumenFinal.data.por_insumo.map((i) => [i.insumo_nombre, i]));
    assert.equal(porInsumo.get('Pollo').unidad, 'kg');
    assert.equal(porInsumo.get('Pollo').cantidad_comprada, '40.000');
    // 1.234 + 2 + 3 directos + 0.5 del componente de 2 promos (0.250 × 2); excluye la anulada.
    assert.equal(porInsumo.get('Pollo').cantidad_vendida, '6.734');
    assert.equal(porInsumo.get('Huevo').unidad, 'unidad');
    assert.equal(porInsumo.get('Huevo').cantidad_comprada, '30.000');
    // 2 promos × 1 docena × 12 unidades = 24 huevos; no se suma la promo aparte.
    assert.equal(porInsumo.get('Huevo').cantidad_vendida, '24.000');
    assert.equal(porInsumo.get('Patitas').cantidad_comprada, '10.500');
    assert.equal(porInsumo.get('Patitas').cantidad_vendida, '0.000');
  });
});

describe('permisos y aislamiento de compras/proveedores/resumen', () => {
  it('empleado no accede y superadmin solo consulta', async () => {
    const empleadoCookie = (await login(empleadoA.email)).cookie;
    const superCookie = (await login(superadmin.email)).cookie;

    for (const [method, path, body] of [
      ['GET', '/api/compras', undefined],
      ['POST', '/api/compras', {}],
      ['PATCH', '/api/compras/1/anular', undefined],
      ['GET', '/api/proveedores', undefined],
      ['POST', '/api/proveedores', { nombre: 'X' }],
      ['PATCH', '/api/proveedores/1', { nombre: 'X' }],
      ['GET', '/api/proveedores/1/compras', undefined],
      ['GET', '/api/resumen?fecha=2030-04-10', undefined],
    ]) {
      assert.equal((await api(path, { method, cookie: empleadoCookie, body })).status, 403, `${method} ${path}`);
    }

    assert.equal((await api('/api/compras', { cookie: superCookie })).status, 403);
    assert.equal((await api('/api/proveedores', { cookie: superCookie })).status, 403);
    assert.equal((await api('/api/resumen?fecha=2030-04-10', { cookie: superCookie })).status, 403);
    assert.equal((await api(`/api/negocios/${negocioA}/compras`, { method: 'POST', cookie: superCookie, body: {} })).status, 403);
    assert.equal((await api(`/api/negocios/${negocioA}/proveedores`, { method: 'POST', cookie: superCookie, body: {} })).status, 403);

    const comprasSuper = await api(`/api/negocios/${negocioA}/compras`, { cookie: superCookie });
    assert.equal(comprasSuper.status, 200);
    assert.ok(comprasSuper.data.every((c) => c.negocio_id === negocioA));
    const provSuper = await api(`/api/negocios/${negocioA}/proveedores`, { cookie: superCookie });
    assert.equal(provSuper.status, 200);
    assert.ok(provSuper.data.every((p) => p.negocio_id === negocioA));
    const resumenSuper = await api(`/api/negocios/${negocioA}/resumen?fecha=2030-04-10`, { cookie: superCookie });
    assert.equal(resumenSuper.status, 200);
    assert.equal(resumenSuper.data.total_comprado, '65500.00');
  });

  it('aísla proveedores, insumos y compras entre negocios', async () => {
    const cookieA = (await login(duenoA.email)).cookie;
    const cookieB = (await login(duenoB.email)).cookie;
    const superCookie = (await login(superadmin.email)).cookie;

    const proveedorA = (await api('/api/proveedores', {
      method: 'POST', cookie: cookieA, body: { nombre: 'Proveedor A', telefono: '111' },
    })).data;
    const proveedorB = (await api('/api/proveedores', {
      method: 'POST', cookie: cookieB, body: { nombre: 'Proveedor B', telefono: '222' },
    })).data;

    assert.equal((await api(`/api/proveedores/${proveedorA.id}`, {
      method: 'PATCH', cookie: cookieB, body: { nombre: 'Robado' },
    })).status, 404);
    assert.equal((await api(`/api/proveedores/${proveedorA.id}/compras`, { cookie: cookieB })).status, 404);
    assert.equal((await api(`/api/negocios/${negocioA}/proveedores/${proveedorB.id}/compras`, { cookie: superCookie })).status, 404);

    const compraCruzada = await crearCompra(cookieB, {
      fecha: '2030-04-10',
      proveedor_id: proveedorA.id,
      insumo_id: polloInsumoB.id,
      presentacion: 'kg',
      cantidad_envases: '1',
      costo_total: '100',
    });
    assert.equal(compraCruzada.status, 400);

    const compraCruzada2 = await crearCompra(cookieA, {
      fecha: '2030-04-10',
      proveedor_id: proveedorB.id,
      insumo_id: polloInsumo.id,
      presentacion: 'kg',
      cantidad_envases: '1',
      costo_total: '100',
    });
    assert.equal(compraCruzada2.status, 400);

    const compraB = await crearCompra(cookieB, {
      fecha: '2030-04-10',
      proveedor_id: proveedorB.id,
      insumo_id: polloInsumoB.id,
      presentacion: 'caja',
      cantidad_envases: '1',
      contenido_por_envase: '20',
      costo_total: '30000',
    });
    assert.equal(compraB.status, 201);

    assert.equal((await api(`/api/compras/${compraB.data.id}/anular`, {
      method: 'PATCH', cookie: cookieA,
    })).status, 404);

    const listaA = await api('/api/compras', { cookie: cookieA });
    assert.ok(listaA.data.every((c) => c.negocio_id === negocioA));
    const resumenB = await api('/api/resumen?fecha=2030-04-10', { cookie: cookieB });
    assert.equal(resumenB.data.total_comprado, '30000.00');
    assert.ok(resumenB.data.por_insumo.every((i) => i.insumo_nombre === 'Pollo B'));
  });
});
