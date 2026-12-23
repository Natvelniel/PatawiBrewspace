'use client';

import { CheckCircle, Eye, EyeSlash, Info, SignIn, UserPlus } from '@phosphor-icons/react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { createSupabaseBrowserClient } from '@/lib/auth/supabase-browser';

export interface SupabaseAuthLike {
  auth: {
    signInWithPassword: (credentials: {
      email: string;
      password: string;
    }) => Promise<{
      data: { user: { id?: string; email_confirmed_at?: string | null } | null; session: unknown | null };
      error: { message: string; code?: string } | null;
    }>;
    signUp: (params: {
      email: string;
      password: string;
      options?: {
        data?: Record<string, unknown>;
        emailRedirectTo?: string;
      };
    }) => Promise<{
      data: { user: { id?: string } | null; session: unknown | null };
      error: { message: string; code?: string } | null;
    }>;
    resend?: (params: {
      type: 'signup';
      email: string;
      options?: { emailRedirectTo?: string };
    }) => Promise<{ error: { message: string } | null }>;
    exchangeCodeForSession?: (authCode: string) => Promise<{
      data: { session: unknown | null };
      error: { message: string; code?: string } | null;
    }>;
    getUser?: () => Promise<{
      data: { user: { id?: string; email_confirmed_at?: string | null } | null };
      error: { message: string; code?: string } | null;
    }>;
    signOut?: () => Promise<{ error: { message: string } | null }>;
  };
}

export interface AuthTabsProps {
  initialTab?: 'login' | 'register';
  authClient?: SupabaseAuthLike;
  onAuthSuccess?: () => void;
}

function isUnconfirmedEmailError(err: { message?: string; code?: string } | null): boolean {
  if (!err) return false;
  const code = (err.code ?? '').toLowerCase();
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === 'email_not_confirmed' ||
    msg.includes('email not confirmed') ||
    msg.includes('confirm your email')
  );
}

function formatAuthError(
  err: { message?: string; code?: string } | null,
  mode: 'login' | 'register',
): string {
  if (!err) return 'Terjadi kesalahan autentikasi.';
  if (isUnconfirmedEmailError(err)) {
    return 'Email Anda belum dikonfirmasi. Buka link verifikasi di kotak masuk atau folder spam terlebih dahulu sebelum masuk.';
  }
  const msg = (err.message ?? '').toLowerCase();
  if (mode === 'login' && msg.includes('invalid login credentials')) {
    return 'Email atau kata sandi tidak sesuai. Periksa kembali data Anda.';
  }
  if (mode === 'register' && msg.includes('already registered')) {
    return 'Email ini sudah terdaftar. Silakan masuk atau periksa email verifikasi Anda.';
  }
  if (msg.includes('password') && msg.includes('least')) {
    return 'Kata sandi minimal 8 karakter.';
  }
  return err.message || 'Gagal memproses permintaan autentikasi.';
}

function cleanAuthCallbackQueryParams() {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  for (const key of [
    'code',
    'flow_id',
    'error',
    'error_code',
    'error_description',
  ]) {
    url.searchParams.delete(key);
  }
  const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, '', cleanUrl);
}

function formatRedirectError(rawError: string): string {
  const lower = rawError.toLowerCase();
  if (lower.includes('expired') || lower.includes('invalid')) {
    return 'Link verifikasi email tidak valid atau sudah kedaluwarsa. Silakan kirim ulang link verifikasi atau daftar kembali.';
  }
  return `Verifikasi email gagal: ${rawError}`;
}

export function AuthTabs({
  initialTab = 'login',
  authClient,
  onAuthSuccess,
}: AuthTabsProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'login' | 'register'>(initialTab);
  const loginTabRef = useRef<HTMLButtonElement | null>(null);
  const registerTabRef = useRef<HTMLButtonElement | null>(null);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [registerName, setRegisterName] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handledPkceRef = useRef(false);
  const isMountedRef = useRef(true);
  const authClientRef = useRef(authClient);
  const onAuthSuccessRef = useRef(onAuthSuccess);

  useEffect(() => {
    authClientRef.current = authClient;
  }, [authClient]);

  useEffect(() => {
    onAuthSuccessRef.current = onAuthSuccess;
  }, [onAuthSuccess]);

  const resolveClient = (): SupabaseAuthLike =>
    authClient ?? (createSupabaseBrowserClient() as unknown as SupabaseAuthLike);

  useEffect(() => {
    isMountedRef.current = true;

    if (typeof window === 'undefined' || handledPkceRef.current) {
      return () => {
        isMountedRef.current = false;
      };
    }

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code')?.trim() ?? '';
    const errorDescription =
      params.get('error_description')?.trim() ||
      params.get('error')?.trim() ||
      '';

    if (!code && !errorDescription) {
      return () => {
        isMountedRef.current = false;
      };
    }

    // Guard against React StrictMode double-invocation consuming the single-use PKCE verifier twice.
    handledPkceRef.current = true;

    void (async () => {
      await Promise.resolve();
      if (!isMountedRef.current) return;

      if (errorDescription) {
        cleanAuthCallbackQueryParams();
        setErrorMessage(formatRedirectError(errorDescription));
        return;
      }

      try {
        const supabase =
          authClientRef.current ??
          (createSupabaseBrowserClient() as unknown as SupabaseAuthLike);
        let verified = false;

        // Check if detectSessionInUrl already completed the PKCE exchange during client initialization.
        if (typeof supabase.auth.getUser === 'function') {
          const userRes = await supabase.auth.getUser();
          if (userRes.data?.user?.email_confirmed_at) {
            verified = true;
          }
        }

        if (
          !verified &&
          typeof supabase.auth.exchangeCodeForSession === 'function'
        ) {
          const { data, error } =
            await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            throw new Error(error.message);
          }
          verified = Boolean(data?.session);
        }

        if (!isMountedRef.current) return;
        cleanAuthCallbackQueryParams();

        if (!verified) {
          setErrorMessage(
            'Verifikasi email belum selesai. Silakan masuk kembali atau minta link verifikasi baru.',
          );
          return;
        }

        setStatusMessage(
          'Email berhasil diverifikasi. Mengalihkan ke akun Anda...',
        );
        onAuthSuccessRef.current?.();
        router.refresh();
      } catch (err) {
        if (!isMountedRef.current) return;
        cleanAuthCallbackQueryParams();
        const message =
          err instanceof Error ? err.message : 'Gagal memverifikasi email.';
        setErrorMessage(formatRedirectError(message));
      }
    })();

    return () => {
      isMountedRef.current = false;
    };
  }, [router]);

  const switchTab = (nextTab: 'login' | 'register') => {
    setActiveTab(nextTab);
    setErrorMessage(null);
    setStatusMessage(null);
    setUnconfirmedEmail(null);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const next = activeTab === 'login' ? 'register' : 'login';
      switchTab(next);
      if (next === 'login') {
        loginTabRef.current?.focus();
      } else {
        registerTabRef.current?.focus();
      }
    } else if (event.key === 'Home') {
      event.preventDefault();
      switchTab('login');
      loginTabRef.current?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      switchTab('register');
      registerTabRef.current?.focus();
    }
  };

  const handleLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const cleanEmail = loginEmail.trim();
    if (!cleanEmail) {
      setErrorMessage('Alamat email wajib diisi.');
      return;
    }
    if (!loginPassword) {
      setErrorMessage('Kata sandi wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setUnconfirmedEmail(null);

    try {
      const supabase = resolveClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: loginPassword,
      });

      if (error) {
        if (isUnconfirmedEmailError(error)) {
          setUnconfirmedEmail(cleanEmail);
        }
        setErrorMessage(formatAuthError(error, 'login'));
        setIsSubmitting(false);
        return;
      }

      if (data.user && !data.user.email_confirmed_at) {
        setUnconfirmedEmail(cleanEmail);
        setErrorMessage(
          'Email Anda belum dikonfirmasi. Buka link verifikasi di kotak masuk sebelum melanjutkan.',
        );
        setIsSubmitting(false);
        return;
      }

      onAuthSuccess?.();
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal masuk ke akun. Silakan coba lagi.',
      );
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unconfirmedEmail || isResending) return;
    setIsResending(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const supabase = resolveClient();
      if (!supabase.auth.resend) {
        throw new Error('Pengiriman ulang verifikasi belum didukung.');
      }
      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/account`
          : undefined;
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: unconfirmedEmail,
        options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
      });
      if (error) {
        setErrorMessage(error.message);
      } else {
        setStatusMessage(
          `Link verifikasi baru telah dikirim ke ${unconfirmedEmail}.`,
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim ulang email verifikasi.',
      );
    } finally {
      setIsResending(false);
    }
  };

  const handleRegisterSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const cleanName = registerName.trim();
    const cleanEmail = registerEmail.trim();

    if (cleanName.length < 2) {
      setErrorMessage('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!cleanEmail) {
      setErrorMessage('Alamat email wajib diisi.');
      return;
    }
    if (registerPassword.length < 8) {
      setErrorMessage('Kata sandi minimal 8 karakter.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const supabase = resolveClient();
      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/account`
          : undefined;

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: registerPassword,
        options: {
          data: { full_name: cleanName },
          ...(redirectTo ? { emailRedirectTo: redirectTo } : {}),
        },
      });

      if (error) {
        setErrorMessage(formatAuthError(error, 'register'));
        setIsSubmitting(false);
        return;
      }

      if (data.session) {
        onAuthSuccess?.();
        router.refresh();
        return;
      }

      setStatusMessage(
        `Pendaftaran berhasil untuk ${cleanEmail}. Link verifikasi dikirim ke email Anda. Akun Member hanya aktif setelah email terverifikasi dan disetujui Admin.`,
      );
      setRegisterPassword('');
      setIsSubmitting(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal mendaftarkan akun. Silakan coba lagi.',
      );
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Autentikasi akun Patawi"
      className="rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 sm:p-6"
    >
      <div
        role="tablist"
        aria-label="Pilihan autentikasi"
        className="grid grid-cols-2 border-b border-[var(--color-border)]"
      >
        <button
          ref={loginTabRef}
          type="button"
          role="tab"
          id="tab-login"
          aria-controls="panel-login"
          aria-selected={activeTab === 'login'}
          tabIndex={activeTab === 'login' ? 0 : -1}
          onClick={() => switchTab('login')}
          onKeyDown={handleTabKeyDown}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 border-b-[3px] px-4 py-2.5 text-sm font-semibold transition-colors duration-150 ${
            activeTab === 'login'
              ? 'border-[var(--color-text-accent)] bg-[var(--color-bg-canvas)]/60 text-[var(--color-text-accent)]'
              : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <SignIn size={18} aria-hidden="true" />
          <span>Masuk</span>
        </button>

        <button
          ref={registerTabRef}
          type="button"
          role="tab"
          id="tab-register"
          aria-controls="panel-register"
          aria-selected={activeTab === 'register'}
          tabIndex={activeTab === 'register' ? 0 : -1}
          onClick={() => switchTab('register')}
          onKeyDown={handleTabKeyDown}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 border-b-[3px] px-4 py-2.5 text-sm font-semibold transition-colors duration-150 ${
            activeTab === 'register'
              ? 'border-[var(--color-text-accent)] bg-[var(--color-bg-canvas)]/60 text-[var(--color-text-accent)]'
              : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <UserPlus size={18} aria-hidden="true" />
          <span>Daftar</span>
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 space-y-2 rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-3.5 text-sm text-[var(--color-danger)]"
        >
          <p className="font-medium">{errorMessage}</p>
          {unconfirmedEmail && (
            <button
              type="button"
              disabled={isResending}
              onClick={handleResendVerification}
              className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-canvas)]"
            >
              {isResending
                ? 'Mengirim ulang...'
                : 'Kirim Ulang Link Verifikasi'}
            </button>
          )}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-[var(--ptw-radius-sm)] border border-[var(--color-success)]/35 bg-[var(--color-success-bg)] p-3.5 text-sm text-[var(--color-success)]"
        >
          <CheckCircle
            size={18}
            weight="bold"
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          <p className="font-medium leading-relaxed">{statusMessage}</p>
        </div>
      )}

      <div
        id="panel-login"
        role="tabpanel"
        aria-labelledby="tab-login"
        hidden={activeTab !== 'login'}
      >
        {activeTab === 'login' && (
          <form
            noValidate
            onSubmit={handleLoginSubmit}
            className="mt-5 space-y-4"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-sm font-semibold text-[var(--color-text-primary)]"
              >
                Email
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                placeholder="email@contoh.com"
                value={loginEmail}
                onChange={(event) => {
                  setLoginEmail(event.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/60 bg-[var(--color-bg-surface)] px-3.5 py-2 text-base text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-[var(--color-text-primary)]"
              >
                Kata Sandi
              </label>
              <div className="relative flex items-center">
                <input
                  id="login-password"
                  name="password"
                  type={showLoginPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  enterKeyHint="done"
                  value={loginPassword}
                  onChange={(event) => {
                    setLoginPassword(event.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/60 bg-[var(--color-bg-surface)] py-2 pl-3.5 pr-12 text-base text-[var(--color-text-primary)]"
                />
                <button
                  type="button"
                  aria-pressed={showLoginPassword}
                  aria-label={
                    showLoginPassword
                      ? 'Sembunyikan kata sandi'
                      : 'Tampilkan kata sandi'
                  }
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  className="absolute right-1 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--ptw-radius-sm)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                >
                  {showLoginPassword ? (
                    <EyeSlash size={18} aria-hidden="true" />
                  ) : (
                    <Eye size={18} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
            >
              {isSubmitting ? 'Memproses...' : 'Masuk ke Akun'}
            </button>
          </form>
        )}
      </div>

      <div
        id="panel-register"
        role="tabpanel"
        aria-labelledby="tab-register"
        hidden={activeTab !== 'register'}
      >
        {activeTab === 'register' && (
          <form
            noValidate
            onSubmit={handleRegisterSubmit}
            className="mt-5 space-y-4"
          >
            <div className="flex items-start gap-2.5 rounded-[var(--ptw-radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)] p-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              <Info
                size={16}
                weight="bold"
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-[var(--color-text-accent)]"
              />
              <p>
                Link verifikasi dikirim ke email Anda. Akun Member hanya aktif
                setelah email terverifikasi dan disetujui Admin.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="register-name"
                className="block text-sm font-semibold text-[var(--color-text-primary)]"
              >
                Nama Lengkap
              </label>
              <input
                id="register-name"
                name="fullName"
                type="text"
                required
                minLength={2}
                autoComplete="name"
                enterKeyHint="next"
                placeholder="Nama lengkap Anda"
                value={registerName}
                onChange={(event) => {
                  setRegisterName(event.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/60 bg-[var(--color-bg-surface)] px-3.5 py-2 text-base text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="register-email"
                className="block text-sm font-semibold text-[var(--color-text-primary)]"
              >
                Email
              </label>
              <input
                id="register-email"
                name="email"
                type="email"
                required
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                placeholder="email@contoh.com"
                value={registerEmail}
                onChange={(event) => {
                  setRegisterEmail(event.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/60 bg-[var(--color-bg-surface)] px-3.5 py-2 text-base text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="register-password"
                className="block text-sm font-semibold text-[var(--color-text-primary)]"
              >
                Kata Sandi
              </label>
              <div className="relative flex items-center">
                <input
                  id="register-password"
                  name="password"
                  type={showRegisterPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  enterKeyHint="done"
                  aria-describedby="register-password-help"
                  value={registerPassword}
                  onChange={(event) => {
                    setRegisterPassword(event.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/60 bg-[var(--color-bg-surface)] py-2 pl-3.5 pr-12 text-base text-[var(--color-text-primary)]"
                />
                <button
                  type="button"
                  aria-pressed={showRegisterPassword}
                  aria-label={
                    showRegisterPassword
                      ? 'Sembunyikan kata sandi'
                      : 'Tampilkan kata sandi'
                  }
                  onClick={() => setShowRegisterPassword((prev) => !prev)}
                  className="absolute right-1 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--ptw-radius-sm)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                >
                  {showRegisterPassword ? (
                    <EyeSlash size={18} aria-hidden="true" />
                  ) : (
                    <Eye size={18} aria-hidden="true" />
                  )}
                </button>
              </div>
              <p
                id="register-password-help"
                className="text-xs text-[var(--color-text-secondary)]"
              >
                Minimal 8 karakter.
              </p>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
            >
              {isSubmitting ? 'Mendaftarkan...' : 'Daftar Akun Baru'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
