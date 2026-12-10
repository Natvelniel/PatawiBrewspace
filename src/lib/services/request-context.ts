import { createServerClient } from '@supabase/ssr';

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
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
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
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  try {
    const data = await request.json();
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'Format JSON tidak valid.' };
  }
}
