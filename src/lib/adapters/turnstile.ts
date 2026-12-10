import { getServerEnv, type ServerEnv } from '@/lib/config/env';

export interface TurnstileVerificationResult {
  success: boolean;
  bypassed: boolean;
  errorCodes?: string[];
}

const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export async function verifyTurnstileToken(
  token: string | undefined | null,
  remoteIp?: string,
  options?: {
    env?: ServerEnv;
    fetchFn?: typeof fetch;
  },
): Promise<TurnstileVerificationResult> {
  const env = options?.env ?? getServerEnv();
  const fetchFn = options?.fetchFn ?? fetch;

  if (!env.TURNSTILE_ENABLED) {
    if (env.APP_ENV === 'production') {
      throw new Error('Turnstile cannot be bypassed when APP_ENV=production');
    }
    return { success: true, bypassed: true };
  }

  const trimmed = token?.trim() ?? '';
  if (!trimmed) {
    return {
      success: false,
      bypassed: false,
      errorCodes: ['missing-input-response'],
    };
  }

  if (!env.TURNSTILE_SECRET_KEY) {
    throw new Error(
      'TURNSTILE_SECRET_KEY is required when TURNSTILE_ENABLED=true',
    );
  }

  const form = new URLSearchParams({
    secret: env.TURNSTILE_SECRET_KEY,
    response: trimmed,
  });
  if (remoteIp) {
    form.set('remoteip', remoteIp);
  }

  const response = await fetchFn(TURNSTILE_VERIFY_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
  });

  if (!response.ok) {
    return {
      success: false,
      bypassed: false,
      errorCodes: [`http-${response.status}`],
    };
  }

  const data = (await response.json()) as {
    success?: boolean;
    'error-codes'?: string[];
  };

  return {
    success: Boolean(data.success),
    bypassed: false,
    errorCodes: data['error-codes'],
  };
}
