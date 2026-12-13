'use client';

import { MagnifyingGlass } from '@phosphor-icons/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

export interface OrderLookupFormProps {
  initialOrderId?: string;
}

export function OrderLookupForm({ initialOrderId = '' }: OrderLookupFormProps) {
  const router = useRouter();
  const [orderId, setOrderId] = useState(initialOrderId);
  const [token, setToken] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const cleanOrderId = orderId.trim();
    const cleanToken = token.trim();

    if (cleanOrderId.length < 3) {
      setErrorMessage('ID pesanan minimal 3 karakter.');
      return;
    }
    if (cleanToken.length < 6) {
      setErrorMessage('Token akses pesanan minimal 6 karakter.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/orders/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: cleanOrderId,
          token: cleanToken,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          payload.error ?? 'Pesanan tidak ditemukan atau token tidak valid.',
        );
      }

      router.push(
        `/orders/${encodeURIComponent(cleanOrderId)}?token=${encodeURIComponent(cleanToken)}`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memeriksa pesanan. Silakan coba lagi.',
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 pt-6 sm:px-6 sm:pt-10">
      <section className="space-y-5 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 sm:p-6">
        <div className="space-y-1.5 border-b border-[var(--color-border)] pb-4">
          <h1 className="font-display text-2xl font-bold text-[var(--color-text-primary)]">
            Lacak Pesanan Tamu
          </h1>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Masukkan ID pesanan dan token akses dari tautan konfirmasi pesanan
            Anda.
          </p>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--color-danger)]"
            >
              {errorMessage}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="lookup-order-id"
              className="block text-sm font-semibold text-[var(--color-text-primary)]"
            >
              ID Pesanan
            </label>
            <input
              id="lookup-order-id"
              name="orderId"
              type="text"
              required
              autoCapitalize="characters"
              spellCheck={false}
              enterKeyHint="next"
              placeholder="Contoh: PTW-20261213-ABC123"
              value={orderId}
              onChange={(event) => {
                setOrderId(event.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/60 bg-[var(--color-bg-surface)] px-3.5 py-2 text-base text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="lookup-token"
              className="block text-sm font-semibold text-[var(--color-text-primary)]"
            >
              Token Akses Pesanan
            </label>
            <input
              id="lookup-token"
              name="token"
              type="text"
              required
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="done"
              aria-describedby="lookup-token-help"
              placeholder="Tempel token akses pesanan Anda"
              value={token}
              onChange={(event) => {
                setToken(event.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/60 bg-[var(--color-bg-surface)] px-3.5 py-2 text-base text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
            />
            <p
              id="lookup-token-help"
              className="text-xs leading-relaxed text-[var(--color-text-secondary)]"
            >
              Token terdapat pada parameter tautan pesanan Anda setelah checkout
              selesai.
            </p>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
          >
            <MagnifyingGlass size={18} weight="bold" aria-hidden="true" />
            <span>{isSubmitting ? 'Memeriksa...' : 'Cek Status Pesanan'}</span>
          </button>
        </form>

        <div className="border-t border-[var(--color-border)] pt-4 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          Sudah memiliki akun Patawi?{' '}
          <Link
            href="/account#orders"
            className="font-semibold text-[var(--color-text-accent)] underline underline-offset-4 hover:text-[var(--color-text-primary)]"
          >
            Masuk untuk lihat riwayat pesanan
          </Link>
        </div>
      </section>
    </div>
  );
}
