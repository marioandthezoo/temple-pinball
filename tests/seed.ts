import { afterEach, beforeEach, vi } from 'vitest';

/** Repeatable random numbers from 0 to 1. */
export function seeded(seed: number): () => number {
  let r = seed;
  return () => ((r = (r * 16807) % 2147483647) / 2147483647);
}

/** Make Math.random repeatable in every test of a file, so a failure can be reproduced. */
export function repeatable(seed = 20261225): void {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(seed));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
}
