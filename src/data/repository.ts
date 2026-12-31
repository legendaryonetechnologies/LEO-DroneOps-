import { AppDatabase } from '../types/domain';
import { createSeedDatabase, SCHEMA_VERSION } from './seed';

const STORAGE_KEY = 'leo_droneops_db_v1';

/**
 * Future-integration-ready repository interface.
 * An authorized production backend API adapter can replace LocalStorageRepository
 * without modifying feature pages or domain calculations.
 */
export interface DroneOpsRepository {
  load(): AppDatabase;
  save(db: AppDatabase): void;
  reset(): AppDatabase;
  exportJson(db: AppDatabase): string;
}

export class LocalStorageRepository implements DroneOpsRepository {
  load(): AppDatabase {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = createSeedDatabase();
        this.save(seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw) as AppDatabase;
      if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== SCHEMA_VERSION) {
        const seeded = createSeedDatabase();
        this.save(seeded);
        return seeded;
      }
      return parsed;
    } catch {
      const seeded = createSeedDatabase();
      this.save(seeded);
      return seeded;
    }
  }

  save(db: AppDatabase): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (err) {
      console.error('Failed to persist LEO DroneOps state to localStorage:', err);
    }
  }

  reset(): AppDatabase {
    const seeded = createSeedDatabase();
    this.save(seeded);
    return seeded;
  }

  exportJson(db: AppDatabase): string {
    return JSON.stringify(db, null, 2);
  }
}

export const repository: DroneOpsRepository = new LocalStorageRepository();
