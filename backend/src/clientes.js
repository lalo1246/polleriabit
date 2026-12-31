import { ApiError } from './errors.js';
import { pool } from './db.js';
import { isPositiveInt } from './validation.js';

function normalizarNombre(value) {
  const nombre = String(value ?? '').trim();
  if (!nombre || nombre.length > 150) throw new ApiError(400, 'Nombre de cliente inválido');
  return nombre;
}

function normalizarOpcional(value, max, etiqueta) {
  if (value === null || value === undefined) return null;
  const texto = String(value).trim();
  if (!texto) return null;
  if (texto.length > max) throw new ApiError(400, `${etiqueta} inválido`);
  return texto;
}

function validarCliente(data, base = {}) {
  const nombre = normalizarNombre(data.nombre !== undefined ? data.nombre : base.nombre);
  const alias = normalizarOpcional(data.alias !== undefined ? data.alias : base.alias, 80, 'Alias');
  const telefono = normalizarOpcional(data.telefono !== undefined ? data.telefono : base.telefono, 40, 'Teléfono');
  const direccion = normalizarOpcional(data.direccion !== undefined ? data.direccion : base.direccion, 255, 'Dirección');
  return { nombre, alias, telefono, direccion };
}

async function obtenerClientePorId(ejecutor, negocioId, clienteId) {
  const [rows] = await ejecutor.query(
    `SELECT id, negocio_id, nombre, alias, telefono, direccion, created_at, updated_at
     FROM clientes WHERE negocio_id = ? AND id = ?`,
    [negocioId, clienteId]
  );
  return rows[0] ?? null;
}

export async function obtenerCliente(negocioId, clienteId) {
  if (!isPositiveInt(clienteId)) throw new ApiError(400, 'id de cliente inválido');
  return obtenerClientePorId(pool, negocioId, Number(clienteId));
}

export async function listarClientes({ negocioId, q }) {
  const texto = String(q ?? '').trim();
  let sql = `SELECT id, negocio_id, nombre, alias, telefono, direccion, created_at, updated_at
             FROM clientes WHERE negocio_id = ?`;
  const params = [negocioId];
  if (texto) {
    const patron = `%${texto.replace(/[\\%_]/g, '\\$&')}%`;
    sql += ` AND (nombre LIKE ? OR alias LIKE ? OR telefono LIKE ?)`;
    params.push(patron, patron, patron);
  }
  sql += ' ORDER BY nombre, id LIMIT 100';
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function crearCliente({ negocioId, data }) {
  const values = validarCliente(data);
  try {
    const [result] = await pool.query(
      `INSERT INTO clientes (negocio_id, nombre, alias, telefono, direccion)
       VALUES (?, ?, ?, ?, ?)`,
      [negocioId, values.nombre, values.alias, values.telefono, values.direccion]
    );
    return obtenerClientePorId(pool, negocioId, Number(result.insertId));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'Ya existe un cliente con ese teléfono en el negocio');
    }
    throw error;
  }
}

export async function actualizarCliente({ negocioId, clienteId, data }) {
  if (!isPositiveInt(clienteId)) throw new ApiError(400, 'id de cliente inválido');
  const actual = await obtenerClientePorId(pool, negocioId, Number(clienteId));
  if (!actual) throw new ApiError(404, 'Cliente no encontrado');
  const values = validarCliente(data, actual);
  try {
    await pool.query(
      `UPDATE clientes
       SET nombre = ?, alias = ?, telefono = ?, direccion = ?
       WHERE negocio_id = ? AND id = ?`,
      [values.nombre, values.alias, values.telefono, values.direccion, negocioId, Number(clienteId)]
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'Ya existe un cliente con ese teléfono en el negocio');
    }
    throw error;
  }
  return obtenerClientePorId(pool, negocioId, Number(clienteId));
}
