import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { testEntry, testFood } from '../testEntries';
import { LocalDiaryStore } from './local';

describe('LocalDiaryStore', () => {
  const store = new LocalDiaryStore();

  afterEach(async () => {
    await store.clear();
  });

  it('keeps entries by day, in the order they were logged', async () => {
    const later = testEntry({ itemName: 'Later', loggedAt: '2026-12-01T05:00:00.000Z' });
    const earlier = testEntry({ itemName: 'Earlier', loggedAt: '2026-12-01T01:00:00.000Z' });
    const otherDay = testEntry({ date: '2026-12-02' });
    await store.addEntries([later, earlier, otherDay]);

    const day = await store.entriesOn('2026-12-01');
    expect(day.map((entry) => entry.itemName)).toEqual(['Earlier', 'Later']);
  });

  it('updates and deletes entries', async () => {
    const entry = testEntry();
    await store.addEntries([entry]);
    await store.updateEntry({ ...entry, quantity: 2 });
    expect((await store.entriesOn(entry.date))[0]?.quantity).toBe(2);
    await store.deleteEntry(entry.id);
    expect(await store.entriesOn(entry.date)).toEqual([]);
  });

  it('refuses to write a record that fails validation', async () => {
    await expect(store.addEntries([testEntry({ quantity: -1 })])).rejects.toThrow();
  });

  it('skips stored records that no longer match the schema', async () => {
    await store.addEntries([testEntry()]);
    // Something outside the app writes a broken record.
    const request = indexedDB.open('metrimunch-diary');
    const db = await new Promise<IDBDatabase>((resolve) => {
      request.onsuccess = () => {
        resolve(request.result);
      };
    });
    await new Promise<void>((resolve) => {
      const transaction = db.transaction('entries', 'readwrite');
      transaction
        .objectStore('entries')
        .put({ id: 'broken', date: '2026-12-01', quantity: 'lots' });
      transaction.oncomplete = () => {
        resolve();
      };
    });
    db.close();

    expect(await store.entriesOn('2026-12-01')).toHaveLength(1);
  });

  it('hands over everything for migration, then forgets it', async () => {
    await store.addEntries([testEntry()]);
    await store.saveCustomFood(testFood());
    await store.saveTargets({
      effectiveFrom: '2026-12-01',
      energyKj: 9205,
      proteinG: 140,
      carbohydrateG: null,
      fatTotalG: null,
      fibreG: null,
      sodiumMg: null,
      budgetCents: null,
    });

    const data = await store.everything();
    expect([data.entries.length, data.customFoods.length, data.targets.length]).toEqual([1, 1, 1]);

    await store.clear();
    const after = await store.everything();
    expect(after.entries.length + after.customFoods.length + after.targets.length).toBe(0);
  });
});
