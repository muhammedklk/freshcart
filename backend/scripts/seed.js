import { connectDB, disconnectDB } from '../src/config/db.js';
import { seedDatabase } from '../src/services/seedService.js';

async function main() {
  try {
    await connectDB();
    const summary = await seedDatabase({ seedUsers: true });
    console.info('[Seed] Completed successfully:', JSON.stringify(summary, null, 2));
  } finally {
    await disconnectDB();
  }
}

main().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});

