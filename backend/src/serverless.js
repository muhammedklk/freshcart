let cachedApp = null;
let cachedModulePromise = null;

async function loadServerlessModules() {
  if (!cachedModulePromise) {
    cachedModulePromise = Promise.all([import('./app.js'), import('./config/db.js')]).then(([appMod, dbMod]) => ({
      createApp: appMod.createApp,
      connectDB: dbMod.connectDB,
    }));
  }
  return cachedModulePromise;
}

export function normalizeServerlessUrl(rawUrl = '/api') {
  const parsed = new URL(rawUrl || '/api', 'http://localhost');

  if (parsed.searchParams.has('__fc_path')) {
    const rawSubPath = (parsed.searchParams.get('__fc_path') || '').replace(/^\/+/, '');
    parsed.searchParams.delete('__fc_path');
    const cleanSubPath = rawSubPath.replace(/^api\/?/i, '').replace(/^index\.js\/?/i, '');
    parsed.pathname = cleanSubPath ? `/api/${cleanSubPath}` : '/api';
  } else if (parsed.pathname === '/api/index.js' || parsed.pathname.startsWith('/api/index.js/')) {
    parsed.pathname = parsed.pathname.replace('/api/index.js', '/api') || '/api';
  } else if (!parsed.pathname.startsWith('/api')) {
    parsed.pathname = `/api${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}`;
  }

  return `${parsed.pathname}${parsed.search}`;
}

/**
 * Serverless request adapter for Vercel Node.js Functions.
 * Preserves HTTP methods, query parameters, cookies, and Express routing without starting a listener or calling process.exit().
 */
export async function handleServerlessRequest(req, res) {
  try {
    req.url = normalizeServerlessUrl(req.url);

    const { createApp, connectDB } = await loadServerlessModules();
    await connectDB();
    if (!cachedApp) {
      cachedApp = createApp();
    }
    return cachedApp(req, res);
  } catch (err) {
    cachedModulePromise = null;
    console.error('[Serverless] Request handling failed:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          success: false,
          message: err?.message || 'Backend service unavailable. Check MongoDB connection and environment variables.',
        }),
      );
    }
    return undefined;
  }
}

