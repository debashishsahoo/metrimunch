import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalDiaryStore } from './store/local';
import { testEntry, testFood } from './testEntries';

/**
 * A stand-in for the Supabase client that records upserts and answers the
 * "which catalog items still exist" lookups.
 */
const calls: { table: string; rows: unknown[]; options?: unknown }[] = [];
let existing: string[] = [];
let failOn: string | null = null;

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      upsert: (rows: unknown[], options?: unknown) => {
        calls.push({ table, rows, options });
        return Promise.resolve({ error: table === failOn ? new Error('offline') : null });
      },
      select: () => ({
        in: (_column: string, ids: string[]) =>
          Promise.resolve({
            data: ids.filter((id) => existing.includes(id)).map((id) => ({ id })),
            error: null,
          }),
      }),
    }),
  },
}));

const { migrateGuestData } = await import('./migrateGuestData');
const USER = '11111111-1111-4111-8111-111111111111';
const PRODUCT = '22222222-2222-4222-8222-222222222222';
const GONE = '33333333-3333-4333-8333-333333333333';

describe('migrateGuestData', () => {
  const local = new LocalDiaryStore();

  beforeEach(async () => {
    calls.length = 0;
    existing = [PRODUCT];
    failOn = null;
    await local.clear();
  });

  it('does nothing when the guest has no data', async () => {
    expect(await migrateGuestData(local, USER)).toBeNull();
    expect(calls).toEqual([]);
  });

  it('uploads foods before the entries that refer to them, then clears the device', async () => {
    const food = testFood();
    await local.saveCustomFood(food);
    await local.addEntries([testEntry({ item: { kind: 'custom', id: food.id } })]);

    const result = await migrateGuestData(local, USER);
    expect(result).toEqual({ entries: 1, customFoods: 1, savedMeals: 0, targets: 0 });
    expect(calls.map((call) => call.table)).toEqual(['custom_foods', 'diary_entries']);
    expect(calls[1]?.rows).toEqual([
      expect.objectContaining({ user_id: USER, custom_food_id: food.id }),
    ]);
    expect((await local.everything()).entries).toEqual([]);
  });

  it('keeps an entry whose catalog item has gone, without the link', async () => {
    await local.addEntries([
      testEntry({ item: { kind: 'product', id: PRODUCT } }),
      testEntry({ item: { kind: 'product', id: GONE } }),
    ]);
    await migrateGuestData(local, USER);
    const rows = calls.find((call) => call.table === 'diary_entries')?.rows as {
      product_variant_id: string | null;
    }[];
    expect(rows.map((row) => row.product_variant_id)).toEqual([PRODUCT, null]);
  });

  it('keeps everything on the device if an upload fails', async () => {
    await local.addEntries([testEntry()]);
    failOn = 'diary_entries';
    await expect(migrateGuestData(local, USER)).rejects.toThrow('offline');
    expect((await local.everything()).entries).toHaveLength(1);
  });

  it('never overwrites targets already set in the account', async () => {
    await local.saveTargets({
      effectiveFrom: '2026-12-01',
      energyKj: 9205,
      proteinG: 140,
      carbohydrateG: null,
      fatTotalG: null,
      fibreG: null,
      sodiumMg: null,
      budgetCents: null,
    });
    await migrateGuestData(local, USER);
    expect(calls.find((call) => call.table === 'daily_targets')?.options).toEqual({
      onConflict: 'user_id,effective_from',
      ignoreDuplicates: true,
    });
  });
});
