import crypto from 'node:crypto';
import {
  getServerEnv,
  type RateLimitDriver,
  type ServerEnv,
} from '@/lib/config/env';

export interface RateLimitCheckInput {
  key: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  readonly driver: RateLimitDriver;
  check(input: RateLimitCheckInput): Promise<RateLimitResult>;
}

const MAX_MEMORY_BUCKETS = 10_000;
const memoryBuckets = new Map<string, number[]>();

export function resetMemoryRateLimiter(): void {
  memoryBuckets.clear();
}

function pruneMemoryBuckets(now: number, windowMs: number): void {
  if (memoryBuckets.size < MAX_MEMORY_BUCKETS) return;
  const cutoff = now - windowMs;
  for (const [k, timestamps] of memoryBuckets) {
    const latest = timestamps[timestamps.length - 1] ?? 0;
    if (latest <= cutoff) {
      memoryBuckets.delete(k);
    }
  }
  while (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
    const oldestKey = memoryBuckets.keys().next().value;
    if (oldestKey === undefined) break;
    memoryBuckets.delete(oldestKey);
  }
}

class MemoryRateLimiter implements RateLimiter {
  readonly driver = 'memory' as const;

  async check(input: RateLimitCheckInput): Promise<RateLimitResult> {
    const now = Date.now();
    const windowStart = now - input.windowMs;
    pruneMemoryBuckets(now, input.windowMs);
    const existing = memoryBuckets.get(input.key) ?? [];
    const active = existing.filter((ts) => ts > windowStart);

    if (active.length >= input.limit) {
      const oldest = active[0];
      const resetAt = oldest + input.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
      memoryBuckets.set(input.key, active);
      return {
        allowed: false,
        limit: input.limit,
        remaining: 0,
        resetAt,
        retryAfterSeconds,
      };
    }

    active.push(now);
    memoryBuckets.set(input.key, active);

    return {
      allowed: true,
      limit: input.limit,
      remaining: Math.max(0, input.limit - active.length),
      resetAt: active[0] + input.windowMs,
      retryAfterSeconds: 0,
    };
  }
}

class UpstashRateLimiter implements RateLimiter {
  readonly driver = 'upstash' as const;

  constructor(
    private readonly env: ServerEnv,
    private readonly fetchFn: typeof fetch,
  ) {}

  async check(input: RateLimitCheckInput): Promise<RateLimitResult> {
    if (!this.env.UPSTASH_REDIS_REST_URL || !this.env.UPSTASH_REDIS_REST_TOKEN) {
      throw new Error(
        'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required for upstash rate limiter',
      );
    }

    const now = Date.now();
    const windowStart = now - input.windowMs;
    const member = `${now}-${crypto.randomUUID()}`;
    const baseUrl = this.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, '');

    // Atomic Lua sliding-window check so concurrent requests never overshoot the limit.
    const luaScript = `
      redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, ARGV[1])
      local count = redis.call('ZCARD', KEYS[1])
      if count >= tonumber(ARGV[3]) then
        return {0, count}
      end
      redis.call('ZADD', KEYS[1], ARGV[2], ARGV[4])
      redis.call('PEXPIRE', KEYS[1], ARGV[5])
      return {1, count + 1}
    `;

    const response = await this.fetchFn(`${baseUrl}/eval`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.env.UPSTASH_REDIS_REST_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        luaScript,
        '1',
        input.key,
        String(windowStart),
        String(now),
        String(input.limit),
        member,
        String(input.windowMs),
      ]),
    });

    if (!response.ok) {
      throw new Error(`Upstash rate limit eval failed (${response.status})`);
    }

    const payload = (await response.json()) as {
      result?: [number | string, number | string];
    };
    const allowedFlag = Number(payload?.result?.[0] ?? 0);
    const count = Number(payload?.result?.[1] ?? 0);
    const allowed = allowedFlag === 1;
    const resetAt = now + input.windowMs;

    return {
      allowed,
      limit: input.limit,
      remaining: Math.max(0, input.limit - count),
      resetAt,
      retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil(input.windowMs / 1000)),
    };
  }
}

export function getRateLimiter(options?: {
  env?: ServerEnv;
  fetchFn?: typeof fetch;
}): RateLimiter {
  const env = options?.env ?? getServerEnv();
  const fetchFn = options?.fetchFn ?? fetch;

  if (env.RATE_LIMIT_DRIVER === 'memory') {
    if (env.APP_ENV === 'production') {
      throw new Error(
        'RATE_LIMIT_DRIVER=memory is forbidden when APP_ENV=production',
      );
    }
    return new MemoryRateLimiter();
  }

  return new UpstashRateLimiter(env, fetchFn);
}
