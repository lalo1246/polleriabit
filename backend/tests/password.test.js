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
let negocioA;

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

async function login(email, password = testPassword) {
  return api('/api/auth/login', { method: 'POST', body: { email, password } });
}

async function crearEmpleado(cookie, nombre, email) {
  const res = await api('/api/usuarios', {
    method: 'POST',
    cookie,
    body: { rol: 'empleado', nombre, email, password: testPassword },
  });
  assert.equal(res.status, 201);
  return res.data;
}

async function cambiarPassword(cookie, actual, nueva, repetida = nueva) {
  return api('/api/auth/password', {
    method: 'POST',
    cookie,
    body: { password_actual: actual, password_nueva: nueva, password_repetida: repetida },
  });
}

before(async () => {
  await resetTestDatabase();
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const hash = await bcrypt.hash(testPassword, 8);
  const [sr] = await pool.query(
    `INSERT INTO usuarios (negocio_id, nombre, email, password_hash, rol, activo)
     VALUES (NULL, 'Super', 'super@test.local', ?, 'superadmin', 1)`,
    [hash]
  );
  superadmin = { id: Number(sr.insertId), email: 'super@test.local' };

  const [na] = await pool.query("INSERT INTO negocios (nombre, estado) VALUES ('Negocio A', 'activo')");
  negocioA = Number(na.insertId);
  const [dr] = await pool.query(
    `INSERT INTO usuarios (negocio_id, nombre, email, password_hash, rol, activo)
     VALUES (?, 'Dueno A', 'duenoa@test.local', ?, 'dueno', 1)`,
    [negocioA, hash]
  );
  duenoA = { id: Number(dr.insertId), email: 'duenoa@test.local' };
});

after(async () => {
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeIdleConnections?.();
  });
  await pool.end().catch(() => {});
});

describe('cambio de contraseña', () => {
  it('los usuarios creados por superadmin o dueño quedan con debe_cambiar_password = 1', async () => {
    const superCookie = (await login(superadmin.email)).cookie;

    const negocio = await api('/api/negocios', {
      method: 'POST',
      cookie: superCookie,
      body: {
        nombre: 'Negocio Nuevo',
        dueno: { nombre: 'Dueno Nuevo', email: 'duenonuevo@test.local', password: testPassword },
      },
    });
    assert.equal(negocio.status, 201);
    const [duenoRows] = await pool.query(
      'SELECT debe_cambiar_password FROM usuarios WHERE email = ?',
      ['duenonuevo@test.local']
    );
    assert.equal(Number(duenoRows[0].debe_cambiar_password), 1);

    const duenoCookie = (await login(duenoA.email)).cookie;
    await crearEmpleado(duenoCookie, 'Empleado Flag', 'empleadoflag@test.local');
    const [empleadoRows] = await pool.query(
      'SELECT debe_cambiar_password FROM usuarios WHERE email = ?',
      ['empleadoflag@test.local']
    );
    assert.equal(Number(empleadoRows[0].debe_cambiar_password), 1);
  });

  it('con el flag activo solo permite sesión, logout y cambio de contraseña', async () => {
    const duenoCookie = (await login(duenoA.email)).cookie;
    await crearEmpleado(duenoCookie, 'Empleado Restringido', 'restringido@test.local');

    const cookie = (await login('restringido@test.local')).cookie;
    const me = await api('/api/auth/me', { cookie });
    assert.equal(me.status, 200);
    assert.equal(me.data.debe_cambiar_password, true);

    for (const ruta of ['/api/productos', '/api/ventas', '/api/usuarios', '/api/negocios']) {
      const res = await api(ruta, { cookie });
      assert.equal(res.status, 403, ruta);
      assert.equal(res.data.debe_cambiar_password, true, ruta);
    }

    const logout = await api('/api/auth/logout', { method: 'POST', cookie });
    assert.equal(logout.status, 200);
  });

  it('valida contraseña actual, nueva y repetición', async () => {
    const duenoCookie = (await login(duenoA.email)).cookie;
    await crearEmpleado(duenoCookie, 'Empleado Validacion', 'validacion@test.local');
    const cookie = (await login('validacion@test.local')).cookie;

    assert.equal((await api('/api/auth/password', { method: 'POST', cookie, body: {} })).status, 400);
    assert.equal((await cambiarPassword(cookie, testPassword, 'corta')).status, 400);
    assert.equal((await cambiarPassword(cookie, testPassword, 'OtraClave123', 'Distinta123')).status, 400);
    assert.equal((await cambiarPassword(cookie, testPassword, testPassword)).status, 400);

    const nueva = 'NuevaClave456';
    const cambio = await cambiarPassword(cookie, testPassword, nueva);
    assert.equal(cambio.status, 200);
    assert.equal(cambio.data.debe_cambiar_password, false);
    assert.ok(cambio.cookie);

    const [rows] = await pool.query(
      `SELECT u.debe_cambiar_password, u.sesion_version, u.password_hash
       FROM usuarios u WHERE u.email = ?`,
      ['validacion@test.local']
    );
    assert.equal(Number(rows[0].debe_cambiar_password), 0);
    assert.equal(Number(rows[0].sesion_version), 1);
    assert.equal(await bcrypt.compare(nueva, rows[0].password_hash), true);
  });

  it('rechaza contraseña actual incorrecta y limita los intentos', async () => {
    const duenoCookie = (await login(duenoA.email)).cookie;
    await crearEmpleado(duenoCookie, 'Empleado Actual', 'actualincorrecta@test.local');
    const cookie = (await login('actualincorrecta@test.local')).cookie;

    const incorrecta = await cambiarPassword(cookie, 'Incorrecta123', 'NuevaClave456');
    assert.equal(incorrecta.status, 400);
    assert.match(incorrecta.data.error, /actual es incorrecta/i);
    assert.equal((await cambiarPassword(cookie, testPassword, 'NuevaClave456')).status, 200);

    await crearEmpleado(duenoCookie, 'Empleado Limite', 'limite@test.local');
    const limiteCookie = (await login('limite@test.local')).cookie;
    for (let i = 0; i < 5; i += 1) {
      assert.equal((await cambiarPassword(limiteCookie, 'Incorrecta123', 'NuevaClave456')).status, 400);
    }
    assert.equal((await cambiarPassword(limiteCookie, 'Incorrecta123', 'NuevaClave456')).status, 429);
  });

  it('emite cookie nueva, invalida las otras sesiones y permite cambiarla de nuevo', async () => {
    const duenoCookie = (await login(duenoA.email)).cookie;
    await crearEmpleado(duenoCookie, 'Empleado Sesiones', 'sesiones@test.local');

    const sesion1 = (await login('sesiones@test.local')).cookie;
    const sesion2 = (await login('sesiones@test.local')).cookie;
    assert.equal((await api('/api/auth/me', { cookie: sesion1 })).status, 200);
    assert.equal((await api('/api/auth/me', { cookie: sesion2 })).status, 200);

    const nueva = 'NuevaClave789';
    const cambio = await cambiarPassword(sesion1, testPassword, nueva);
    assert.equal(cambio.status, 200);
    assert.ok(cambio.cookie);
    assert.notEqual(cambio.cookie, sesion1);

    const [versionRows] = await pool.query(
      'SELECT sesion_version FROM usuarios WHERE email = ?',
      ['sesiones@test.local']
    );
    assert.equal(Number(versionRows[0].sesion_version), 1);

    assert.equal((await api('/api/auth/me', { cookie: sesion1 })).status, 401);
    assert.equal((await api('/api/auth/me', { cookie: sesion2 })).status, 401);
    const me = await api('/api/auth/me', { cookie: cambio.cookie });
    assert.equal(me.status, 200);
    assert.equal(me.data.debe_cambiar_password, false);
    assert.equal((await api('/api/productos', { cookie: cambio.cookie })).status, 200);

    assert.equal((await login('sesiones@test.local', testPassword)).status, 401);
    const relogin = await login('sesiones@test.local', nueva);
    assert.equal(relogin.status, 200);

    const segunda = await cambiarPassword(cambio.cookie, nueva, 'TerceraClave321');
    assert.equal(segunda.status, 200);
    assert.equal((await api('/api/auth/me', { cookie: relogin.cookie })).status, 401);
    assert.equal((await api('/api/auth/me', { cookie: segunda.cookie })).status, 200);
    assert.equal((await login('sesiones@test.local', 'TerceraClave321')).status, 200);
  });

  it('superadmin también puede cambiar su contraseña', async () => {
    const cookie = (await login(superadmin.email)).cookie;
    const cambio = await cambiarPassword(cookie, testPassword, 'SuperNueva123');
    assert.equal(cambio.status, 200);
    assert.equal((await api('/api/auth/me', { cookie: cambio.cookie })).status, 200);
  });
});
