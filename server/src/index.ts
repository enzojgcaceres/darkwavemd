import express from 'express';

// Proxy del copiloto (Fase 4). En Fase 1 solo expone un health check.
// La API key se lee de process.env en el server; nunca se manda al frontend.
const app = express();
const port = Number(process.env.PORT ?? 3001);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.listen(port, () => {
  console.log(`server escuchando en http://localhost:${port}`);
});
