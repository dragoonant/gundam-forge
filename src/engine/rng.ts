// Deterministic PRNG (Mulberry32) and pure JSON-friendly helpers

export function nextRand(seed: number): { value: number; nextSeed: number } {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextSeed: (seed + 0x6d2b79f5) | 0 };
}

export function shuffleDeterministic<T>(items: T[], seed: number): { items: T[]; nextSeed: number } {
  const arr = [...items];
  let s = seed | 0;
  for (let i = arr.length - 1; i > 0; i--) {
    const r = nextRand(s);
    s = r.nextSeed;
    const j = Math.floor(r.value * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return { items: arr, nextSeed: s };
}
