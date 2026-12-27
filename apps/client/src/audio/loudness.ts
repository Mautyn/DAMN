import { SAMPLE_RATE } from './synth.js';

/** A second-order filter, as its coefficients b0, b1, b2, a1 and a2. */
type Filter = readonly [number, number, number, number, number];

function filter(samples: Float32Array, [b0, b1, b2, a1, a2]: Filter) {
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return samples.map((x) => {
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    return y;
  });
}

/** Lifts what ears hear best and cuts the deepest bass: the K-weighting of ITU-R BS.1770. */
function weigh(samples: Float32Array) {
  const shelf = () => {
    const k = Math.tan((Math.PI * 1681.97) / SAMPLE_RATE);
    const q = 0.7072;
    const high = 10 ** (4 / 20);
    const band = high ** 0.4997;
    const a0 = 1 + k / q + k * k;
    return [
      (high + (band * k) / q + k * k) / a0,
      (2 * (k * k - high)) / a0,
      (high - (band * k) / q + k * k) / a0,
      (2 * (k * k - 1)) / a0,
      (1 - k / q + k * k) / a0,
    ] as const;
  };
  const pass = () => {
    const k = Math.tan((Math.PI * 38.135) / SAMPLE_RATE);
    const q = 0.5003;
    const a0 = 1 + k / q + k * k;
    return [1, -2, 1, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0] as const;
  };
  return filter(filter(samples, shelf()), pass());
}

/** How loud the loudest tenth of a second is, in decibels. Only for tests. */
export function loudnessOf(samples: Float32Array) {
  const window = SAMPLE_RATE / 10;
  const weighed = weigh(samples);
  let sum = 0;
  let loudest = 0;
  weighed.forEach((sample, i) => {
    sum += sample ** 2 - (i >= window ? (weighed[i - window] ?? 0) ** 2 : 0);
    loudest = Math.max(loudest, sum);
  });
  return 10 * Math.log10(loudest / window);
}
