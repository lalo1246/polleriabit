import mysql from 'mysql2/promise';
import { runMigrations } from '../src/migrations.js';

const testDatabase = 'polleriabit_test';

export async function resetTestDatabase() {
  const rootPassword = process.env.MYSQL_ROOT_PASSWORD;
  if (!rootPassword) {
    throw new Error('MYSQL_ROOT_PASSWORD es obligatorio para crear polleriabit_test');
  }
  if (process.env.MYSQL_DATABASE !== testDatabase) {
    throw new Error(`Los tests solo pueden correr sobre ${testDatabase}`);
  }

  const admin = await mysql.createConnection({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT),
    user: 'root',
    password: rootPassword,
    multipleStatements: false,
    timezone: '-03:00',
    allowPublicKeyRetrieval: true,
  });

  try {
    await admin.query(`DROP DATABASE IF EXISTS \`${testDatabase}\``);
    await admin.query(`CREATE DATABASE \`${testDatabase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally {
    await admin.end();
  }

  const testPool = mysql.createPool({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT),
    database: testDatabase,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    waitForConnections: true,
    connectionLimit: 2,
    timezone: '-03:00',
    allowPublicKeyRetrieval: true,
  });

  try {
    await runMigrations({ connection: testPool, database: testDatabase, logger: { log() {} } });
  } finally {
    await testPool.end();
  }
}
