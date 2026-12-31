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
let polloA;
let huevoA;
let inactivoA;
let sinPrecioA;
let promoA;
let polloB;
let promoB;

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

async function insertProducto(negocioId, { nombre, unidad = 'kg', precio, unidades = '1', activo = 1 }) {
  const [result] = await pool.query(
    `INSERT INTO productos
      (negocio_id, nombre, unidad_venta, precio, unidades_por_venta, activo)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [negocioId, nombre, unidad, precio, unidades, activo]
  );
  return { id: Number(result.insertId), nombre, unidad, precio, unidades };
}

async function insertPromo(negocioId, { nombre, precio, items }) {
  const [result] = await pool.query(
    'INSERT INTO promos (negocio_id, nombre, precio, activo) VALUES (?, ?, ?, 1)',
    [negocioId, nombre, precio]
  );
  const id = Number(result.insertId);
  for (const item of items) {
    await pool.query(
      'INSERT INTO promo_items (negocio_id, promo_id, producto_id, cantidad) VALUES (?, ?, ?, ?)',
      [negocioId, id, item.producto_id, item.cantidad]
    );
  }
  return { id, nombre, precio };
}

function ventaBody(items, extra = {}) {
  return { items, ...extra };
}

async function crearVenta(cookie, body) {
  return api('/api/ventas', { method: 'POST', cookie, body });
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

  polloA = await insertProducto(negocioA, { nombre: 'Pollo A', precio: '4500.50' });
  huevoA = await insertProducto(negocioA, {
    nombre: 'Huevo docena A', unidad: 'unidad', precio: '250.00', unidades: '12',
  });
  inactivoA = await insertProducto(negocioA, { nombre: 'Inactivo A', precio: '100.00', activo: 0 });
  sinPrecioA = await insertProducto(negocioA, { nombre: 'Sin precio A', precio: null });
  promoA = await insertPromo(negocioA, {
    nombre: 'Combo A', precio: '7000.00',
    items: [
      { producto_id: polloA.id, cantidad: '1.500' },
      { producto_id: huevoA.id, cantidad: '6.000' },
    ],
  });

  polloB = await insertProducto(negocioB, { nombre: 'Pollo B', precio: '5000.00' });
  const huevoB = await insertProducto(negocioB, {
    nombre: 'Huevo B', unidad: 'unidad', precio: '300.00', unidades: '6',
  });
  promoB = await insertPromo(negocioB, {
    nombre: 'Combo B', precio: '8000.00',
    items: [
      { producto_id: polloB.id, cantidad: '1.000' },
      { producto_id: huevoB.id, cantidad: '6.000' },
    ],
  });
});

after(async () => {
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeIdleConnections?.();
  });
  await pool.end().catch(() => {});
});

describe('ventas: cálculos, snapshots y validaciones', () => {
  it('calcula totales en backend, redondea a 2 decimales y guarda snapshots de productos y promos', async () => {
    const cookie = (await login(duenoA.email)).cookie;
    const res = await crearVenta(cookie, ventaBody([
      { tipo: 'producto', producto_id: polloA.id, cantidad: '1.234', precio_unitario: '1', importe: '1' },
      { tipo: 'producto', producto_id: huevoA.id, cantidad: '2' },
      { tipo: 'promo', promo_id: promoA.id, cantidad: '2', precio_unitario: '1' },
    ], { total: '1.00' }));
    assert.equal(res.status, 201);
    assert.equal(res.data.negocio_id, negocioA);
    assert.equal(res.data.origen, 'web');
    assert.equal(res.data.estado, 'confirmada');
    assert.equal(res.data.medio_pago, 'sin_definir');
    assert.equal(res.data.cliente_id, null);
    assert.equal(res.data.cliente_nombre, 'Mostrador');
    assert.equal(res.data.usuario_id, duenoA.id);
    assert.equal(res.data.subtotal, '20053.62');
    assert.equal(res.data.total, '20053.62');
    assert.equal(res.data.adicional_envio, '0.00');

    assert.equal(res.data.items.length, 3);
    const itemPollo = res.data.items.find((i) => i.tipo === 'producto' && i.producto_id === polloA.id);
    assert.equal(itemPollo.descripcion, 'Pollo A');
    assert.equal(itemPollo.cantidad, '1.234');
    assert.equal(itemPollo.precio_unitario, '4500.50');
    assert.equal(itemPollo.importe, '5553.62');
    assert.equal(itemPollo.unidad_venta, 'kg');
    assert.equal(itemPollo.unidades_por_venta, '1.000');

    const itemHuevo = res.data.items.find((i) => i.tipo === 'producto' && i.producto_id === huevoA.id);
    assert.equal(itemHuevo.cantidad, '2.000');
    assert.equal(itemHuevo.importe, '500.00');
    assert.equal(itemHuevo.unidad_venta, 'unidad');
    assert.equal(itemHuevo.unidades_por_venta, '12.000');

    const itemPromo = res.data.items.find((i) => i.tipo === 'promo' && i.promo_id === promoA.id);
    assert.equal(itemPromo.descripcion, 'Combo A');
    assert.equal(itemPromo.cantidad, '2.000');
    assert.equal(itemPromo.precio_unitario, '7000.00');
    assert.equal(itemPromo.importe, '14000.00');
    assert.equal(itemPromo.unidad_venta, null);
    assert.equal(itemPromo.componentes.length, 2);
    const compPollo = itemPromo.componentes.find((c) => c.producto_id === polloA.id);
    assert.equal(compPollo.descripcion, 'Pollo A');
    assert.equal(compPollo.cantidad, '3.000');
    assert.equal(compPollo.unidad_venta, 'kg');
    assert.equal(compPollo.unidades_por_venta, '1.000');
    const compHuevo = itemPromo.componentes.find((c) => c.producto_id === huevoA.id);
    assert.equal(compHuevo.cantidad, '12.000');
    assert.equal(compHuevo.unidad_venta, 'unidad');
    assert.equal(compHuevo.unidades_por_venta, '12.000');

    const [compDB] = await pool.query(
      `SELECT COUNT(*) AS total FROM venta_item_componentes
       WHERE negocio_id = ? AND venta_item_id = ? AND cantidad > 0`,
      [negocioA, itemPromo.id]
    );
    assert.equal(Number(compDB[0].total), 2);
  });

  it('el historial no cambia al modificar nombres, precios o componentes futuros', async () => {
    const cookie = (await login(duenoA.email)).cookie;
    const snapshotProducto = await insertProducto(negocioA, { nombre: 'Snapshot kg', precio: '1000.00' });
    const snapshotPromo = await insertPromo(negocioA, {
      nombre: 'Snapshot promo', precio: '2000.00',
      items: [
        { producto_id: snapshotProducto.id, cantidad: '1.000' },
        { producto_id: huevoA.id, cantidad: '2.000' },
      ],
    });
    const creada = await crearVenta(cookie, ventaBody([
      { tipo: 'producto', producto_id: snapshotProducto.id, cantidad: '2' },
      { tipo: 'promo', promo_id: snapshotPromo.id, cantidad: '1' },
    ]));
    assert.equal(creada.status, 201);
    const ventaId = creada.data.id;

    await pool.query(
      "UPDATE productos SET nombre = 'Nombre futuro', precio = 9999.00, unidades_por_venta = 7.000 WHERE id = ?",
      [snapshotProducto.id]
    );
    await pool.query("UPDATE promos SET nombre = 'Promo futura', precio = 8888.00 WHERE id = ?", [snapshotPromo.id]);
    await pool.query('UPDATE promo_items SET cantidad = 9.000 WHERE negocio_id = ? AND promo_id = ? AND producto_id = ?',
      [negocioA, snapshotPromo.id, snapshotProducto.id]);

    const detalle = await api(`/api/ventas/${ventaId}`, { cookie });
    assert.equal(detalle.status, 200);
    assert.equal(detalle.data.total, '4000.00');
    assert.equal(detalle.data.items.find((i) => i.tipo === 'producto').descripcion, 'Snapshot kg');
    assert.equal(detalle.data.items.find((i) => i.tipo === 'producto').precio_unitario, '1000.00');
    assert.equal(detalle.data.items.find((i) => i.tipo === 'producto').unidades_por_venta, '1.000');
    const promo = detalle.data.items.find((i) => i.tipo === 'promo');
    assert.equal(promo.descripcion, 'Snapshot promo');
    assert.equal(promo.precio_unitario, '2000.00');
    assert.equal(promo.componentes.find((c) => c.producto_id === snapshotProducto.id).descripcion, 'Snapshot kg');
    assert.equal(promo.componentes.find((c) => c.producto_id === snapshotProducto.id).cantidad, '1.000');
    assert.equal(promo.componentes.find((c) => c.producto_id === huevoA.id).cantidad, '2.000');
  });

  it('rechaza cantidades inválidas, productos/promos inactivos, sin precio o de otro negocio', async () => {
    const cookie = (await login(duenoA.email)).cookie;
    const invalidas = [
      ventaBody([]),
      ventaBody([{ tipo: 'producto', producto_id: polloA.id, cantidad: '1.2345' }]),
      ventaBody([{ tipo: 'producto', producto_id: polloA.id, cantidad: '0' }]),
      ventaBody([{ tipo: 'producto', producto_id: huevoA.id, cantidad: '1.5' }]),
      ventaBody([{ tipo: 'producto', producto_id: huevoA.id, cantidad: '0' }]),
      ventaBody([{ tipo: 'promo', promo_id: promoA.id, cantidad: '1.5' }]),
      ventaBody([{ tipo: 'producto', producto_id: inactivoA.id, cantidad: '1' }]),
      ventaBody([{ tipo: 'producto', producto_id: sinPrecioA.id, cantidad: '1' }]),
      ventaBody([{ tipo: 'producto', producto_id: polloB.id, cantidad: '1' }]),
      ventaBody([{ tipo: 'promo', promo_id: promoB.id, cantidad: '1' }]),
      ventaBody([{ tipo: 'producto', producto_id: polloA.id, cantidad: '1' }], { medio_pago: 'cheque' }),
    ];
    for (const body of invalidas) {
      const res = await crearVenta(cookie, body);
      assert.equal(res.status, 400, JSON.stringify(body));
    }
  });
});

describe('numeración, cobro y anulación', () => {
  it('numera por negocio de forma correlativa, sin consumir número en ventas fallidas ni duplicar en simultáneo', async () => {
    const cookieA = (await login(duenoA.email)).cookie;
    const cookieB = (await login(duenoB.email)).cookie;
    const [[maxA]] = await pool.query('SELECT COALESCE(MAX(numero_pedido), 0) AS maximo FROM ventas WHERE negocio_id = ?', [negocioA]);
    const numeroA = Number(maxA.maximo);

    const fallida = await crearVenta(cookieA, ventaBody([{ tipo: 'producto', producto_id: polloB.id, cantidad: '1' }]));
    assert.equal(fallida.status, 400);
    const [[maxDespues]] = await pool.query('SELECT COALESCE(MAX(numero_pedido), 0) AS maximo FROM ventas WHERE negocio_id = ?', [negocioA]);
    assert.equal(Number(maxDespues.maximo), numeroA);

    const ventaA = await crearVenta(cookieA, ventaBody([{ tipo: 'producto', producto_id: polloA.id, cantidad: '1' }]));
    assert.equal(ventaA.status, 201);
    assert.equal(ventaA.data.numero_pedido, numeroA + 1);

    const [[maxB]] = await pool.query('SELECT COALESCE(MAX(numero_pedido), 0) AS maximo FROM ventas WHERE negocio_id = ?', [negocioB]);
    const ventaB = await crearVenta(cookieB, ventaBody([{ tipo: 'producto', producto_id: polloB.id, cantidad: '1' }]));
    assert.equal(ventaB.status, 201);
    assert.equal(ventaB.data.numero_pedido, Number(maxB.maximo) + 1);

    const simultaneas = await Promise.all(
      Array.from({ length: 4 }, () => crearVenta(cookieA, ventaBody([{ tipo: 'producto', producto_id: polloA.id, cantidad: '1' }])))
    );
    assert.ok(simultaneas.every((r) => r.status === 201));
    const numeros = simultaneas.map((r) => r.data.numero_pedido).sort((a, b) => a - b);
    assert.deepEqual(numeros, [numeroA + 2, numeroA + 3, numeroA + 4, numeroA + 5]);
  });

  it('permite cobrar al crear o después; no permite cobrar dos veces ni valores inválidos', async () => {
    const empleadoCookie = (await login(empleadoA.email)).cookie;
    const alCrear = await crearVenta(empleadoCookie, ventaBody(
      [{ tipo: 'producto', producto_id: polloA.id, cantidad: '1' }],
      { medio_pago: 'efectivo' }
    ));
    assert.equal(alCrear.status, 201);
    assert.equal(alCrear.data.medio_pago, 'efectivo');
    assert.equal((await api(`/api/ventas/${alCrear.data.id}/medio-pago`, {
      method: 'PATCH', cookie: empleadoCookie, body: { medio_pago: 'transferencia' },
    })).status, 409);

    const despues = await crearVenta(empleadoCookie, ventaBody([
      { tipo: 'producto', producto_id: polloA.id, cantidad: '1' },
    ]));
    assert.equal(despues.status, 201);
    assert.equal(despues.data.medio_pago, 'sin_definir');
    assert.equal((await api(`/api/ventas/${despues.data.id}/medio-pago`, {
      method: 'PATCH', cookie: empleadoCookie, body: { medio_pago: 'sin_definir' },
    })).status, 400);
    assert.equal((await api(`/api/ventas/${despues.data.id}/medio-pago`, {
      method: 'PATCH', cookie: empleadoCookie, body: { medio_pago: 'cheque' },
    })).status, 400);
    const cobrada = await api(`/api/ventas/${despues.data.id}/medio-pago`, {
      method: 'PATCH', cookie: empleadoCookie, body: { medio_pago: 'transferencia' },
    });
    assert.equal(cobrada.status, 200);
    assert.equal(cobrada.data.medio_pago, 'transferencia');
    assert.equal((await api(`/api/ventas/${despues.data.id}/medio-pago`, {
      method: 'PATCH', cookie: empleadoCookie, body: { medio_pago: 'efectivo' },
    })).status, 409);
  });

  it('anula con auditoría, sin borrar ni editar, y excluye la anulada de los totales', async () => {
    const empleadoCookie = (await login(empleadoA.email)).cookie;
    const a = await crearVenta(empleadoCookie, ventaBody([{ tipo: 'producto', producto_id: polloA.id, cantidad: '1' }]));
    const b = await crearVenta(empleadoCookie, ventaBody([{ tipo: 'producto', producto_id: polloA.id, cantidad: '2' }], { medio_pago: 'efectivo' }));
    const c = await crearVenta(empleadoCookie, ventaBody([{ tipo: 'producto', producto_id: polloA.id, cantidad: '3' }], { medio_pago: 'transferencia' }));
    for (const venta of [a, b, c]) {
      await pool.query("UPDATE ventas SET created_at = '2030-02-10 12:00:00' WHERE id = ?", [venta.data.id]);
    }

    const anulada = await api(`/api/ventas/${c.data.id}/anular`, { method: 'PATCH', cookie: empleadoCookie });
    assert.equal(anulada.status, 200);
    assert.equal(anulada.data.estado, 'anulada');
    assert.equal(anulada.data.anulada_por_usuario_id, empleadoA.id);
    assert.ok(anulada.data.anulada_at);
    assert.equal(anulada.data.total, '13501.50');
    assert.equal((await api(`/api/ventas/${c.data.id}/anular`, { method: 'PATCH', cookie: empleadoCookie })).status, 409);
    assert.equal((await api(`/api/ventas/${c.data.id}/medio-pago`, {
      method: 'PATCH', cookie: empleadoCookie, body: { medio_pago: 'efectivo' },
    })).status, 409);
    assert.equal((await api(`/api/ventas/${c.data.id}`, { method: 'PATCH', cookie: empleadoCookie, body: { total: '1' } })).status, 404);
    assert.equal((await api(`/api/ventas/${c.data.id}`, { method: 'DELETE', cookie: empleadoCookie })).status, 404);
    const [existe] = await pool.query('SELECT id, estado FROM ventas WHERE id = ?', [c.data.id]);
    assert.equal(existe.length, 1);
    assert.equal(existe[0].estado, 'anulada');

    const listado = await api('/api/ventas?fecha=2030-02-10', { cookie: empleadoCookie });
    assert.equal(listado.status, 200);
    assert.equal(listado.data.fecha, '2030-02-10');
    assert.equal(listado.data.ventas.length, 3);
    assert.equal(listado.data.resumen.total_vendido, '13501.50');
    assert.equal(listado.data.resumen.total_pendiente, '4500.50');
    assert.ok(listado.data.ventas.find((v) => v.id === c.data.id && v.estado === 'anulada'));
  });

  it('el día del listado corresponde a Argentina (-03:00)', async () => {
    const cookie = (await login(duenoA.email)).cookie;
    const venta = await crearVenta(cookie, ventaBody([{ tipo: 'producto', producto_id: polloA.id, cantidad: '1' }]));
    await pool.query("UPDATE ventas SET created_at = '2030-03-10 00:30:00' WHERE id = ?", [venta.data.id]);
    const dia = await api('/api/ventas?fecha=2030-03-10', { cookie });
    assert.ok(dia.data.ventas.some((v) => v.id === venta.data.id));
    const anterior = await api('/api/ventas?fecha=2030-03-09', { cookie });
    assert.ok(!anterior.data.ventas.some((v) => v.id === venta.data.id));
  });
});

describe('clientes y permisos', () => {
  it('gestiona clientes, evita teléfonos duplicados por negocio, busca e informa historial', async () => {
    const empleadoACookie = (await login(empleadoA.email)).cookie;
    const duenoBCookie = (await login(duenoB.email)).cookie;
    const duenoACookie = (await login(duenoA.email)).cookie;

    const creado = await api('/api/clientes', {
      method: 'POST', cookie: empleadoACookie,
      body: { nombre: 'Ana Pérez', alias: 'Anita', telefono: '11 5555-0001', direccion: 'Calle 1' },
    });
    assert.equal(creado.status, 201);
    assert.equal(creado.data.negocio_id, negocioA);
    const clienteA = creado.data;

    assert.equal((await api('/api/clientes', {
      method: 'POST', cookie: duenoACookie,
      body: { nombre: 'Otra Ana', telefono: '11 5555-0001' },
    })).status, 409);
    const duplicadoB = await api('/api/clientes', {
      method: 'POST', cookie: duenoBCookie,
      body: { nombre: 'Ana B', telefono: '11 5555-0001' },
    });
    assert.equal(duplicadoB.status, 201);
    const clienteB = duplicadoB.data;

    assert.equal((await api('/api/clientes', {
      method: 'POST', cookie: duenoACookie, body: { nombre: 'Sin tel 1', telefono: '' },
    })).status, 201);
    assert.equal((await api('/api/clientes', {
      method: 'POST', cookie: duenoACookie, body: { nombre: 'Sin tel 2', telefono: '' },
    })).status, 201);

    for (const q of ['Ana', 'Anita', '5555-0001']) {
      const busqueda = await api(`/api/clientes?q=${encodeURIComponent(q)}`, { cookie: empleadoACookie });
      assert.equal(busqueda.status, 200);
      assert.ok(busqueda.data.some((c) => c.id === clienteA.id), q);
      assert.ok(busqueda.data.every((c) => c.negocio_id === negocioA), q);
    }
    assert.equal((await api(`/api/clientes?q=${encodeURIComponent('11 5555-0001')}`, { cookie: duenoBCookie })).data.some((c) => c.id === clienteA.id), false);

    const editado = await api(`/api/clientes/${clienteA.id}`, {
      method: 'PATCH', cookie: empleadoACookie,
      body: { alias: 'Anita Editada', telefono: '11 5555-0002' },
    });
    assert.equal(editado.status, 200);
    assert.equal(editado.data.alias, 'Anita Editada');
    assert.equal(editado.data.nombre, 'Ana Pérez');
    assert.equal((await api(`/api/clientes/${clienteB.id}`, {
      method: 'PATCH', cookie: empleadoACookie, body: { nombre: 'No' },
    })).status, 404);

    const venta = await crearVenta(empleadoACookie, ventaBody(
      [{ tipo: 'producto', producto_id: polloA.id, cantidad: '1' }],
      { cliente_id: clienteA.id, medio_pago: 'efectivo' }
    ));
    assert.equal(venta.status, 201);
    assert.equal(venta.data.cliente_nombre, 'Ana Pérez');

    const historial = await api(`/api/clientes/${clienteA.id}/ventas`, { cookie: empleadoACookie });
    assert.equal(historial.status, 200);
    assert.equal(historial.data.length, 1);
    assert.equal(historial.data[0].id, venta.data.id);
    assert.equal(historial.data[0].items[0].descripcion, 'Pollo A');
    assert.equal((await api(`/api/clientes/${clienteB.id}/ventas`, { cookie: empleadoACookie })).status, 404);
  });

  it('aísla ventas y clientes entre negocios y deja al superadmin solo en consulta', async () => {
    const duenoACookie = (await login(duenoA.email)).cookie;
    const duenoBCookie = (await login(duenoB.email)).cookie;
    const superCookie = (await login(superadmin.email)).cookie;
    const empleadoACookie = (await login(empleadoA.email)).cookie;

    const ventaB = await crearVenta(duenoBCookie, ventaBody([{ tipo: 'producto', producto_id: polloB.id, cantidad: '1' }]));
    assert.equal(ventaB.status, 201);
    const clienteB = (await api('/api/clientes', {
      method: 'POST', cookie: duenoBCookie, body: { nombre: 'Cliente B', telefono: '7777' },
    })).data;
    const clienteA = (await api('/api/clientes', {
      method: 'POST', cookie: duenoACookie, body: { nombre: 'Cliente A', telefono: '6666' },
    })).data;

    assert.equal((await api(`/api/ventas/${ventaB.data.id}`, { cookie: duenoACookie })).status, 404);
    assert.equal((await api(`/api/ventas/${ventaB.data.id}/anular`, { method: 'PATCH', cookie: duenoACookie })).status, 404);
    assert.equal((await api(`/api/ventas/${ventaB.data.id}/medio-pago`, {
      method: 'PATCH', cookie: duenoACookie, body: { medio_pago: 'efectivo' },
    })).status, 404);
    assert.equal((await crearVenta(duenoACookie, ventaBody(
      [{ tipo: 'producto', producto_id: polloA.id, cantidad: '1' }], { cliente_id: clienteB.id }
    ))).status, 400);
    assert.equal((await crearVenta(duenoACookie, ventaBody(
      [{ tipo: 'producto', producto_id: polloA.id, cantidad: '1' }], { cliente_id: clienteB.id }
    ))).status, 400);

    assert.equal((await api(`/api/clientes/${clienteB.id}`, {
      method: 'PATCH', cookie: duenoACookie, body: { nombre: 'Robado' },
    })).status, 404);
    const listaA = await api('/api/clientes', { cookie: duenoACookie });
    assert.ok(listaA.data.every((c) => c.negocio_id === negocioA));

    assert.equal((await api('/api/ventas', { cookie: superCookie })).status, 403);
    assert.equal((await crearVenta(superCookie, ventaBody([{ tipo: 'producto', producto_id: polloA.id, cantidad: '1' }]))).status, 403);
    assert.equal((await api('/api/clientes', {
      method: 'POST', cookie: superCookie, body: { nombre: 'No' },
    })).status, 403);
    assert.equal((await api(`/api/negocios/${negocioA}/ventas`, { method: 'POST', cookie: superCookie, body: {} })).status, 403);
    assert.equal((await api(`/api/negocios/${negocioA}/clientes`, { method: 'POST', cookie: superCookie, body: {} })).status, 403);

    const superVentas = await api(`/api/negocios/${negocioA}/ventas?fecha=2030-02-10`, { cookie: superCookie });
    assert.equal(superVentas.status, 200);
    assert.ok(superVentas.data.ventas.every((v) => v.negocio_id === negocioA));
    const superClientes = await api(`/api/negocios/${negocioA}/clientes`, { cookie: superCookie });
    assert.equal(superClientes.status, 200);
    assert.ok(superClientes.data.every((c) => c.negocio_id === negocioA));
    assert.ok(superClientes.data.some((c) => c.id === clienteA.id));
    assert.equal((await api(`/api/negocios/${negocioA}/clientes/${clienteB.id}/ventas`, { cookie: superCookie })).status, 404);

    const empleadoVenta = await crearVenta(empleadoACookie, ventaBody(
      [{ tipo: 'producto', producto_id: polloA.id, cantidad: '1' }], { medio_pago: 'efectivo' }
    ));
    assert.equal(empleadoVenta.status, 201);
  });
});
