/** Reproducible randomness for generated maps. */

/** Numbers from 0 to 1, always the same for the same seed. */
export function createRandom(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * A random landscape with heights from 0 to 1 that changes smoothly over about `scale` tiles, for
 * the tiles of a `size × size` map.
 */
export function createNoise(random: () => number, size: number, scale: number) {
  const columns = Math.ceil(size / scale) + 1;
  const heights = Float64Array.from({ length: columns ** 2 }, random);
  const height = (x: number, y: number) => heights[y * columns + x] ?? 0;
  const ease = (t: number) => t * t * (3 - 2 * t);
  const between = (a: number, b: number, t: number) => a + (b - a) * t;
  return (x: number, y: number) => {
    const left = Math.floor(x / scale);
    const top = Math.floor(y / scale);
    const right = ease(x / scale - left);
    const down = ease(y / scale - top);
    return between(
      between(height(left, top), height(left + 1, top), right),
      between(height(left, top + 1), height(left + 1, top + 1), right),
      down,
    );
  };
}
