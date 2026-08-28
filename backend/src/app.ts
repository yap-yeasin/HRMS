import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import apiRoutes from './routes';
import openapiRoutes from './routes/openapi.routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

export function buildApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      // No origin restriction in dev (undefined = reflect request origin).
      // Set CORS_ALLOWED_ORIGINS to a comma-separated list before any
      // non-local deployment — see docs/SECURITY.md.
      origin: env.corsAllowedOrigins.length > 0 ? env.corsAllowedOrigins : true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

  // Login rate limiting per API spec §23.
  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });
  app.use('/api/v1/auth/login', authLimiter);

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/docs', openapiRoutes); // GET /docs/openapi.json, /docs/openapi.yaml — public, per API spec §24

  app.use('/api/v1', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
