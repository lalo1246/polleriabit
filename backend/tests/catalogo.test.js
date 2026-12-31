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
let negocioA;
let negocioB;
let duenoA;
let duenoB;
let empleadoA;
let catalogo;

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

function porNombre(rows, nombre) {
  return rows.find((row) => row.nombre === nombre);
}

async function crearPromo(cookie, body) {
  return api('/api/promos', { method: 'POST', cookie, body });
}

async function crearProducto(cookie, body, prefijo = '/api') {
  return api(`${prefijo}/productos`, { method: 'POST', cookie, body });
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
  catalogo = (await api('/api/catalogo-productos', { cookie: (await login(superadmin.email)).cookie })).data;
});

after(async () => {
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeIdleConnections?.();
  });
  await pool.end().catch(() => {});
});

describe('catálogo global', () => {
  it('viene cargado con los productos y el insumo sugerido esperados', () => {
    assert.equal(catalogo.length, 12);
    const entero = porNombre(catalogo, 'Pollo entero');
    assert.equal(entero.unidad_venta, 'kg');
    assert.equal(entero.insumo_sugerido, 'Pollo');
    assert.equal(porNombre(catalogo, 'Pechuga').insumo_sugerido, 'Pollo');
    assert.equal(porNombre(catalogo, 'Pata muslo').insumo_sugerido, 'Pollo');
    assert.equal(porNombre(catalogo, 'Alitas').insumo_sugerido, 'Pollo');
    assert.equal(porNombre(catalogo, 'Suprema').insumo_sugerido, 'Pollo');
    assert.equal(porNombre(catalogo, 'Milanesas de pollo').insumo_sugerido, 'Pollo');
    assert.equal(porNombre(catalogo, 'Menudos').insumo_sugerido, 'Pollo');
    assert.equal(porNombre(catalogo, 'Patitas').insumo_sugerido, 'Patitas');
    for (const [nombre, unidades] of [
      ['Huevo unidad', '1.000'],
      ['Huevo media docena', '6.000'],
      ['Huevo docena', '12.000'],
      ['Huevo maple', '30.000'],
    ]) {
      const item = porNombre(catalogo, nombre);
      assert.equal(item.unidad_venta, 'unidad');
      assert.equal(item.insumo_sugerido, 'Huevo');
      assert.equal(item.unidades_que_descuenta, unidades);
    }
    assert.ok(catalogo.every((item) => !('precio' in item) && !('negocio_id' in item)));
  });

  it('solo superadmin administra el catálogo; dueño y empleado solo consultan', async () => {
    const superCookie = (await login(superadmin.email)).cookie;
    const duenoCookie = (await login(duenoA.email)).cookie;
    const empleadoCookie = (await login(empleadoA.email)).cookie;

    const nuevo = await api('/api/catalogo-productos', {
      method: 'POST',
      cookie: superCookie,
      body: { nombre: 'Muslo de pavo', unidad_venta: 'kg', unidades_que_descuenta: '1', insumo_sugerido: 'Pavo' },
    });
    assert.equal(nuevo.status, 201);
    assert.equal(nuevo.data.precio, undefined);
    assert.equal((await api(`/api/catalogo-productos/${nuevo.data.id}`, {
      method: 'PATCH',
      cookie: superCookie,
      body: { nombre: 'Muslo de pavo', unidad_venta: 'kg', unidades_que_descuenta: '2', insumo_sugerido: 'Pavo' },
    })).status, 200);
    assert.equal((await api('/api/catalogo-productos', {
      method: 'POST',
      cookie: superCookie,
      body: { nombre: 'Pechuga', unidad_venta: 'kg', unidades_que_descuenta: '1', insumo_sugerido: 'Pollo' },
    })).status, 409);

    assert.equal((await api('/api/catalogo-productos', { cookie: duenoCookie })).status, 200);
    assert.equal((await api('/api/catalogo-productos', {
      method: 'POST', cookie: duenoCookie,
      body: { nombre: 'No permitido', unidad_venta: 'kg', unidades_que_descuenta: '1', insumo_sugerido: 'X' },
    })).status, 403);
    assert.equal((await api(`/api/catalogo-productos/${nuevo.data.id}`, {
      method: 'PATCH', cookie: duenoCookie, body: { nombre: 'No permitido' },
    })).status, 403);

    assert.equal((await api('/api/catalogo-productos', { cookie: empleadoCookie })).status, 200);
    assert.equal((await api('/api/catalogo-productos', {
      method: 'POST', cookie: empleadoCookie,
      body: { nombre: 'No permitido', unidad_venta: 'kg', unidades_que_descuenta: '1', insumo_sugerido: 'X' },
    })).status, 403);
  });
});

describe('productos del negocio', () => {
  it('alta múltiple desde catálogo vincula/crea insumos, no duplica y reporta nombres existentes', async () => {
    const duenoCookie = (await login(duenoA.email)).cookie;

    const propio = await crearProducto(duenoCookie, {
      nombre: 'Pechuga', unidad_venta: 'kg', unidades_por_venta: '1', precio: null,
    });
    assert.equal(propio.status, 201);
    assert.equal(propio.data.activo, 0);
    assert.equal(propio.data.precio, null);

    const ids = ['Pollo entero', 'Patitas', 'Huevo docena', 'Huevo unidad', 'Pechuga']
      .map((nombre) => porNombre(catalogo, nombre).id);
    const items = [
      { catalogo_producto_id: ids[0], precio: '4500.00' },
      { catalogo_producto_id: ids[1], precio: null },
      { catalogo_producto_id: ids[2], precio: '1200.50' },
      { catalogo_producto_id: ids[3], precio: '' },
      { catalogo_producto_id: ids[4], precio: '3000' },
    ];
    const alta = await api('/api/productos/desde-catalogo', {
      method: 'POST',
      cookie: duenoCookie,
      body: { items },
    });
    assert.equal(alta.status, 201);
    assert.equal(alta.data.creados.length, 4);
    assert.equal(alta.data.existentes.length, 1);
    assert.equal(alta.data.existentes[0].catalogo_nombre, 'Pechuga');
    assert.equal(alta.data.existentes[0].motivo, 'nombre_existente');

    const creados = alta.data.creados;
    const polloCreado = porNombre(creados, 'Pollo entero');
    assert.equal(Number(polloCreado.activo), 1);
    assert.equal(polloCreado.precio, '4500.00');
    const patitasCreadas = porNombre(creados, 'Patitas');
    assert.equal(Number(patitasCreadas.activo), 0);
    assert.equal(patitasCreadas.precio, null);
    const docenaCreada = porNombre(creados, 'Huevo docena');
    assert.equal(Number(docenaCreada.activo), 1);
    assert.equal(docenaCreada.precio, '1200.50');
    assert.equal(docenaCreada.unidades_por_venta, '12.000');
    const unidadCreada = porNombre(creados, 'Huevo unidad');
    assert.equal(Number(unidadCreada.activo), 0);
    assert.equal(unidadCreada.precio, null);
    assert.equal(polloCreado.creado_por_usuario_id, duenoA.id);

    const [insumosRows] = await pool.query(
      'SELECT nombre, unidad FROM insumos WHERE negocio_id = ? ORDER BY nombre',
      [negocioA]
    );
    const insumos = insumosRows.map((i) => ({ nombre: i.nombre, unidad: i.unidad }));
    assert.deepEqual(insumos, [
      { nombre: 'Huevo', unidad: 'unidad' },
      { nombre: 'Patitas', unidad: 'kg' },
      { nombre: 'Pollo', unidad: 'kg' },
    ]);
    const [polloSql] = await pool.query("SELECT id FROM insumos WHERE negocio_id = ? AND nombre = 'Pollo'", [negocioA]);
    const polloInsumoId = Number(polloSql[0].id);
    const [vinculados] = await pool.query(
      `SELECT p.nombre, p.insumo_id, i.nombre AS insumo
       FROM productos p JOIN insumos i ON i.negocio_id = p.negocio_id AND i.id = p.insumo_id
       WHERE p.negocio_id = ? AND p.catalogo_producto_id IS NOT NULL`,
      [negocioA]
    );
    assert.equal(vinculados.find((p) => p.nombre === 'Pollo entero').insumo, 'Pollo');
    assert.equal(Number(vinculados.find((p) => p.nombre === 'Pollo entero').insumo_id), polloInsumoId);
    assert.equal(vinculados.find((p) => p.nombre === 'Patitas').insumo, 'Patitas');
    assert.equal(vinculados.find((p) => p.nombre === 'Huevo docena').insumo, 'Huevo');

    const repetido = await api('/api/productos/desde-catalogo', {
      method: 'POST',
      cookie: duenoCookie,
      body: { items: items.slice(0, 4) },
    });
    assert.equal(repetido.status, 201);
    assert.equal(repetido.data.creados.length, 0);
    assert.ok(repetido.data.existentes.every((e) => e.motivo === 'ya_vinculado'));

    const alitas = porNombre(catalogo, 'Alitas');
    const otra = await api('/api/productos/desde-catalogo', {
      method: 'POST',
      cookie: duenoCookie,
      body: { catalogo_ids: [alitas.id] },
    });
    assert.equal(otra.data.creados.length, 1);
    const [insumosFinal] = await pool.query('SELECT COUNT(*) AS total FROM insumos WHERE negocio_id = ?', [negocioA]);
    assert.equal(Number(insumosFinal[0].total), 3);

    const duenoBCookie = (await login(duenoB.email)).cookie;
    const altaB = await api('/api/productos/desde-catalogo', {
      method: 'POST',
      cookie: duenoBCookie,
      body: { catalogo_ids: [porNombre(catalogo, 'Pollo entero').id] },
    });
    assert.equal(altaB.data.creados.length, 1);
    const [prodB] = await pool.query('SELECT negocio_id, precio, activo FROM productos WHERE id = ?', [altaB.data.creados[0].id]);
    assert.equal(Number(prodB[0].negocio_id), negocioB);
    assert.equal(prodB[0].precio, null);
    assert.equal(Number(prodB[0].activo), 0);
  });

  it('producto sin precio queda inactivo, se actualiza con auditoría y no se borra', async () => {
    const duenoCookie = (await login(duenoA.email)).cookie;
    const creado = await crearProducto(duenoCookie, {
      nombre: 'Producto propio test', unidad_venta: 'kg', unidades_por_venta: '1.5', precio: null,
    });
    assert.equal(creado.status, 201);
    assert.equal(Number(creado.data.activo), 0);
    const id = creado.data.id;

    const activar = await api(`/api/productos/${id}`, {
      method: 'PATCH', cookie: duenoCookie, body: { activo: true },
    });
    assert.equal(activar.status, 200);
    assert.equal(Number(activar.data.activo), 0);

    const conPrecio = await api(`/api/productos/${id}`, {
      method: 'PATCH', cookie: duenoCookie, body: { precio: '4500.50' },
    });
    assert.equal(conPrecio.status, 200);
    assert.equal(Number(conPrecio.data.activo), 1);
    assert.equal(conPrecio.data.precio, '4500.50');
    assert.equal(conPrecio.data.creado_por_usuario_id, duenoA.id);
    assert.equal(conPrecio.data.modificado_por_usuario_id, duenoA.id);

    const desactivado = await api(`/api/productos/${id}`, {
      method: 'PATCH', cookie: duenoCookie, body: { activo: false },
    });
    assert.equal(Number(desactivado.data.activo), 0);
    const reactivadoPrecio = await api(`/api/productos/${id}`, {
      method: 'PATCH', cookie: duenoCookie, body: { precio: '4600.00' },
    });
    assert.equal(Number(reactivadoPrecio.data.activo), 0);

    const sinPrecio = await api(`/api/productos/${id}`, {
      method: 'PATCH', cookie: duenoCookie, body: { precio: null },
    });
    assert.equal(sinPrecio.status, 200);
    assert.equal(Number(sinPrecio.data.activo), 0);
    assert.equal(sinPrecio.data.precio, null);

    assert.equal((await api(`/api/productos/${id}`, { method: 'DELETE', cookie: duenoCookie })).status, 404);
    const [rows] = await pool.query('SELECT COUNT(*) AS total FROM productos WHERE id = ?', [id]);
    assert.equal(Number(rows[0].total), 1);

    assert.equal((await crearProducto(duenoCookie, {
      nombre: 'Producto propio test', unidad_venta: 'kg', precio: '1',
    })).status, 409);
    assert.equal((await crearProducto(duenoCookie, {
      nombre: 'Precio malo', unidad_venta: 'kg', precio: '-5',
    })).status, 400);
  });

  it('aplica permisos y aislamiento entre negocios en productos', async () => {
    const duenoACookie = (await login(duenoA.email)).cookie;
    const duenoBCookie = (await login(duenoB.email)).cookie;
    const empleadoCookie = (await login(empleadoA.email)).cookie;
    const superCookie = (await login(superadmin.email)).cookie;

    const [prodA] = await pool.query('SELECT id FROM productos WHERE negocio_id = ? ORDER BY id LIMIT 1', [negocioA]);
    const prodAId = Number(prodA[0].id);
    const [prodB] = await pool.query('SELECT id FROM productos WHERE negocio_id = ? ORDER BY id LIMIT 1', [negocioB]);
    const prodBId = Number(prodB[0].id);

    assert.equal((await api('/api/productos', { cookie: empleadoCookie })).status, 200);
    assert.equal((await crearProducto(empleadoCookie, { nombre: 'No', unidad_venta: 'kg', precio: '1' })).status, 403);
    assert.equal((await api(`/api/productos/${prodAId}`, {
      method: 'PATCH', cookie: empleadoCookie, body: { activo: false },
    })).status, 403);

    const ajeno = await api(`/api/productos/${prodBId}`, {
      method: 'PATCH', cookie: duenoACookie, body: { precio: '1.00' },
    });
    assert.equal(ajeno.status, 404);
    const [sinCambio] = await pool.query('SELECT precio FROM productos WHERE id = ?', [prodBId]);
    assert.equal(sinCambio[0].precio, null);

    const listaA = await api('/api/productos', { cookie: duenoACookie });
    assert.ok(listaA.data.every((p) => Number(p.negocio_id) === negocioA));

    assert.equal((await api('/api/productos', { cookie: superCookie })).status, 403);
    const superCrea = await api(`/api/negocios/${negocioA}/productos`, {
      method: 'POST',
      cookie: superCookie,
      body: { nombre: 'Producto superadmin', unidad_venta: 'unidad', precio: '1000.00' },
    });
    assert.equal(superCrea.status, 201);
    assert.equal(superCrea.data.creado_por_usuario_id, superadmin.id);
    const superPatch = await api(`/api/negocios/${negocioA}/productos/${superCrea.data.id}`, {
      method: 'PATCH', cookie: superCookie, body: { precio: '1100.00' },
    });
    assert.equal(superPatch.status, 200);
    assert.equal(superPatch.data.modificado_por_usuario_id, superadmin.id);

    const superBulk = await api(`/api/negocios/${negocioA}/productos/desde-catalogo`, {
      method: 'POST',
      cookie: superCookie,
      body: { catalogo_ids: [porNombre(catalogo, 'Menudos').id] },
    });
    assert.equal(superBulk.status, 201);
    assert.equal(superBulk.data.creados.length, 1);
    assert.equal(superBulk.data.creados[0].insumo_nombre, 'Pollo');

    assert.equal((await api(`/api/negocios/${negocioB}/productos`, { cookie: duenoACookie })).status, 403);
    assert.equal((await api(`/api/negocios/${negocioA}/productos`, { cookie: duenoACookie })).status, 403);
    assert.equal((await api(`/api/negocios/${negocioA}/productos/desde-catalogo`, {
      method: 'POST', cookie: duenoBCookie, body: { catalogo_ids: [porNombre(catalogo, 'Suprema').id] },
    })).status, 403);
  });
});

describe('promos', () => {
  let polloA;
  let papasA;
  let huevoA;
  let polloB;
  let huevoB;

  before(async () => {
    const duenoACookie = (await login(duenoA.email)).cookie;
    const duenoBCookie = (await login(duenoB.email)).cookie;
    polloA = (await crearProducto(duenoACookie, { nombre: 'Pollo promo A', unidad_venta: 'kg', precio: '4000' })).data;
    papasA = (await crearProducto(duenoACookie, { nombre: 'Papas promo A', unidad_venta: 'kg', precio: '3000' })).data;
    huevoA = (await crearProducto(duenoACookie, { nombre: 'Huevo promo A', unidad_venta: 'unidad', precio: '250' })).data;
    polloB = (await crearProducto(duenoBCookie, { nombre: 'Pollo promo B', unidad_venta: 'kg', precio: '5000' })).data;
    huevoB = (await crearProducto(duenoBCookie, { nombre: 'Huevo promo B', unidad_venta: 'unidad', precio: '300' })).data;
  });

  it('exige dos o más productos distintos y cantidades enteras para productos por unidad', async () => {
    const cookie = (await login(duenoA.email)).cookie;
    const base = { nombre: 'Promo inválida', precio: '9000' };

    assert.equal((await crearPromo(cookie, {
      ...base, items: [{ producto_id: polloA.id, cantidad: '1' }],
    })).status, 400);
    assert.equal((await crearPromo(cookie, {
      ...base, items: [
        { producto_id: polloA.id, cantidad: '1' },
        { producto_id: polloA.id, cantidad: '2' },
      ],
    })).status, 400);
    const fraccionUnidad = await crearPromo(cookie, {
      ...base,
      items: [
        { producto_id: huevoA.id, cantidad: '1.5' },
        { producto_id: polloA.id, cantidad: '1.5' },
      ],
    });
    assert.equal(fraccionUnidad.status, 400);
    assert.match(fraccionUnidad.data.error, /unidad solo admiten cantidades enteras/i);
    assert.equal((await crearPromo(cookie, {
      ...base,
      items: [
        { producto_id: huevoA.id, cantidad: '2' },
        { producto_id: polloB.id, cantidad: '1' },
      ],
    })).status, 400);
    assert.equal((await crearPromo(cookie, {
      nombre: 'Sin precio', items: [
        { producto_id: huevoA.id, cantidad: '2' },
        { producto_id: polloA.id, cantidad: '1' },
      ],
    })).status, 400);

    const valida = await crearPromo(cookie, {
      nombre: 'Combo A', precio: '8500.00',
      items: [
        { producto_id: huevoA.id, cantidad: '2' },
        { producto_id: polloA.id, cantidad: '1.5' },
      ],
    });
    assert.equal(valida.status, 201);
    assert.equal(valida.data.precio, '8500.00');
    assert.equal(valida.data.creado_por_usuario_id, duenoA.id);
    assert.equal(valida.data.items.length, 2);
    assert.equal(valida.data.items.find((i) => Number(i.producto_id) === polloA.id).cantidad, '1.500');
  });

  it('actualiza promo, reemplaza items, respeta auditoría y permisos/aislamiento', async () => {
    const duenoACookie = (await login(duenoA.email)).cookie;
    const duenoBCookie = (await login(duenoB.email)).cookie;
    const empleadoCookie = (await login(empleadoA.email)).cookie;
    const superCookie = (await login(superadmin.email)).cookie;

    const promoA = await crearPromo(duenoACookie, {
      nombre: 'Combo editable', precio: '7000.00',
      items: [
        { producto_id: polloA.id, cantidad: '1' },
        { producto_id: papasA.id, cantidad: '1.5' },
      ],
    });
    assert.equal(promoA.status, 201);
    const promoAId = promoA.data.id;

    const editada = await api(`/api/promos/${promoAId}`, {
      method: 'PATCH',
      cookie: duenoACookie,
      body: {
        nombre: 'Combo editado', precio: '7500.00', activo: false,
        items: [
          { producto_id: huevoA.id, cantidad: '6' },
          { producto_id: papasA.id, cantidad: '2' },
        ],
      },
    });
    assert.equal(editada.status, 200);
    assert.equal(editada.data.nombre, 'Combo editado');
    assert.equal(Number(editada.data.activo), 0);
    assert.equal(editada.data.creado_por_usuario_id, duenoA.id);
    assert.equal(editada.data.modificado_por_usuario_id, duenoA.id);
    assert.deepEqual(
      editada.data.items.map((i) => Number(i.producto_id)).sort((a, b) => a - b),
      [huevoA.id, papasA.id].sort((a, b) => a - b)
    );

    const soloActiva = await api(`/api/promos/${promoAId}`, {
      method: 'PATCH', cookie: duenoACookie, body: { activo: true },
    });
    assert.equal(soloActiva.status, 200);
    assert.equal(Number(soloActiva.data.activo), 1);
    assert.equal(soloActiva.data.items.length, 2);

    assert.equal((await api('/api/promos', {
      method: 'POST', cookie: empleadoCookie,
      body: { nombre: 'No', precio: '1', items: [] },
    })).status, 403);
    assert.equal((await api(`/api/promos/${promoAId}`, {
      method: 'PATCH', cookie: empleadoCookie, body: { activo: false },
    })).status, 403);
    assert.equal((await api('/api/promos', { cookie: empleadoCookie })).status, 200);

    const promoB = await crearPromo(duenoBCookie, {
      nombre: 'Combo B', precio: '6000',
      items: [
        { producto_id: polloB.id, cantidad: '1' },
        { producto_id: huevoB.id, cantidad: '1' },
      ],
    });
    assert.equal(promoB.status, 201);

    assert.equal((await api(`/api/promos/${promoB.data.id}`, {
      method: 'PATCH', cookie: duenoACookie, body: { activo: false },
    })).status, 404);
    assert.equal((await crearPromo(duenoACookie, {
      nombre: 'Combo cruzado', precio: '100',
      items: [
        { producto_id: polloA.id, cantidad: '1' },
        { producto_id: polloB.id, cantidad: '1' },
      ],
    })).status, 400);

    const listaA = await api('/api/promos', { cookie: duenoACookie });
    assert.ok(listaA.data.every((p) => Number(p.negocio_id) === negocioA && p.id !== promoB.data.id));

    assert.equal((await api(`/api/negocios/${negocioA}/promos`, { cookie: duenoACookie })).status, 403);
    const superPromo = await api(`/api/negocios/${negocioA}/promos`, {
      method: 'POST', cookie: superCookie,
      body: {
        nombre: 'Combo superadmin', precio: '9900',
        items: [
          { producto_id: polloA.id, cantidad: '1' },
          { producto_id: huevoA.id, cantidad: '12' },
        ],
      },
    });
    assert.equal(superPromo.status, 201);
    assert.equal(superPromo.data.creado_por_usuario_id, superadmin.id);
    const superEdit = await api(`/api/negocios/${negocioA}/promos/${superPromo.data.id}`, {
      method: 'PATCH', cookie: superCookie, body: { precio: '10000', activo: false },
    });
    assert.equal(superEdit.status, 200);
    assert.equal(superEdit.data.modificado_por_usuario_id, superadmin.id);
  });
});
