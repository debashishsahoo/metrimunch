import type { CustomFood, DiaryEntry, SavedMeal, Targets } from '../model';

/**
 * Where diary data lives. Guests use the device (IndexedDB); signed-in
 * people use their account. Pages only ever talk to this interface.
 */
export interface DiaryStore {
  /** "guest", or the account's user id. Part of every cache key. */
  readonly owner: string;

  entriesOn(date: string): Promise<DiaryEntry[]>;
  /** The most recently logged entries, newest first, for "log again". */
  recentEntries(limit: number): Promise<DiaryEntry[]>;
  addEntries(entries: DiaryEntry[]): Promise<void>;
  /** Replaces an entry (same id). */
  updateEntry(entry: DiaryEntry): Promise<void>;
  deleteEntry(id: string): Promise<void>;

  customFoods(): Promise<CustomFood[]>;
  saveCustomFood(food: CustomFood): Promise<void>;
  deleteCustomFood(id: string): Promise<void>;

  savedMeals(): Promise<SavedMeal[]>;
  saveMeal(meal: SavedMeal): Promise<void>;
  deleteMeal(id: string): Promise<void>;

  targets(): Promise<Targets[]>;
  /** Adds a set of targets, or replaces the set starting on the same date. */
  saveTargets(targets: Targets): Promise<void>;
}

/** Everything a guest has, for moving it into an account. */
export interface GuestData {
  entries: DiaryEntry[];
  customFoods: CustomFood[];
  savedMeals: SavedMeal[];
  targets: Targets[];
}
