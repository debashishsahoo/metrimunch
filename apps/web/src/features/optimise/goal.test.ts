import { describe, expect, it } from 'vitest';
import { goalFromParams, goalProblem, goalToParams, toggleVendor, toRequest } from './goal';

describe('goal in the URL', () => {
  it('starts from sensible defaults', () => {
    const goal = goalFromParams(new URLSearchParams());
    expect(goal.objective).toBe('max_protein_within_kcal');
    expect(goal.maxKcal).toBe(700);
    expect(goal.completeness).toBe('practical');
  });

  it('survives a round trip, including a cleared limit', () => {
    const goal = {
      ...goalFromParams(new URLSearchParams()),
      objective: 'target_range' as const,
      minProtein: null,
      budget: 18.5,
      targetKcal: 800,
      vendors: ['zambrero'],
    };
    expect(goalFromParams(goalToParams(goal))).toEqual(goal);
  });

  it('ignores values it does not understand', () => {
    const goal = goalFromParams(new URLSearchParams('goal=everything&keep=yolo&kcal=-5'));
    expect(goal.objective).toBe('max_protein_within_kcal');
    expect(goal.completeness).toBe('practical');
    expect(goal.maxKcal).toBeNull();
  });
});

describe('toRequest', () => {
  it('turns dollars into cents and only adds a target for target goals', () => {
    const goal = { ...goalFromParams(new URLSearchParams()), budget: 18.5 };
    const request = toRequest(goal);
    expect(request.limits.maxPriceCents).toBe(1850);
    expect(request.target).toBeUndefined();
    expect(request.limits.nutrients).toEqual({
      energyKcal: { max: 700 },
      proteinG: { min: 40 },
    });
  });

  it('says what a goal is missing', () => {
    const goal = { ...goalFromParams(new URLSearchParams()), maxKcal: null };
    expect(goalProblem(goal)).toBe('Set an energy limit.');
  });
});

describe('toggleVendor', () => {
  const all = [{ slug: 'a' }, { slug: 'b' }, { slug: 'c' }];

  it('turns one off from "all"', () => {
    expect(toggleVendor([], 'b', all)).toEqual(['a', 'c']);
  });

  it('goes back to "all" rather than to none', () => {
    expect(toggleVendor(['a'], 'a', all)).toEqual([]);
    expect(toggleVendor(['a', 'b'], 'c', all)).toEqual([]);
  });
});
