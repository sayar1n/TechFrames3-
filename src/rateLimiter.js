// Ограничение количества запросов
class RateLimiter {
  constructor(config) {
    this.windowMs = config.windowMs;
    this.limit = config.rateLimit;
    this.storage = new Map();
  }

  _getKey(req) {
    return req.ip || req.connection.remoteAddress;
  }

  check(req) {
    const key = this._getKey(req);
    const now = Date.now();
    if (!this.storage.has(key)) {
      this.storage.set(key, { count: 1, resetTime: now + this.windowMs });
      return { allowed: true };
    }
    const record = this.storage.get(key);
    if (now > record.resetTime) {
      this.storage.set(key, { count: 1, resetTime: now + this.windowMs });
      return { allowed: true };
    }
    if (record.count >= this.limit) {
      return { allowed: false, retryAfter: Math.ceil((record.resetTime - now) / 1000) };
    }
    record.count++;
    return { allowed: true };
  }
}

module.exports = RateLimiter;