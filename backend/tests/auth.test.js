import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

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
let passwordHash;
let negocioA;
let negocioB;
let superadmin;
let duenoA;
let duenoB;
let empleadoA;
let empleadoB;
let productoA;
let productoB;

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
  return {
    status: response.status,
    data,
    cookie: setCookie ? setCookie.split(';')[0] : null,
    setCookie,
  };
}

async function login(email, password = testPassword) {
  return api('/api/auth/login', { method: 'POST', body: { email, password } });
}

async function insertUser(negocioId, rol, nombre) {
  const email = `${nombre.toLowerCase()}@test.local`;
  const [result] = await pool.query(
    `INSERT INTO usuarios (negocio_id, nombre, email, password_hash, rol, activo)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [negocioId, nombre, email, passwordHash, rol]
  );
  return { id: Number(result.insertId), email, rol, negocio_id: negocioId };
}

before(async () => {
  await resetTestDatabase();
  passwordHash = await bcrypt.hash(testPassword, 8);
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const [nA] = await pool.query("INSERT INTO negocios (nombre, estado) VALUES ('Test A', 'activo')");
  const [nB] = await pool.query("INSERT INTO negocios (nombre, estado) VALUES ('Test B', 'activo')");
  negocioA = Number(nA.insertId);
  negocioB = Number(nB.insertId);

  superadmin = await insertUser(null, 'superadmin', 'Super');
  duenoA = await insertUser(negocioA, 'dueno', 'DuenoA');
  duenoB = await insertUser(negocioB, 'dueno', 'DuenoB');
  empleadoB = await insertUser(negocioB, 'empleado', 'EmpleadoB');

  const [iA] = await pool.query("INSERT INTO insumos (negocio_id, nombre, unidad) VALUES (?, 'Pollo A', 'kg')", [negocioA]);
  const [iB] = await pool.query("INSERT INTO insumos (negocio_id, nombre, unidad) VALUES (?, 'Pollo B', 'kg')", [negocioB]);
  const [pA] = await pool.query(
    "INSERT INTO productos (negocio_id, nombre, unidad_venta, precio, insumo_id) VALUES (?, 'Pollo A', 'kg', 4000.00, ?)",
    [negocioA, iA.insertId]
  );
  const [pB] = await pool.query(
    "INSERT INTO productos (negocio_id, nombre, unidad_venta, precio, insumo_id) VALUES (?, 'Pollo B', 'kg', 5000.00, ?)",
    [negocioB, iB.insertId]
  );
  productoA = Number(pA.insertId);
  productoB = Number(pB.insertId);

  await pool.query(
    `INSERT INTO compras
      (negocio_id, fecha, insumo_id, cantidad, presentacion, cantidad_envases,
       contenido_por_envase, unidad_base, costo_total, costo_unitario_base)
     VALUES (?, NOW(), ?, 10.000, 'kg', 1.000, 10.000, 'kg', 20000.00, 2000.0000)`,
    [negocioA, iA.insertId]
  );
  await pool.query(
    `INSERT INTO compras
      (negocio_id, fecha, insumo_id, cantidad, presentacion, cantidad_envases,
       contenido_por_envase, unidad_base, costo_total, costo_unitario_base)
     VALUES (?, NOW(), ?, 5.000, 'kg', 1.000, 5.000, 'kg', 12000.00, 2400.0000)`,
    [negocioB, iB.insertId]
  );
});

after(async () => {
  if (server) {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeIdleConnections();
    });
  }
  await pool.end();
});

describe('autenticación', () => {
  it('login correcto devuelve cookie httpOnly y /me refleja la sesión', async () => {
    const loginRes = await login(duenoA.email);
    assert.equal(loginRes.status, 200);
    assert.match(loginRes.setCookie, /HttpOnly/i);
    assert.match(loginRes.setCookie, /SameSite=Lax/i);

    const me = await api('/api/auth/me', { cookie: loginRes.cookie });
    assert.equal(me.status, 200);
    assert.equal(me.data.negocio_id, negocioA);
    assert.equal(me.data.rol, 'dueno');
    assert.equal(me.data.email, duenoA.email);
    assert.equal(me.data.password_hash, undefined);
  });

  it('login incorrecto devuelve 401 sin cookie', async () => {
    const wrongPass = await login(duenoA.email, 'otra-clave-invalida');
    assert.equal(wrongPass.status, 401);
    assert.equal(wrongPass.cookie, null);

    const unknown = await login('no-existe@test.local');
    assert.equal(unknown.status, 401);
    assert.equal(unknown.cookie, null);
  });

  it('limita intentos de login fallidos', async () => {
    const email = 'rate@test.local';
    for (let i = 0; i < 5; i += 1) {
      assert.equal((await login(email, 'incorrecta')).status, 401);
    }
    assert.equal((await login(email, 'incorrecta')).status, 429);
  });

  it('logout elimina la sesión', async () => {
    const loginRes = await login(duenoA.email);
    const logout = await api('/api/auth/logout', { method: 'POST', cookie: loginRes.cookie });
    assert.equal(logout.status, 200);
    assert.match(logout.setCookie, /Expires=/i);
  });

  it('rechaza requests sin sesión o con algoritmo JWT distinto de HS256', async () => {
    assert.equal((await api('/api/auth/me')).status, 401);
    assert.equal((await api('/api/productos')).status, 401);

    const hs384 = jwt.sign({ sub: String(duenoA.id) }, process.env.JWT_SECRET, { algorithm: 'HS384' });
    assert.equal((await api('/api/auth/me', { cookie: `polleriabit_token=${hs384}` })).status, 401);

    const none = jwt.sign({ sub: String(duenoA.id) }, null, { algorithm: 'none' });
    assert.equal((await api('/api/auth/me', { cookie: `polleriabit_token=${none}` })).status, 401);
  });

  it('acepta únicamente tokens firmados con HS256', async () => {
    const hs256 = jwt.sign({ sub: String(superadmin.id) }, process.env.JWT_SECRET, { algorithm: 'HS256' });
    const me = await api('/api/auth/me', { cookie: `polleriabit_token=${hs256}` });
    assert.equal(me.status, 200);
    assert.equal(me.data.rol, 'superadmin');
  });
});

describe('permisos por rol', () => {
  it('superadmin crea negocios con dueño, cambia su estado y no opera datos de un negocio', async () => {
    const cookie = (await login(superadmin.email)).cookie;
    assert.equal((await api('/api/negocios', { cookie })).status, 200);

    const negocio = await api('/api/negocios', {
      method: 'POST',
      cookie,
      body: {
        nombre: 'Test C',
        dueno: { nombre: 'DuenoC', email: 'duenoC@test.local', password: testPassword },
      },
    });
    assert.equal(negocio.status, 201);
    assert.equal(negocio.data.estado, 'activo');
    assert.equal(negocio.data.dueno.email, 'duenoc@test.local');
    assert.equal(negocio.data.dueno.nombre, 'DuenoC');

    const [creados] = await pool.query(
      'SELECT id, rol, negocio_id FROM usuarios WHERE email = ?',
      ['duenoc@test.local']
    );
    assert.equal(creados.length, 1);
    assert.equal(creados[0].rol, 'dueno');
    assert.equal(creados[0].negocio_id, negocio.data.id);

    const suspendido = await api(`/api/negocios/${negocio.data.id}/estado`, {
      method: 'PATCH',
      cookie,
      body: { estado: 'suspendido' },
    });
    assert.equal(suspendido.status, 200);
    assert.equal(suspendido.data.estado, 'suspendido');
    const [rows] = await pool.query('SELECT estado FROM negocios WHERE id = ?', [negocio.data.id]);
    assert.equal(rows[0].estado, 'suspendido');

    const activado = await api(`/api/negocios/${negocio.data.id}/estado`, {
      method: 'PATCH',
      cookie,
      body: { estado: 'activo' },
    });
    assert.equal(activado.status, 200);

    const duplicado = await api('/api/negocios', {
      method: 'POST',
      cookie,
      body: {
        nombre: 'Test D',
        dueno: { nombre: 'Otro', email: 'duenoC@test.local', password: testPassword },
      },
    });
    assert.equal(duplicado.status, 409);
    assert.match(duplicado.data.error, /email del dueño/i);
    const [dNegocios] = await pool.query('SELECT id FROM negocios WHERE nombre = ?', ['Test D']);
    assert.equal(dNegocios.length, 0);

    const empleado = await api('/api/usuarios', {
      method: 'POST',
      cookie,
      body: {
        negocio_id: negocio.data.id,
        rol: 'empleado',
        nombre: 'EmpleadoC',
        email: 'empleadoC@test.local',
        password: testPassword,
      },
    });
    assert.equal(empleado.status, 403);

    assert.equal((await api('/api/productos', { cookie })).status, 403);
    assert.equal((await api('/api/compras', { cookie })).status, 403);
    assert.equal((await api(`/api/productos/${productoA}/precio`, {
      method: 'PATCH',
      cookie,
      body: { precio: 1.00 },
    })).status, 403);
  });

  it('dueño administra empleados, ve costos y cambia precios, pero no crea ni suspende negocios', async () => {
    const cookie = (await login(duenoA.email)).cookie;

    assert.equal((await api('/api/negocios', { method: 'POST', cookie, body: { nombre: 'No permitido' } })).status, 403);
    assert.equal((await api(`/api/negocios/${negocioB}/estado`, {
      method: 'PATCH',
      cookie,
      body: { estado: 'suspendido' },
    })).status, 403);

    const otroDueno = await api('/api/usuarios', {
      method: 'POST',
      cookie,
      body: { rol: 'dueno', nombre: 'Otro', email: 'otro@test.local', password: testPassword },
    });
    assert.equal(otroDueno.status, 403);

    const empleado = await api('/api/usuarios', {
      method: 'POST',
      cookie,
      body: { rol: 'empleado', nombre: 'EmpleadoA', email: 'empleadoA@test.local', password: testPassword },
    });
    assert.equal(empleado.status, 201);
    assert.equal(empleado.data.negocio_id, negocioA);
    empleadoA = { id: empleado.data.id, email: empleado.data.email };
    await pool.query('UPDATE usuarios SET debe_cambiar_password = 0 WHERE id = ?', [empleadoA.id]);

    const lista = await api('/api/usuarios', { cookie });
    assert.equal(lista.status, 200);
    assert.ok(lista.data.every((u) => u.negocio_id === negocioA && !u.password_hash));

    assert.equal((await api(`/api/usuarios/${empleadoA.id}/activo`, {
      method: 'PATCH',
      cookie,
      body: { activo: false },
    })).status, 200);
    assert.equal((await api(`/api/usuarios/${empleadoA.id}/activo`, {
      method: 'PATCH',
      cookie,
      body: { activo: true },
    })).status, 200);

    const compras = await api('/api/compras', { cookie });
    assert.equal(compras.status, 200);
    assert.ok(compras.data.every((c) => c.insumo === 'Pollo A'));

    assert.equal((await api(`/api/productos/${productoA}/precio`, {
      method: 'PATCH',
      cookie,
      body: { precio: 4100.00 },
    })).status, 200);
    assert.equal((await api('/api/ventas', { cookie })).status, 200);
  });

  it('empleado consulta productos y ventas, pero no ve costos ni cambia precios ni usuarios', async () => {
    const cookie = (await login(empleadoA.email)).cookie;

    assert.equal((await api('/api/compras', { cookie })).status, 403);
    assert.equal((await api(`/api/productos/${productoA}/precio`, {
      method: 'PATCH',
      cookie,
      body: { precio: 9999.00 },
    })).status, 403);
    assert.equal((await api('/api/usuarios', {
      method: 'POST',
      cookie,
      body: { nombre: 'No', email: 'no@test.local', password: testPassword },
    })).status, 403);
    assert.equal((await api(`/api/usuarios/${empleadoA.id}/activo`, {
      method: 'PATCH',
      cookie,
      body: { activo: false },
    })).status, 403);
    assert.equal((await api('/api/negocios', { method: 'POST', cookie, body: { nombre: 'No' } })).status, 403);

    const productos = await api('/api/productos', { cookie });
    assert.equal(productos.status, 200);
    assert.deepEqual(productos.data.map((p) => p.id), [productoA]);
    assert.equal((await api('/api/ventas', { cookie })).status, 200);
  });
});

describe('validación en base y aislamiento entre negocios', () => {
  it('bloquea usuario inactivo y negocio suspendido en cada request', async () => {
    const cookie = (await login(duenoB.email)).cookie;
    assert.equal((await api('/api/auth/me', { cookie })).status, 200);

    const superCookie = (await login(superadmin.email)).cookie;
    assert.equal((await api(`/api/negocios/${negocioB}/estado`, {
      method: 'PATCH',
      cookie: superCookie,
      body: { estado: 'suspendido' },
    })).status, 200);

    assert.equal((await api('/api/auth/me', { cookie })).status, 403);
    assert.equal((await login(duenoB.email)).status, 403);

    assert.equal((await api(`/api/negocios/${negocioB}/estado`, {
      method: 'PATCH',
      cookie: superCookie,
      body: { estado: 'activo' },
    })).status, 200);
    assert.equal((await api('/api/auth/me', { cookie })).status, 200);

    await pool.query('UPDATE usuarios SET activo = 0 WHERE id = ?', [duenoB.id]);
    assert.equal((await api('/api/auth/me', { cookie })).status, 401);
    assert.equal((await login(duenoB.email)).status, 403);
    await pool.query('UPDATE usuarios SET activo = 1 WHERE id = ?', [duenoB.id]);
  });

  it('impide acceder o modificar datos de otro negocio', async () => {
    const cookie = (await login(duenoA.email)).cookie;

    const precio = await api(`/api/productos/${productoB}/precio`, {
      method: 'PATCH',
      cookie,
      body: { precio: 1.00 },
    });
    assert.equal(precio.status, 404);
    const [rows] = await pool.query('SELECT precio FROM productos WHERE id = ?', [productoB]);
    assert.equal(rows[0].precio, '5000.00');

    const lista = await api('/api/productos', { cookie });
    assert.ok(lista.data.every((p) => p.id !== productoB));

    const activarEmpleadoB = await api(`/api/usuarios/${empleadoB.id}/activo`, {
      method: 'PATCH',
      cookie,
      body: { activo: false },
    });
    assert.equal(activarEmpleadoB.status, 404);
    const [empleados] = await pool.query('SELECT activo FROM usuarios WHERE id = ?', [empleadoB.id]);
    assert.equal(empleados[0].activo, 1);

    const usuarioSpoof = await api('/api/usuarios', {
      method: 'POST',
      cookie,
      body: {
        negocio_id: negocioB,
        rol: 'empleado',
        nombre: 'Spoof',
        email: 'spoof@test.local',
        password: testPassword,
      },
    });
    assert.equal(usuarioSpoof.status, 201);
    assert.equal(usuarioSpoof.data.negocio_id, negocioA);
  });
});
