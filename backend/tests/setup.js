import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';

const testDatabase = 'polleriabit_test';

function parseStatements(sql, dbName) {
  const adapted = sql
    .replace(/CREATE DATABASE IF NOT EXISTS `polleriabit`[\s\S]*?;/, '')
    .replace(/USE `polleriabit`;/, `USE \`${dbName}\`;`);

  const statements = [];
  let delimiter = ';';
  let buffer = '';

  for (const line of adapted.split(/\r?\n/)) {
    const match = line.match(/^\s*DELIMITER\s+(\S+)/i);
    if (match) {
      delimiter = match[1];
      continue;
    }
    const index = line.indexOf(delimiter);
    if (index !== -1) {
      buffer += line.slice(0, index) + '\n';
      const statement = buffer.trim();
      if (statement) statements.push(statement);
      buffer = line.slice(index + delimiter.length);
    } else {
      buffer += line + '\n';
    }
  }
  if (buffer.trim()) statements.push(buffer.trim());
  return statements;
}

export async function resetTestDatabase() {
  const connection = await mysql.createConnection({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT),
    user: 'root',
    password: process.env.MYSQL_ROOT_PASSWORD,
    multipleStatements: true,
    timezone: '-03:00',
    allowPublicKeyRetrieval: true,
  });

  try {
    await connection.query(`DROP DATABASE IF EXISTS \`${testDatabase}\``);
    await connection.query(`CREATE DATABASE \`${testDatabase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await connection.query(`USE \`${testDatabase}\``);

    const sql = await readFile('/database/init.sql', 'utf8');
    for (const statement of parseStatements(sql, testDatabase)) {
      await connection.query(statement);
    }
  } finally {
    await connection.end();
  }
}
