'use client';

import { ClockCountdown } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

export interface PaymentCountdownProps {
  expiresAt: string | null;
  initialNowIso?: string;
  onExpire?: () => void;
}

function computeRemainingSeconds(
  expiresAt: string | null,
  nowMs: number,
): number {
  if (!expiresAt) return 0;
  const targetMs = Date.parse(expiresAt);
  if (!Number.isFinite(targetMs)) return 0;
  return Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
}

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function PaymentCountdown({
  expiresAt,
  initialNowIso,
  onExpire,
}: PaymentCountdownProps) {
  const baselineKey = `${expiresAt ?? ''}|${initialNowIso ?? ''}`;
  const parsedBaselineMs = initialNowIso ? Date.parse(initialNowIso) : NaN;
  const pureInitialRemaining =
    expiresAt && Number.isFinite(parsedBaselineMs)
      ? computeRemainingSeconds(expiresAt, parsedBaselineMs)
      : expiresAt
        ? null
        : 0;

  const [tickState, setTickState] = useState<{
    key: string;
    remaining: number;
  } | null>(null);

  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (!expiresAt) {
      return;
    }

    const parsedNow = initialNowIso ? Date.parse(initialNowIso) : NaN;
    const baselineNowMs = Number.isFinite(parsedNow) ? parsedNow : Date.now();
    // Anchor ticks to the server baseline elapsed time to prevent SSR/hydration clock skew jumps.
    const mountedAtClientMs = Date.now();
    let expiredFired = computeRemainingSeconds(expiresAt, baselineNowMs) <= 0;
    let intervalId: number | null = null;

    const syncFromClock = () => {
      const elapsedMs = Math.max(0, Date.now() - mountedAtClientMs);
      const next = computeRemainingSeconds(expiresAt, baselineNowMs + elapsedMs);
      setTickState({ key: baselineKey, remaining: next });
      if (next <= 0) {
        if (intervalId !== null) {
          window.clearInterval(intervalId);
          intervalId = null;
        }
        if (!expiredFired) {
          expiredFired = true;
          onExpireRef.current?.();
        }
      }
    };

    const initTimeoutId = Number.isFinite(parsedNow)
      ? null
      : window.setTimeout(syncFromClock, 0);
    intervalId =
      computeRemainingSeconds(expiresAt, baselineNowMs) > 0
        ? window.setInterval(syncFromClock, 1000)
        : null;

    return () => {
      if (initTimeoutId !== null) window.clearTimeout(initTimeoutId);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [baselineKey, expiresAt, initialNowIso]);

  const remainingSeconds =
    tickState && tickState.key === baselineKey
      ? tickState.remaining
      : pureInitialRemaining;

  const isExpired = remainingSeconds !== null && remainingSeconds <= 0;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-[var(--ptw-radius-md)] border px-4 py-3 ${
        isExpired
          ? 'border-[var(--color-danger)]/35 bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
          : 'border-[var(--color-warning)]/40 bg-[var(--color-warning-bg)] text-[var(--color-text-primary)]'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <ClockCountdown
          size={20}
          weight="bold"
          aria-hidden="true"
          className={
            isExpired
              ? 'shrink-0 text-[var(--color-danger)]'
              : 'shrink-0 text-[var(--color-warning)]'
          }
        />
        <span className="text-sm font-medium">
          {isExpired
            ? 'Batas waktu pembayaran berakhir'
            : 'Selesaikan pembayaran dalam'}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-lg font-bold tabular-nums">
          {remainingSeconds === null ? '--:--' : formatMmSs(remainingSeconds)}
        </span>
        {isExpired && (
          <span className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-surface)] px-2 py-0.5 text-xs font-bold text-[var(--color-danger)]">
            Kedaluwarsa
          </span>
        )}
      </div>
    </div>
  );
}
