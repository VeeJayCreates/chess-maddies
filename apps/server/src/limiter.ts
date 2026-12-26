/** Counts requests per visitor over a fixed minute. In memory, as there is only one server. */
export class Limiter {
  private counts = new Map<string, number>();
  private until = 0;

  constructor(
    private readonly limit: number,
    private readonly periodMs = 60_000,
  ) {}

  allows(visitor: string, now = Date.now()): boolean {
    if (now >= this.until) {
      this.counts.clear();
      this.until = now + this.periodMs;
    }
    const n = (this.counts.get(visitor) ?? 0) + 1;
    this.counts.set(visitor, n);
    return n <= this.limit;
  }
}
