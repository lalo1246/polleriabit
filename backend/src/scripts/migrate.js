import { runMigrations } from '../migrations.js';
import { pool } from '../db.js';

try {
  await runMigrations();
  console.log('Migraciones al día.');
} finally {
  await pool.end().catch(() => {});
}
