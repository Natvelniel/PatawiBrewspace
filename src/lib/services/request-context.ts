import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import type { z } from 'zod';
import { getRateLimiter } from '@/lib/adapters/ratelimit';

const DEFAULT_MAX_JSON_BYTES = 128 * 1024;

const KNOWN_HTTP_ERROR_NAMES = new Set([
  'AuthError',
  'OrderStateError',
  'InvalidTransitionError',
  'MemberServiceError',
  'InventoryError',
  'AdminOrderError',
  'VoucherError',
  'BrewSpaceOpsError',
  'ServiceHttpError',
]);

export class ServiceHttpError extends Error {
  readonly statusCode: number;
  readonly issues?: z.ZodIssue[];

  constructor(statusCode: number, message: string, issues?: z.ZodIssue[]) {
    super(message);
    this.name = 'ServiceHttpError';
    this.statusCode = statusCode;
    this.issues = issues;
  }
}

export function jsonNoStore<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export function adminErrorResponse(
  err: unknown,
  logLabel: string,
  fallbackMessage: string,
): NextResponse {
  if (
    err instanceof Error &&
    KNOWN_HTTP_ERROR_NAMES.has(err.name) &&
    'statusCode' in err &&
    typeof (err as { statusCode?: unknown }).statusCode === 'number'
  ) {
    const httpErr = err as Error & {
      statusCode: number;
      issues?: z.ZodIssue[];
    };
    return jsonNoStore(
      {
        error: httpErr.message,
        ...(httpErr.issues ? { issues: httpErr.issues } : {}),
      },
      httpErr.statusCode,
    );
  }
  console.error(`${logLabel} failed`, err);
  return jsonNoStore({ error: fallbackMessage }, 500);
}

export function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

export function toIsoString(
  val: string | Date | null | undefined,
): string | null {
  if (val === null || val === undefined) return null;
  return val instanceof Date ? val.toISOString() : String(val);
}

export interface AuthActor {
  userId: string;
  emailConfirmed: boolean;
}

interface CookiePair {
  name: string;
  value: string;
}

interface RequestWithCookies extends Request {
  cookies?: {
    getAll: () => CookiePair[];
  };
}

function safeDecodeCookieValue(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function parseCookieHeader(headerValue: string | null): CookiePair[] {
  if (!headerValue) return [];
  const pairs: CookiePair[] = [];
  for (const part of headerValue.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (name) {
      pairs.push({ name, value: safeDecodeCookieValue(rawValue) });
    }
  }
  return pairs;
}

async function readRequestCookies(request?: Request): Promise<CookiePair[]> {
  if (request) {
    const reqWithCookies = request as RequestWithCookies;
    if (typeof reqWithCookies.cookies?.getAll === 'function') {
      return reqWithCookies.cookies.getAll();
    }
    return parseCookieHeader(request.headers.get('cookie'));
  }

  try {
    const { cookies } = await import('next/headers');
    const store = await cookies();
    return store.getAll().map((c) => ({ name: c.name, value: c.value }));
  } catch {
    return [];
  }
}

export function getClientIp(request: Request): string {
  // Only trust Vercel-managed header when actually running on Vercel (prevents spoofing on VPS).
  if (process.env.VERCEL === '1') {
    const vercelForwarded = request.headers.get('x-vercel-forwarded-for');
    if (vercelForwarded) {
      const firstVercelIp = vercelForwarded.split(',')[0]?.trim();
      if (firstVercelIp) return firstVercelIp;
    }
  }
  // Trust x-real-ip only when running behind a proxy configured to overwrite it (e.g. Caddy / Vercel).
  if (process.env.TRUST_PROXY_HEADERS === 'true' || process.env.VERCEL === '1') {
    const realIp = request.headers.get('x-real-ip')?.trim();
    if (realIp) return realIp;
  }
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    // Use the rightmost hop appended by the trusted reverse proxy (leftmost hops are client-spoofable).
    const hops = forwarded
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1];
  }
  return 'unknown';
}

export async function enforceRateLimit(
  request: Request,
  options: { prefix: string; limit: number; windowMs: number; keySuffix?: string },
): Promise<NextResponse | null> {
  const clientIp = getClientIp(request);
  const key = options.keySuffix
    ? `${options.prefix}:${options.keySuffix}:${clientIp}`
    : `${options.prefix}:${clientIp}`;
  const rl = await getRateLimiter().check({
    key,
    limit: options.limit,
    windowMs: options.windowMs,
  });
  if (rl.allowed) return null;

  return NextResponse.json(
    { error: 'Terlalu banyak permintaan. Silakan coba lagi sebentar.' },
    {
      status: 429,
      headers: {
        'Cache-Control': 'no-store',
        'Retry-After': String(rl.retryAfterSeconds),
      },
    },
  );
}

export async function resolveOptionalActor(
  request?: Request,
): Promise<AuthActor | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  const cookieList = await readRequestCookies(request);
  const authHeader = request?.headers.get('authorization') ?? '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const hasSupabaseCookie = cookieList.some((c) => c.name.startsWith('sb-'));

  // Skip remote auth verification for guests with neither Supabase cookies nor a bearer JWT.
  if (!hasSupabaseCookie && !bearerToken) {
    return null;
  }

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return cookieList;
        },
        setAll() {
          // Route handlers using optional read-only actor checks do not mutate auth cookies here.
        },
      },
    });

    const { data, error } = bearerToken
      ? await supabase.auth.getUser(bearerToken)
      : await supabase.auth.getUser();

    if (error || !data?.user?.id) {
      return null;
    }

    return {
      userId: data.user.id,
      emailConfirmed: Boolean(data.user.email_confirmed_at),
    };
  } catch {
    return null;
  }
}

export function parseJsonSetting<T>(raw: unknown): T | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object') {
    return raw as T;
  }
  return null;
}

export async function parseJsonBody(
  request: Request,
  maxBytes = DEFAULT_MAX_JSON_BYTES,
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const declaredLen = request.headers.get('content-length');
  if (declaredLen !== null) {
    const parsedLen = Number.parseInt(declaredLen, 10);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return { ok: false, error: 'Ukuran payload melebihi batas yang diizinkan.' };
    }
  }

  try {
    let rawText: string;
    if (request.body) {
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => undefined);
          return {
            ok: false,
            error: 'Ukuran payload melebihi batas yang diizinkan.',
          };
        }
        chunks.push(value);
      }

      rawText = Buffer.concat(chunks, totalBytes).toString('utf8');
    } else {
      rawText = await request.text();
      if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
        return { ok: false, error: 'Ukuran payload melebihi batas yang diizinkan.' };
      }
    }

    const data = JSON.parse(rawText) as unknown;
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'Format JSON tidak valid.' };
  }
}
