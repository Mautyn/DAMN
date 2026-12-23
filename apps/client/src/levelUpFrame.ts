/** How long the whole celebration of a new level lasts. */
export const LEVEL_UP_SECONDS = 1.2;
const RING_SECONDS = 0.4;
const RING_STEPS = 4;
/** In tiles. */
const RING_RADIUS = 1.5;
const SPARK_SECONDS = 0.6;
/** Where the sparks rise, in tiles from the feet, and when each of them begins. */
const SPARKS = [
  { x: -0.5, delay: 0 },
  { x: 0.5, delay: 0.08 },
  { x: -0.25, delay: 0.3 },
  { x: 0.3, delay: 0.38 },
  { x: -0.6, delay: 0.5 },
  { x: 0.6, delay: 0.55 },
];
/** How high above the feet the top of the words starts, and how far they rise, in tiles. */
const WORDS = { from: 1.75, rise: 0.5, seconds: 0.3 };

/** What the celebration looks like this many seconds after it began. */
export function levelUpAt(age: number) {
  const step = Math.floor((age / RING_SECONDS) * RING_STEPS) + 1;
  return {
    /** The radius of the ring on the ground, in tiles, or null when it is gone. */
    ring: step <= RING_STEPS ? (RING_RADIUS * step) / RING_STEPS : null,
    sparks: SPARKS.map(({ x, delay }) => {
      const time = (age - delay) / SPARK_SECONDS;
      if (time < 0 || time >= 1) return null;
      // The second picture is smaller, so a spark shrinks before it goes out.
      return { x, height: 0.2 + time, frame: time < 0.6 ? 0 : 1 };
    }),
    /** How high the top of the words is above the feet, in tiles. */
    words: WORDS.from + WORDS.rise * Math.min(1, age / WORDS.seconds),
  };
}
