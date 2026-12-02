import { connectDB, disconnectDB } from '../src/config/db.js';
import { createInitialSuperAdmin } from '../src/services/adminBootstrapService.js';

async function main() {
  let exitCode = 0;
  try {
    await connectDB();
    const result = await createInitialSuperAdmin();

    if (result.created) {
      console.info(
        '[Admin Setup] Initial Super Admin created and verified:',
        JSON.stringify(
          {
            id: result.admin.id,
            name: result.admin.name,
            email: result.admin.email,
            role: result.admin.role,
            permissions: result.admin.permissions,
            status: result.admin.status,
            bcryptHashVerified: result.bcryptHashVerified,
          },
          null,
          2,
        ),
      );
    } else {
      console.warn(`[Admin Setup] ${result.message}`);
    }
  } catch (err) {
    console.error(`[Admin Setup] Failed: ${err?.message || err}`);
    exitCode = 1;
  } finally {
    await disconnectDB().catch(() => {});
  }
  if (exitCode !== 0) process.exit(exitCode);
}

main();

