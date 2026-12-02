import { createApp } from './app.js';
import { connectDB } from './config/db.js';

let cachedApp = null;

function getApp() {
  if (!cachedApp) {
    cachedApp = createApp();
  }
  return cachedApp;
}

/**
 * Serverless request adapter for Vercel Node.js Functions.
 * Preserves HTTP methods, query parameters, cookies, and Express routing without starting a listener or calling process.exit().
 */
export async function handleServerlessRequest(req, res) {
  try {
    if (req.url && !req.url.startsWith('/api')) {
      req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
    }

    await connectDB();
    const app = getApp();
    return app(req, res);
  } catch (err) {
    console.error('[Serverless] Request handling failed:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          success: false,
          message:
            process.env.NODE_ENV === 'production'
              ? 'Backend service unavailable. Check MongoDB connection and environment variables.'
              : err?.message || 'Serverless initialization error',
        }),
      );
    }
    return undefined;
  }
}

