import mongoose from 'mongoose';

/**
 * Executes a callback inside a MongoDB ACID transaction when supported (replica set / Atlas / MemoryReplSet).
 * Gracefully falls back to non-transactional execution on single-node standalone MongoDB instances
 * so local development never crashes while atomic conditional updates still guard inventory.
 */
export async function runWithTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    const msg = String(error?.message || '');
    if (
      msg.includes('Transaction numbers are only allowed on a replica set member or mongos') ||
      error?.codeName === 'IllegalOperation'
    ) {
      return work(null);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

