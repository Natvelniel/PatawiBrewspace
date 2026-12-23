import { createServerClient } from '@supabase/ssr';
import type { AuthActor } from '@/lib/services/request-context';

interface CookiePair {
  name: string;
  value: string;
}

interface RequestWithCookies extends Request {
  cookies?: {
    getAll: () => CookiePair[];
  };
}

interface CookieStoreLike {
  getAll: () => Array<{ name: string; value: string }>;
  set: (name: string, value: string, options?: Record<string, unknown>) => void;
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

function extractBearerToken(request?: Request): string {
  const authHeader = request?.headers.get('authorization') ?? '';
  return authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
}

async function resolveCookieContext(request?: Request): Promise<{
  pairs: CookiePair[];
  store: CookieStoreLike | null;
}> {
  if (request) {
    const reqWithCookies = request as RequestWithCookies;
    const pairs =
      typeof reqWithCookies.cookies?.getAll === 'function'
        ? reqWithCookies.cookies.getAll()
        : parseCookieHeader(request.headers.get('cookie'));
    return { pairs, store: null };
  }

  try {
    const { cookies } = await import('next/headers');
    const store = (await cookies()) as unknown as CookieStoreLike;
    return {
      pairs: store.getAll().map((c) => ({ name: c.name, value: c.value })),
      store,
    };
  } catch {
    return { pairs: [], store: null };
  }
}

function createServerClientFromContext(
  pairs: CookiePair[],
  store: CookieStoreLike | null,
  bearerToken?: string | null,
) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY',
    );
  }

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    ...(bearerToken
      ? {
          global: {
            headers: {
              Authorization: `Bearer ${bearerToken}`,
            },
          },
        }
      : {}),
    cookies: {
      getAll() {
        return pairs;
      },
      setAll(cookiesToSet) {
        if (!store) return;
        try {
          for (const { name, value, options } of cookiesToSet) {
            store.set(
              name,
              value,
              options as Record<string, unknown> | undefined,
            );
          }
        } catch {
          // Server Components cannot mutate response cookies; middleware handles session refresh.
        }
      },
    },
  });
}

/**
 * Create an SSR Supabase client bound to request cookies or Next.js cookies().
 */
export async function createSupabaseServerClient(request?: Request) {
  const { pairs, store } = await resolveCookieContext(request);
  const bearerToken = extractBearerToken(request);
  return createServerClientFromContext(pairs, store, bearerToken);
}

/**
 * Verify the caller via Supabase Auth getUser() using a Bearer JWT or sb-* cookies.
 */
export async function getVerifiedAuthActor(
  request?: Request,
): Promise<AuthActor | null> {
  const bearerToken = extractBearerToken(request);
  const { pairs, store } = await resolveCookieContext(request);
  const hasSupabaseCookie = pairs.some((c) => c.name.startsWith('sb-'));

  // Skip remote auth verification for guests with neither Supabase cookies nor a bearer JWT.
  if (!bearerToken && !hasSupabaseCookie) {
    return null;
  }

  try {
    const supabase = createServerClientFromContext(pairs, store);
    // Always verify against Supabase Auth server; never trust local getSession() or user_metadata.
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

/**
 * Fast SSR helper: cryptographically verify the Supabase JWT via cached JWKS (ES256/RS256)
 * using getClaims() without an extra HTTP round-trip to Supabase Auth on every navigation.
 * Callers must still verify email confirmation and role against Postgres.
 */
export async function getVerifiedAuthClaimsUserId(
  request?: Request,
): Promise<string | null> {
  const bearerToken = extractBearerToken(request);
  const { pairs, store } = await resolveCookieContext(request);
  const hasSupabaseCookie = pairs.some((c) => c.name.startsWith('sb-'));

  if (!bearerToken && !hasSupabaseCookie) {
    return null;
  }

  try {
    const supabase = createServerClientFromContext(pairs, store);
    if (typeof supabase.auth.getClaims !== 'function') {
      const actor = await getVerifiedAuthActor(request);
      return actor?.userId ?? null;
    }

    const { data, error } = bearerToken
      ? await supabase.auth.getClaims(bearerToken)
      : await supabase.auth.getClaims();

    if (error || !data?.claims) {
      return null;
    }

    const claims = data.claims as Record<string, unknown>;
    const userId = typeof claims.sub === 'string' ? claims.sub : '';
    const role = typeof claims.role === 'string' ? claims.role : '';
    if (!userId || role !== 'authenticated') {
      return null;
    }

    return userId;
  } catch {
    return null;
  }
}
