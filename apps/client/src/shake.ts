const SECONDS = 0.2;
const PIXELS = 3;

/** How far the camera is off, in whole art pixels, this long after a hit. Fades out. */
export function shakeOffset(age: number) {
  const strength = PIXELS * Math.max(0, 1 - age / SECONDS);
  if (strength === 0) return { x: 0, y: 0 };
  return {
    x: Math.round(strength * Math.cos(age * 90)),
    y: Math.round(strength * Math.sin(age * 70)),
  };
}
