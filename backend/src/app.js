import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { corsOptionsDelegate } from './config/cors.js';
import { env } from './config/env.js';
import { csrfOriginGuard } from './middleware/csrfMiddleware.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import { generalLimiter } from './middleware/rateLimitMiddleware.js';
import { sanitizeRequest } from './middleware/sanitizeMiddleware.js';
import apiRoutes from './routes/index.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());
  app.use(cors(corsOptionsDelegate));
  app.use(['/api', '/api/v1'], generalLimiter);

  app.use(
    express.json({
      limit: '1mb',
      verify(req, _res, buf) {
        if (req.originalUrl.includes('/payments/webhook')) {
          req.rawBody = buf.toString('utf8');
        }
      },
    }),
  );
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use(csrfOriginGuard);
  app.use(sanitizeRequest);

  app.use(['/api/auth', '/api/v1/auth', '/api/admin', '/api/v1/admin', '/api/orders', '/api/v1/orders', '/api/payments', '/api/v1/payments'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  if (env.nodeEnv !== 'test') {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        console.info(`[HTTP] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
      });
      next();
    });
  }

  app.get('/', (_req, res) => {
    res.json({
      success: true,
      message: 'FreshCart Backend API server running',
      data: { health: '/api/health', v1: '/api/v1/health', version: '1.0.0' },
    });
  });

  app.use('/api/v1', apiRoutes);
  app.use('/api', apiRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
