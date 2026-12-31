import { ApiError } from './errors.js';
import { pool } from './db.js';
import { isPositiveInt } from './validation.js';

function normalizarNombre(value) {
  const nombre = String(value ?? '').trim();
  if (!nombre || nombre.length > 120) throw new ApiError(400, 'Nombre de proveedor inválido');
  return nombre;
}

function normalizarOpcional(value, max, etiqueta) {
  if (value === null || value === undefined) return null;
  const texto = String(value).trim();
  if (!texto) return null;
  if (texto.length > max) throw new ApiError(400, `${etiqueta} inválidas`);
  return texto;
}

function validarProveedor(data, base = {}) {
  const nombre = normalizarNombre(data.nombre !== undefined ? data.nombre : base.nombre);
  const telefono = normalizarOpcional(data.telefono !== undefined ? data.telefono : base.telefono, 40, 'Teléfono');
  const observaciones = normalizarOpcional(
    data.observaciones !== undefined ? data.observaciones : base.observaciones,
    1000,
    'Observaciones'
  );
  return { nombre, telefono, observaciones };
}

async function obtenerProveedorPorId(ejecutor, negocioId, id) {
  const [rows] = await ejecutor.query(
    `SELECT id, negocio_id, nombre, telefono, observaciones, created_at, updated_at
     FROM proveedores WHERE negocio_id = ? AND id = ?`,
    [negocioId, id]
  );
  return rows[0] ?? null;
}

export async function obtenerProveedor(negocioId, id) {
  if (!isPositiveInt(id)) throw new ApiError(400, 'id de proveedor inválido');
  return obtenerProveedorPorId(pool, negocioId, Number(id));
}

export async function listarProveedores({ negocioId, q }) {
  const texto = String(q ?? '').trim();
  let sql = `SELECT id, negocio_id, nombre, telefono, observaciones, created_at, updated_at
             FROM proveedores WHERE negocio_id = ?`;
  const params = [negocioId];
  if (texto) {
    const patron = `%${texto.replace(/[\\%_]/g, '\\$&')}%`;
    sql += ' AND (nombre LIKE ? OR telefono LIKE ? OR observaciones LIKE ?)';
    params.push(patron, patron, patron);
  }
  sql += ' ORDER BY nombre, id LIMIT 200';
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function crearProveedor({ negocioId, data }) {
  const values = validarProveedor(data);
  const [result] = await pool.query(
    `INSERT INTO proveedores (negocio_id, nombre, telefono, observaciones)
     VALUES (?, ?, ?, ?)`,
    [negocioId, values.nombre, values.telefono, values.observaciones]
  );
  return obtenerProveedorPorId(pool, negocioId, Number(result.insertId));
}

export async function actualizarProveedor({ negocioId, proveedorId, data }) {
  if (!isPositiveInt(proveedorId)) throw new ApiError(400, 'id de proveedor inválido');
  const actual = await obtenerProveedorPorId(pool, negocioId, Number(proveedorId));
  if (!actual) throw new ApiError(404, 'Proveedor no encontrado');
  const values = validarProveedor(data, actual);
  await pool.query(
    `UPDATE proveedores SET nombre = ?, telefono = ?, observaciones = ?
     WHERE negocio_id = ? AND id = ?`,
    [values.nombre, values.telefono, values.observaciones, negocioId, Number(proveedorId)]
  );
  return obtenerProveedorPorId(pool, negocioId, Number(proveedorId));
}
