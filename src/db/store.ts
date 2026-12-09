import { PgStore } from './pg-store.ts';
import { SqliteStore } from './sqlite-store.ts';
import type { AppStore, DefaultVehicleSeed } from './types.ts';

const pgStore = new PgStore();
const sqliteStore = new SqliteStore();

let activeStore: AppStore | null = null;
let initPromise: Promise<AppStore> | null = null;

function hasCloudSqlConfig(): boolean {
  return Boolean(
    process.env['SQL_HOST'] && process.env['SQL_USER'] && process.env['SQL_DB_NAME']
  );
}

export function isStoreInitialized(): boolean {
  return activeStore !== null;
}

export async function getStore(defaultVehicles: DefaultVehicleSeed[]): Promise<AppStore> {
  if (activeStore) return activeStore;
  if (!initPromise) {
    initPromise = (async () => {
      if (hasCloudSqlConfig()) {
        try {
          await pgStore.init(defaultVehicles);
          activeStore = pgStore;
          return pgStore;
        } catch (pgError) {
          console.error(
            'Cloud SQL unavailable in this runtime, activating local SQLite fallback:',
            pgError instanceof Error ? pgError.message : pgError
          );
        }
      }
      try {
        await sqliteStore.init(defaultVehicles);
        activeStore = sqliteStore;
        return sqliteStore;
      } catch (sqliteError) {
        initPromise = null;
        throw new Error('Datenbankinitialisierung fehlgeschlagen.', { cause: sqliteError });
      }
    })();
  }
  return initPromise;
}
