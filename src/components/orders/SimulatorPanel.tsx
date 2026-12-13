'use client';

import { CheckCircle, ClockCountdown, Flask, XCircle } from '@phosphor-icons/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { OrderDetail } from '@/lib/types/domain';

export interface SimulatorPanelProps {
  orderId: string;
  token?: string;
  canSimulate: boolean;
  onSimulated?: (updatedOrder: OrderDetail) => void;
}

type SimulationAction = 'paid' | 'expired' | 'cancel';

export function SimulatorPanel({
  orderId,
  token,
  canSimulate,
  onSimulated,
}: SimulatorPanelProps) {
  const router = useRouter();
  const [pendingAction, setPendingAction] = useState<SimulationAction | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!canSimulate) {
    return null;
  }

  const handleSimulate = async (action: SimulationAction) => {
    if (pendingAction !== null) return;
    setPendingAction(action);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/dev/simulate-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          action,
          ...(token ? { token } : {}),
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        order?: OrderDetail;
        error?: string;
      };

      if (!response.ok || !payload.order) {
        throw new Error(
          payload.error ?? 'Gagal menjalankan simulasi pembayaran.',
        );
      }

      onSimulated?.(payload.order);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal menjalankan simulasi pembayaran.',
      );
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <section
      aria-labelledby="simulator-panel-heading"
      className="space-y-4 rounded-[var(--ptw-radius-md)] border-2 border-dashed border-[var(--color-text-accent)]/60 bg-[var(--color-bg-surface)] p-4 sm:p-5"
    >
      <div className="flex items-start gap-2.5">
        <Flask
          size={20}
          weight="bold"
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-[var(--color-text-accent)]"
        />
        <div className="space-y-1">
          <h2
            id="simulator-panel-heading"
            className="text-sm font-bold tracking-wide text-[var(--color-text-accent)]"
          >
            PANEL SIMULASI PEMBAYARAN (STAGING BETA)
          </h2>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Mode pengujian beta aktif. Pilih skenario pembayaran di bawah untuk
            menguji pembaruan status pesanan dan pengembalian stok secara nyata.
          </p>
        </div>
      </div>

      {errorMessage && (
        <p
          role="alert"
          className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--color-danger)]"
        >
          {errorMessage}
        </p>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <button
          type="button"
          disabled={pendingAction !== null}
          aria-busy={pendingAction === 'paid'}
          onClick={() => handleSimulate('paid')}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--ptw-radius-md)] bg-[#1E6F50] px-3.5 py-2.5 text-center text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#17573E] sm:text-sm"
        >
          <CheckCircle size={18} weight="bold" aria-hidden="true" />
          <span>
            {pendingAction === 'paid'
              ? 'Memproses...'
              : 'Simulasi Bayar Berhasil (QRIS)'}
          </span>
        </button>

        <button
          type="button"
          disabled={pendingAction !== null}
          aria-busy={pendingAction === 'expired'}
          onClick={() => handleSimulate('expired')}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--ptw-radius-md)] border border-[var(--color-warning)]/55 bg-[var(--color-warning-bg)] px-3.5 py-2.5 text-center text-xs font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[#FDE68A] sm:text-sm"
        >
          <ClockCountdown size={18} weight="bold" aria-hidden="true" />
          <span>
            {pendingAction === 'expired'
              ? 'Memproses...'
              : 'Simulasi Kedaluwarsa'}
          </span>
        </button>

        <button
          type="button"
          disabled={pendingAction !== null}
          aria-busy={pendingAction === 'cancel'}
          onClick={() => handleSimulate('cancel')}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/45 bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-center text-xs font-semibold text-[var(--color-danger)] transition-colors duration-150 hover:bg-[#FECACA] hover:text-[#991B1B] sm:text-sm"
        >
          <XCircle size={18} weight="bold" aria-hidden="true" />
          <span>
            {pendingAction === 'cancel'
              ? 'Memproses...'
              : 'Batalkan Pesanan (Restock)'}
          </span>
        </button>
      </div>
    </section>
  );
}
