import express from 'express';
import { portalApiRouter } from '../src/server/routes.ts';

const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '50mb' }));

app.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('CDN-Cache-Control', 'no-store');
  next();
});

app.use('/api', portalApiRouter);
app.use('/', portalApiRouter);

export default app;
