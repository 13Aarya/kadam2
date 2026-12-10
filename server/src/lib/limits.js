/** Fixed-window counter kept in memory. Move this to Redis when running more than one server. */
export class RateLimiter {
  constructor(max, windowMs) {
    this.max = max;
    this.windowMs = windowMs;
    this.hits = new Map();
    setInterval(() => this.sweep(), windowMs).unref();
  }

  sweep() {
    const now = Date.now();
    for (const [key, v] of this.hits) if (v.resetAt <= now) this.hits.delete(key);
  }

  /** Returns 0 when allowed, otherwise the number of seconds to wait. */
  take(key) {
    const now = Date.now();
    let entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + this.windowMs };
      this.hits.set(key, entry);
    }
    entry.count += 1;
    return entry.count > this.max ? Math.ceil((entry.resetAt - now) / 1000) : 0;
  }
}
