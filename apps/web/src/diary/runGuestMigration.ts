import { guestStore } from './hooks';
import { migrateGuestData, type MigrationResult } from './migrateGuestData';

/**
 * The guest-to-account move, as its own module so the diary's storage code is
 * only downloaded when someone actually signs in.
 */
export function runGuestMigration(userId: string): Promise<MigrationResult | null> {
  return migrateGuestData(guestStore, userId);
}
