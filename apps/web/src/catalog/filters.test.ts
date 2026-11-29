import { describe, expect, it } from 'vitest';
import { activeFilterCount, readFilters, writeFilters } from './filters';

describe('readFilters', () => {
  it('parses valid parameters and applies the default sort', () => {
    const filters = readFilters(new URLSearchParams('kind=restaurant&maxPrice=1500&minProtein=40'));
    expect(filters).toEqual({
      kind: 'restaurant',
      maxPrice: 1500,
      minProtein: 40,
      sort: 'protein_per_dollar',
    });
  });

  it('drops invalid parameters instead of failing', () => {
    const filters = readFilters(
      new URLSearchParams(
        'kind=spaceship&maxPrice=-5&minProtein=lots&vendor=Bad Slug&sort=random&q=laksa',
      ),
    );
    expect(filters).toEqual({ q: 'laksa', sort: 'protein_per_dollar' });
  });

  it('trims and limits the search text', () => {
    expect(readFilters(new URLSearchParams('q=%20%20pho%20%20')).q).toBe('pho');
    expect(readFilters(new URLSearchParams(`q=${'a'.repeat(200)}`)).q).toBeUndefined();
  });
});

describe('writeFilters', () => {
  it('round-trips through the URL', () => {
    const original = readFilters(
      new URLSearchParams('kind=grocery&category=protein-bars&sort=price&maxKcal=300'),
    );
    expect(readFilters(writeFilters(original))).toEqual(original);
  });

  it('leaves the default sort out of the link', () => {
    expect(writeFilters({ sort: 'protein_per_dollar', kind: 'alcohol' }).toString()).toBe(
      'kind=alcohol',
    );
  });
});

describe('activeFilterCount', () => {
  it('counts narrowing filters but not search, kind or sort', () => {
    const filters = readFilters(
      new URLSearchParams('q=bowl&kind=restaurant&maxPrice=1500&minProtein=30&sort=kcal'),
    );
    expect(activeFilterCount(filters)).toBe(2);
  });
});
