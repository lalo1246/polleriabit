import { readFile } from 'node:fs/promises';
import { pool } from '../db.js';
import { parseSqlStatements } from '../migrations.js';

const env = process.env.NODE_ENV || 'development';
if (env === 'production') {
  console.error('El seed de desarrollo no se ejecuta en producción.');
  process.exit(1);
}

const database = process.env.MYSQL_DATABASE;
if (!database || database === 'polleriabit_test') {
  console.error('El seed debe ejecutarse contra la base de desarrollo.');
  process.exit(1);
}

const sql = await readFile('/database/seed.sql', 'utf8');
const statements = parseSqlStatements(sql).filter((s) => !/^USE\s+/i.test(s));
const conn = await pool.getConnection();
try {
  for (const statement of statements) {
    await conn.query(statement);
  }
  console.log('Seed de desarrollo aplicado.');
} finally {
  conn.release();
  await pool.end().catch(() => {});
}
