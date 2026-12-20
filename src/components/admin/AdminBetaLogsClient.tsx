'use client';

import { ArrowClockwise, ChatCircleText } from '@phosphor-icons/react';
import Link from 'next/link';
import { useState } from 'react';
import {
  extractApiErrorMessage,
  NOTIFICATION_STATUS_META,
} from '@/components/admin/admin-labels';
import { formatOrderDateTime } from '@/lib/format';
import type { NotificationLogDto } from '@/lib/types/domain';

export interface AdminBetaLogsClientProps {
  initialItems: NotificationLogDto[];
  initialNextCursor: string | null;
  initialError?: string | null;
}

export function AdminBetaLogsClient({
  initialItems,
  initialNextCursor,
  initialError = null,
}: AdminBetaLogsClientProps) {
  const [items, setItems] = useState<NotificationLogDto[]>(initialItems);
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialNextCursor,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const handleRefresh = async () => {
    if (isLoading) return;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/admin/beta-logs?limit=50', {
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => ({}))) as {
        items?: NotificationLogDto[];
        nextCursor?: string | null;
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.items)) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memuat log notifikasi beta.'),
        );
      }
      setItems(payload.items);
      setNextCursor(payload.nextCursor ?? null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat log notifikasi beta.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (!nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    setErrorMessage(null);

    try {
      const response = await fetch(
        `/api/admin/beta-logs?limit=50&cursor=${encodeURIComponent(nextCursor)}`,
        { cache: 'no-store' },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        items?: NotificationLogDto[];
        nextCursor?: string | null;
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.items)) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memuat log berikutnya.'),
        );
      }
      const seen = new Set(items.map((item) => item.id));
      const merged = [...items];
      for (const row of payload.items) {
        if (!seen.has(row.id)) merged.push(row);
      }
      setItems(merged);
      setNextCursor(payload.nextCursor ?? null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat log berikutnya.',
      );
    } finally {
      setIsLoadingMore(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-strong)] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-text-accent)]">
            Lingkungan Staging
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-[28px]">
            Log Notifikasi Beta
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Pratinjau pesan WhatsApp berbahasa Indonesia yang dicatat saat
            mode staging beta aktif.
          </p>
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={() => void handleRefresh()}
          className="ptw-btn-surface inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)]"
        >
          <ArrowClockwise size={16} aria-hidden="true" />
          <span>Muat Ulang</span>
        </button>
      </div>

      <div className="flex items-start gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-warning)]/45 bg-[var(--color-warning-bg)] p-4 text-sm text-[var(--color-text-primary)]">
        <ChatCircleText
          size={20}
          weight="bold"
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-[var(--color-warning)]"
        />
        <p className="leading-relaxed">
          Halaman ini hanya tersedia di lingkungan non-produksi
          (staging/development) untuk memverifikasi isi pesan WhatsApp sebelum
          gateway aktif.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-4 text-sm text-[var(--color-danger)]"
        >
          <p className="font-semibold">{errorMessage}</p>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void handleRefresh()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-canvas)]"
          >
            <ArrowClockwise size={14} aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {isLoading ? (
        <div role="status" aria-label="Memuat log notifikasi" className="space-y-3">
          <span className="sr-only">Memuat log notifikasi...</span>
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-32 motion-safe:animate-pulse rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)]"
            />
          ))}
        </div>
      ) : items.length === 0 && !errorMessage ? (
        <section className="rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-8 text-center">
          <h2 className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]">
            Belum ada log notifikasi WhatsApp
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--color-text-secondary)]">
            Pesan pratinjau tercatat otomatis setelah pesanan berubah status
            menjadi Baru (paid), Siap Diambil, Dikirim, atau Dibatalkan.
          </p>
          <div className="mt-4">
            <Link
              href="/admin/orders"
              className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-white"
            >
              Buka Antrean Pesanan
            </Link>
          </div>
        </section>
      ) : (
        <div className="space-y-3">
          {items.map((log) => {
            const statusMeta = NOTIFICATION_STATUS_META[log.status];
            return (
              <article
                key={log.id}
                className="ptw-admin-card space-y-3 rounded-[var(--ptw-radius-lg)] border-l-[4px] border-l-[var(--ptw-copper-700)] p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[var(--color-text-primary)]">
                        {log.templateKey}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2 py-0.5 text-xs font-semibold ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                      <span className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-2 py-0.5 text-xs font-medium text-[var(--color-text-secondary)]">
                        {log.channel} / {log.driver}
                      </span>
                    </div>
                    <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                      Penerima WA: <strong className="text-[var(--color-text-primary)]">{log.recipient}</strong>
                      {log.orderId ? (
                        <>
                          {' | '}Pesanan:{' '}
                          <Link
                            href={`/orders/${encodeURIComponent(log.orderId)}`}
                            className="font-semibold text-[var(--color-text-accent)] underline underline-offset-4 hover:text-[var(--color-text-primary)]"
                          >
                            {log.orderId}
                          </Link>
                        </>
                      ) : null}
                    </p>
                  </div>

                  <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                    {formatOrderDateTime(log.createdAt)} WIB
                  </p>
                </div>

                <pre className="ptw-admin-well whitespace-pre-wrap rounded-[var(--ptw-radius-md)] p-4 font-sans text-sm leading-relaxed text-[var(--color-text-primary)]">
                  {log.messageBody}
                </pre>
              </article>
            );
          })}

          {nextCursor && (
            <div className="pt-2 text-center">
              <button
                type="button"
                disabled={isLoadingMore}
                aria-busy={isLoadingMore}
                onClick={() => void handleLoadMore()}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/50 bg-[var(--color-bg-surface)] px-5 py-2 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
              >
                {isLoadingMore ? 'Memuat...' : 'Muat Lebih Banyak'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
