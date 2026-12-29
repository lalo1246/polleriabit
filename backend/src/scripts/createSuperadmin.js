import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { isEmail } from '../validation.js';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: Boolean(process.stdin.isTTY),
});
const lines = rl[Symbol.asyncIterator]();
const originalOutput = rl.output;

async function ask(prompt, hidden = false) {
  process.stdout.write(prompt);
  if (hidden) {
    rl.output = { write: () => true };
  }
  try {
    const { value, done } = await lines.next();
    if (done) throw new Error('Entrada incompleta');
    return value;
  } finally {
    rl.output = originalOutput;
    if (hidden && !process.stdin.isTTY) {
      process.stdout.write('\n');
    }
  }
}

async function main() {
  const email = (await ask('Email del superadmin: ')).trim().toLowerCase();
  const password = await ask('Contraseña (mínimo 8 caracteres): ', true);
  const confirm = await ask('Repetí la contraseña: ', true);

  if (!isEmail(email)) throw new Error('Email inválido');
  if (password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres');
  if (password !== confirm) throw new Error('Las contraseñas no coinciden');

  const [existing] = await pool.query('SELECT id FROM usuarios WHERE LOWER(email) = ?', [email]);
  if (existing.length) throw new Error('Ya existe un usuario con ese email');

  const [supers] = await pool.query("SELECT id FROM usuarios WHERE rol = 'superadmin' LIMIT 1");
  if (supers.length) throw new Error('Ya existe un superadmin');

  const passwordHash = await bcrypt.hash(password, 12);
  const [result] = await pool.query(
    `INSERT INTO usuarios (negocio_id, nombre, email, password_hash, rol, activo)
     VALUES (NULL, 'Administrador del sistema', ?, ?, 'superadmin', 1)`,
    [email, passwordHash]
  );
  console.log(`Superadmin creado con id ${result.insertId}`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    rl.close();
    await pool.end();
  });
