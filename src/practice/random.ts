/** Reads one value from an injected RNG and validates it, so quizzes stay deterministic in tests. */
function unit(random: () => number): number {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Random value must be in [0, 1)');
  return value;
}

export function pick<T>(items: readonly T[], random: () => number): T {
  const item = items[Math.floor(unit(random) * items.length)];
  if (item === undefined) throw new RangeError('Cannot pick from an empty list');
  return item;
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(unit(random) * (index + 1));
    [copy[index], copy[swap]] = [copy[swap] as T, copy[index] as T];
  }
  return copy;
}
