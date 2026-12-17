import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { authRouter } from './routes/auth.js';
import { publicRouter } from './routes/public.js';
import { platformRouter } from './routes/platform.js';
import { schoolRouter } from './routes/school.js';

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

export function createApp() {
  const app = express();
  app.set('trust proxy', env.trustProxy);
  app.disable('x-powered-by');
  app.use(helmet());
  // The client is served from the same origin (Vite proxies /api in development),
  // so no CORS headers are sent and other origins cannot read responses.
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Block MongoDB operator injection ($gt, $ne, etc.) and prototype pollution keys in all inputs.
  const hasUnsafeKey = (val) => {
    if (!val || typeof val !== 'object') return false;
    if (Array.isArray(val)) return val.some(hasUnsafeKey);
    return Object.keys(val).some((k) => k.startsWith('$') || k === '__proto__' || k === 'constructor' || hasUnsafeKey(val[k]));
  };
  app.use((req, res, next) => {
    if (hasUnsafeKey(req.body) || hasUnsafeKey(req.query) || hasUnsafeKey(req.params)) {
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Disallowed characters in input' } });
    }
    return next();
  });

  app.get('/api/health', (_req, res) => {
    const up = mongoose.connection.readyState === 1;
    res.status(up ? 200 : 503).json({ status: up ? 'ok' : 'database unavailable' });
  });
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/auth', authRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/platform', platformRouter);
  app.use('/api/school', schoolRouter);
  app.use('/api', (_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'No such endpoint' } }));

  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, _next) => {
    let status = error.status || 500;
    let code = error.code || 'ERROR';
    let message = error.message;
    if (error.code === 11000) {
      status = 409;
      code = 'DUPLICATE';
      message = 'That record already exists';
    } else if (error.name === 'ValidationError' || error.name === 'CastError') {
      status = 422;
      code = 'VALIDATION_FAILED';
      message = 'Invalid input';
    }
    if (status >= 500) {
      console.error(`${req.method} ${req.path}`, error);
      code = 'SERVER_ERROR';
      message = 'Something went wrong';
    }
    res.status(status).json({ error: { code, message, details: error.details } });
  });

  return app;
}
