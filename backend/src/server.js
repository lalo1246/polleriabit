import { createApp } from './app.js';
import { runMigrations } from './migrations.js';

async function start() {
  try {
    await runMigrations();
  } catch (error) {
    console.error(String(error?.message || error));
    process.exit(1);
  }

  const app = createApp();
  const port = Number(process.env.PORT);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Backend escuchando en puerto ${port}`);
  });
}

start();
