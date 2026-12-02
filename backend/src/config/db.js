import mongoose from 'mongoose';
import { env } from './env.js';

const CACHE_KEY = '__freshcartMongooseCache';
if (!globalThis[CACHE_KEY]) {
  globalThis[CACHE_KEY] = { conn: null, promise: null, uri: '', memoryServer: null };
}
const cache = globalThis[CACHE_KEY];

export async function connectDB(uriOverride) {
  if (!uriOverride && process.env.USE_MEMORY_DB === 'true' && (env.isProd || env.isVercel)) {
    throw new Error('In-memory database mode is strictly disabled in production and Vercel serverless environments.');
  }

  let targetUri = uriOverride || env.mongodbUri;

  if (!uriOverride && env.useMemoryDb) {
    if (!cache.memoryServer) {
      const { MongoMemoryReplSet } = await import('mongodb-memory-server');
      cache.memoryServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
      console.info('[DB] Started embedded MongoDB replica set for development/testing.');
    }
    targetUri = cache.memoryServer.getUri('freshcart');
  }

  if (!targetUri) {
    throw new Error('Missing MONGODB_URI. Configure a permanent MongoDB Atlas URI in your environment variables.');
  }

  if (mongoose.connection.readyState === 1 && (!uriOverride || cache.uri === targetUri)) {
    cache.conn = mongoose.connection;
    return cache.conn;
  }

  if (!cache.promise || (uriOverride && cache.uri !== targetUri)) {
    cache.uri = targetUri;
    mongoose.set('strictQuery', true);
    cache.promise = mongoose
      .connect(targetUri, {
        serverSelectionTimeoutMS: 8000,
        maxPoolSize: env.isVercel ? 10 : 20,
      })
      .then((mongooseInstance) => {
        console.info(`[DB] Connected to MongoDB (${mongooseInstance.connection.name})`);
        cache.conn = mongooseInstance.connection;
        return cache.conn;
      })
      .catch((err) => {
        cache.promise = null;
        cache.conn = null;
        throw err;
      });
  }

  return cache.promise;
}

export async function disconnectDB() {
  cache.promise = null;
  cache.conn = null;
  cache.uri = '';
  await mongoose.disconnect();
  if (cache.memoryServer) {
    await cache.memoryServer.stop();
    cache.memoryServer = null;
  }
}

