import type { z } from 'zod';
import {
  customFoodSchema,
  diaryEntrySchema,
  savedMealSchema,
  targetsSchema,
  type CustomFood,
  type DiaryEntry,
  type SavedMeal,
  type Targets,
} from '../model';
import { inTransaction, openDatabase, requestResult } from './idb';
import type { DiaryStore, GuestData } from './types';

const DATABASE = 'metrimunch-diary';
const VERSION = 1;

/** Every store, so a full read or clear stays in one transaction. */
const STORES = ['entries', 'customFoods', 'savedMeals', 'targets'];

function upgrade(db: IDBDatabase): void {
  const entries = db.createObjectStore('entries', { keyPath: 'id' });
  entries.createIndex('date', 'date');
  entries.createIndex('loggedAt', 'loggedAt');
  db.createObjectStore('customFoods', { keyPath: 'id' });
  db.createObjectStore('savedMeals', { keyPath: 'id' });
  db.createObjectStore('targets', { keyPath: 'effectiveFrom' });
}

/**
 * Keeps only records that still match the schema. Anything else (edited by
 * hand, or written by an older version) is skipped rather than trusted.
 */
function valid<T>(schema: z.ZodType<T>, records: unknown[]): T[] {
  return records.flatMap((record) => {
    const parsed = schema.safeParse(record);
    return parsed.success ? [parsed.data] : [];
  });
}

/** A guest's diary, kept in this browser only. */
export class LocalDiaryStore implements DiaryStore {
  readonly owner = 'guest';
  private connection: Promise<IDBDatabase> | null = null;

  private db(): Promise<IDBDatabase> {
    this.connection ??= openDatabase(DATABASE, VERSION, upgrade);
    return this.connection;
  }

  private async all<T>(store: string, schema: z.ZodType<T>, query?: IDBKeyRange): Promise<T[]> {
    const db = await this.db();
    const records = await requestResult(
      db.transaction(store).objectStore(store).getAll(query) as IDBRequest<unknown[]>,
    );
    return valid(schema, records);
  }

  private async put(store: string, records: unknown[]): Promise<void> {
    const db = await this.db();
    await inTransaction(db, [store], 'readwrite', (transaction) => {
      for (const record of records) transaction.objectStore(store).put(record);
    });
  }

  private async remove(store: string, key: string): Promise<void> {
    const db = await this.db();
    await inTransaction(db, [store], 'readwrite', (transaction) => {
      transaction.objectStore(store).delete(key);
    });
  }

  async entriesOn(date: string): Promise<DiaryEntry[]> {
    const db = await this.db();
    const records = await requestResult(
      db.transaction('entries').objectStore('entries').index('date').getAll(date) as IDBRequest<
        unknown[]
      >,
    );
    return valid(diaryEntrySchema, records).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
  }

  async recentEntries(limit: number): Promise<DiaryEntry[]> {
    const entries = await this.all('entries', diaryEntrySchema);
    return entries.sort((a, b) => b.loggedAt.localeCompare(a.loggedAt)).slice(0, limit);
  }

  // Async so a validation error rejects the promise rather than throwing.
  async addEntries(entries: DiaryEntry[]): Promise<void> {
    await this.put(
      'entries',
      entries.map((entry) => diaryEntrySchema.parse(entry)),
    );
  }

  async updateEntry(entry: DiaryEntry): Promise<void> {
    await this.put('entries', [diaryEntrySchema.parse(entry)]);
  }

  deleteEntry(id: string): Promise<void> {
    return this.remove('entries', id);
  }

  async customFoods(): Promise<CustomFood[]> {
    const foods = await this.all('customFoods', customFoodSchema);
    return foods.sort((a, b) => a.name.localeCompare(b.name));
  }

  async saveCustomFood(food: CustomFood): Promise<void> {
    await this.put('customFoods', [customFoodSchema.parse(food)]);
  }

  deleteCustomFood(id: string): Promise<void> {
    return this.remove('customFoods', id);
  }

  async savedMeals(): Promise<SavedMeal[]> {
    const meals = await this.all('savedMeals', savedMealSchema);
    return meals.sort((a, b) => a.name.localeCompare(b.name));
  }

  async saveMeal(meal: SavedMeal): Promise<void> {
    await this.put('savedMeals', [savedMealSchema.parse(meal)]);
  }

  deleteMeal(id: string): Promise<void> {
    return this.remove('savedMeals', id);
  }

  targets(): Promise<Targets[]> {
    return this.all('targets', targetsSchema);
  }

  async saveTargets(targets: Targets): Promise<void> {
    await this.put('targets', [targetsSchema.parse(targets)]);
  }

  /** Everything on this device, for moving into an account. */
  async everything(): Promise<GuestData> {
    const [entries, customFoods, savedMeals, targets] = await Promise.all([
      this.all('entries', diaryEntrySchema),
      this.all('customFoods', customFoodSchema),
      this.all('savedMeals', savedMealSchema),
      this.all('targets', targetsSchema),
    ]);
    return { entries, customFoods, savedMeals, targets };
  }

  /** Forgets everything on this device, once it's safely in an account. */
  async clear(): Promise<void> {
    const db = await this.db();
    await inTransaction(db, STORES, 'readwrite', (transaction) => {
      for (const store of STORES) transaction.objectStore(store).clear();
    });
  }
}
