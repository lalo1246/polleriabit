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

const { pool } = await import('../src/db.js');
const { createApp } = await import('../src/app.js');
const { resetTestDatabase } = await import('./setup.js');

const app = createApp();
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const testPassword = 'Secreta123';

let superadmin;
let duenoA;
let empleadoA;
let negocioA;
let negocioB;
let productoA;

async function api(path, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data, cookie: res.headers.get('set-cookie') };
}

async function login(email, password = testPassword) {
  return api('/api/auth/login', { method: 'POST', body: { email, password } });
}

async function crearUsuario({ negocioId, nombre, email, rol }) {
  const passwordHash = await bcrypt.hash(testPassword, 12);
  const [result] = await pool.query(
    `INSERT INTO usuarios (negocio_id, nombre, email, password_hash, rol, activo)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [negocioId, nombre, email, passwordHash, rol]
  );
  return { id: Number(result.insertId), negocioId, nombre, email, rol };
}

before(async () => {
  await resetTestDatabase();
  const superHash = await bcrypt.hash(testPassword, 12);
  const [sr] = await pool.query(
    `INSERT INTO usuarios (negocio_id, nombre, email, password_hash, rol, activo)
     VALUES (NULL, 'Super', 'super@test.local', ?, 'superadmin', 1)`,
    [superHash]
  );
  superadmin = { id: Number(sr.insertId), email: 'super@test.local' };

  const [na] = await pool.query(`INSERT INTO negocios (nombre, estado) VALUES ('Negocio A', 'activo')`);
  negocioA = Number(na.insertId);
  const [nb] = await pool.query(`INSERT INTO negocios (nombre, estado) VALUES ('Negocio B', 'activo')`);
  negocioB = Number(nb.insertId);

  duenoA = await crearUsuario({ negocioId: negocioA, nombre: 'Dueno A', email: 'duenoa@test.local', rol: 'dueno' });
  await crearUsuario({ negocioId: negocioB, nombre: 'Dueno B', email: 'duenob@test.local', rol: 'dueno' });
  empleadoA = await crearUsuario({ negocioId: negocioA, nombre: 'Empleado A', email: 'empleadoa@test.local', rol: 'empleado' });

  const [insumo] = await pool.query(
    `INSERT INTO insumos (negocio_id, nombre, unidad) VALUES (?, 'Pollo A', 'kg')`,
    [negocioA]
  );
  const [prod] = await pool.query(
    `INSERT INTO productos (negocio_id, nombre, unidad_venta, precio, insumo_id, activo)
     VALUES (?, 'Pollo entero', 'kg', 4000.00, ?, 1)`,
    [negocioA, insumo.insertId]
  );
  productoA = Number(prod.insertId);
  await pool.query(
    `INSERT INTO compras
      (negocio_id, insumo_id, fecha, cantidad, presentacion, cantidad_envases,
       contenido_por_envase, unidad_base, costo_total, costo_unitario_base)
     VALUES (?, ?, NOW(), 10.000, 'kg', 1.000, 10.000, 'kg', 25000.00, 2500.0000)`,
    [negocioA, insumo.insertId]
  );
  await pool.query(
    `INSERT INTO ventas (negocio_id, usuario_id, cliente_id, zona_id, origen, estado, medio_pago,
      subtotal, adicional_envio, total, pago_cadete, texto_transcripto)
     VALUES (?, ?, NULL, NULL, 'web', 'confirmada', 'efectivo', 4000.00, 0.00, 4000.00, 0.00, NULL)`,
    [negocioA, duenoA.id]
  );
});

after(async () => {
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeIdleConnections?.();
  });
  await pool.end().catch(() => {});
});

describe('superadmin panel', () => {
  it('lista negocios con dueño y permite ver datos de un negocio', async () => {
    const cookie = (await login(superadmin.email)).cookie;

    const lista = await api('/api/negocios', { cookie });
    assert.equal(lista.status, 200);
    const a = lista.data.find((n) => n.id === negocioA);
    assert.equal(a.nombre, 'Negocio A');
    assert.equal(a.estado, 'activo');
    assert.equal(a.dueno_nombre, 'Dueno A');
    assert.equal(a.dueno_email, 'duenoa@test.local');

    const detalle = await api(`/api/negocios/${negocioA}`, { cookie });
    assert.equal(detalle.status, 200);
    assert.deepEqual(detalle.data, { id: negocioA, nombre: 'Negocio A', estado: 'activo' });

    const usuarios = await api(`/api/negocios/${negocioA}/usuarios`, { cookie });
    assert.equal(usuarios.status, 200);
    assert.ok(usuarios.data.length >= 2);
    assert.ok(usuarios.data.every((u) => u.negocio_id === negocioA));
    assert.ok(usuarios.data.every((u) => !('password_hash' in u)));

    const productos = await api(`/api/negocios/${negocioA}/productos`, { cookie });
    assert.equal(productos.status, 200);
    assert.deepEqual(productos.data.map((p) => p.id), [productoA]);

    const ventas = await api(`/api/negocios/${negocioA}/ventas`, { cookie });
    assert.equal(ventas.status, 200);
    assert.equal(ventas.data.ventas.length, 1);
    assert.equal(ventas.data.ventas[0].total, '4000.00');
    assert.equal(ventas.data.resumen.total_vendido, '4000.00');
    assert.equal(ventas.data.resumen.total_pendiente, '0.00');

    const compras = await api(`/api/negocios/${negocioA}/compras`, { cookie });
    assert.equal(compras.status, 200);
    assert.equal(compras.data.length, 1);
    assert.equal(compras.data[0].insumo, 'Pollo A');
  });

  it('crea negocio con dueño en una transacción; si el email ya existe no crea el negocio', async () => {
    const cookie = (await login(superadmin.email)).cookie;
    const antes = await pool.query('SELECT COUNT(*) AS total FROM negocios');
    const totalAntes = Number(antes[0][0].total);

    const invalido = await api('/api/negocios', {
      method: 'POST',
      cookie,
      body: { nombre: 'Negocio Roto', dueno: { nombre: 'X', email: 'mal', password: 'corta' } },
    });
    assert.equal(invalido.status, 400);
    const despuesInvalido = await pool.query('SELECT COUNT(*) AS total FROM negocios');
    assert.equal(Number(despuesInvalido[0][0].total), totalAntes);

    const dup = await api('/api/negocios', {
      method: 'POST',
      cookie,
      body: { nombre: 'Negocio Duplicado', dueno: { nombre: 'Otro', email: 'duenoa@test.local', password: testPassword } },
    });
    assert.equal(dup.status, 409);
    assert.match(dup.data.error, /email del dueño ya está registrado/i);
    const [negociosDup] = await pool.query('SELECT id FROM negocios WHERE nombre = ?', ['Negocio Duplicado']);
    assert.equal(negociosDup.length, 0);
  });

  it('dueño y empleado no pueden usar el acceso de superadmin por negocio', async () => {
    for (const usuario of [duenoA, empleadoA]) {
      const cookie = (await login(usuario.email)).cookie;
      assert.equal((await api('/api/negocios', { cookie })).status, 403);
      assert.equal((await api(`/api/negocios/${negocioA}`, { cookie })).status, 403);
      assert.equal((await api(`/api/negocios/${negocioA}/usuarios`, { cookie })).status, 403);
      assert.equal((await api(`/api/negocios/${negocioA}/productos`, { cookie })).status, 403);
      assert.equal((await api(`/api/negocios/${negocioA}/ventas`, { cookie })).status, 403);
      assert.equal((await api(`/api/negocios/${negocioA}/compras`, { cookie })).status, 403);
      assert.equal((await api(`/api/negocios/${negocioB}/usuarios`, { cookie })).status, 403);
    }
  });

  it('devuelve 404 para negocio inexistente', async () => {
    const cookie = (await login(superadmin.email)).cookie;
    assert.equal((await api('/api/negocios/999999', { cookie })).status, 404);
    assert.equal((await api('/api/negocios/999999/usuarios', { cookie })).status, 404);
  });
});
