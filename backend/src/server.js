import { createApp } from './app.js';

const app = createApp();
const port = Number(process.env.PORT);

app.listen(port, '0.0.0.0', () => {
  console.log(`Backend escuchando en puerto ${port}`);
});
