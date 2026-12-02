import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { seedDatabase } from './services/seedService.js';
import { createApp } from './app.js';

async function bootstrap() {
  await connectDB();

  // Strictly block automatic seeding in production deployments
  if (!env.isProd && !env.isVercel && (env.useMemoryDb || process.env.AUTO_SEED === 'true')) {
    const summary = await seedDatabase();
    console.info('[Seed] Database synced with catalog:', summary);
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.info(`[Server] FreshCart API listening on http://127.0.0.1:${env.port}`);
  });

  const shutdown = async (signal) => {
    console.info(`[Server] ${signal} received, shutting down cleanly...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    console.error('[Fatal] Unhandled promise rejection:', reason);
    shutdown('unhandledRejection');
  });
}

bootstrap().catch((error) => {
  console.error('[Fatal] Failed to start FreshCart backend:', error);
  process.exit(1);
});

