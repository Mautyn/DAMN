/** Allows each key a number of attempts per time window. All keys start over together. */
export class Limiter {
  private counts = new Map<string, number>();
  private resetAt = 0;

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  /** Counts an attempt and tells whether it is allowed. */
  take(key: string, now = Date.now()): boolean {
    if (now >= this.resetAt) {
      this.counts.clear();
      this.resetAt = now + this.windowMs;
    }
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    return count <= this.max;
  }
}
