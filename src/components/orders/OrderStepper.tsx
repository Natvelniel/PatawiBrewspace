'use client';

import {
  CheckCircle,
  Circle,
  ClockCountdown,
  Package,
  Storefront,
  Truck,
  XCircle,
} from '@phosphor-icons/react';
import Link from 'next/link';
import type { OrderStatus, ShippingMethod } from '@/lib/types/domain';

export interface OrderStepperProps {
  status: OrderStatus;
  shippingMethod: ShippingMethod;
  cancelReason?: string | null;
}

interface StepDefinition {
  status: OrderStatus;
  label: string;
  description: string;
}

function buildSteps(shippingMethod: ShippingMethod): StepDefinition[] {
  const fulfillmentStep: StepDefinition =
    shippingMethod === 'self_pickup'
      ? {
          status: 'Siap Diambil',
          label: 'Siap Diambil',
          description: 'Siap diambil di kedai',
        }
      : {
          status: 'Dikirim',
          label: 'Dikirim',
          description: 'Dalam pengiriman ke tujuan',
        };

  return [
    {
      status: 'Menunggu Pembayaran',
      label: 'Menunggu Pembayaran',
      description: 'Menunggu konfirmasi bayar',
    },
    {
      status: 'Baru',
      label: 'Baru',
      description: 'Pesanan diterima roastery',
    },
    {
      status: 'Diproses',
      label: 'Diproses',
      description: 'Sedang disangrai dan dikemas',
    },
    fulfillmentStep,
    {
      status: 'Selesai',
      label: 'Selesai',
      description: 'Pesanan telah selesai',
    },
  ];
}

function renderStepIcon(stepStatus: OrderStatus, state: 'done' | 'active' | 'todo') {
  const iconProps = {
    size: 18,
    'aria-hidden': true as const,
  };

  if (state === 'done') {
    return <CheckCircle {...iconProps} weight="fill" />;
  }
  if (stepStatus === 'Siap Diambil') {
    return <Storefront {...iconProps} weight={state === 'active' ? 'fill' : 'regular'} />;
  }
  if (stepStatus === 'Dikirim') {
    return <Truck {...iconProps} weight={state === 'active' ? 'fill' : 'regular'} />;
  }
  if (stepStatus === 'Diproses') {
    return <Package {...iconProps} weight={state === 'active' ? 'fill' : 'regular'} />;
  }
  if (stepStatus === 'Menunggu Pembayaran') {
    return <ClockCountdown {...iconProps} weight={state === 'active' ? 'fill' : 'regular'} />;
  }
  return <Circle {...iconProps} weight={state === 'active' ? 'fill' : 'regular'} />;
}

export function OrderStepper({
  status,
  shippingMethod,
  cancelReason,
}: OrderStepperProps) {
  const steps = buildSteps(shippingMethod);
  const currentIndex = steps.findIndex((step) => step.status === status);
  const isCancelled = status === 'Dibatalkan';
  const isExpired = status === 'Kedaluwarsa';

  return (
    <section
      aria-label="Status progres pesanan"
      className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5"
    >
      {isCancelled && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-4 text-[var(--color-danger)]"
        >
          <XCircle
            size={22}
            weight="bold"
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          <div className="min-w-0 space-y-1 text-sm">
            <p className="font-bold">Pesanan Dibatalkan</p>
            {cancelReason && (
              <p className="leading-relaxed">
                Alasan: {cancelReason}
              </p>
            )}
            <p className="font-medium">
              Stok telah dikembalikan ke inventaris.
            </p>
          </div>
        </div>
      )}

      {isExpired && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-warning)]/45 bg-[var(--color-warning-bg)] p-4 text-[var(--color-text-primary)] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <ClockCountdown
              size={22}
              weight="bold"
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-[var(--color-warning)]"
            />
            <div className="min-w-0 space-y-1 text-sm">
              <p className="font-bold text-[var(--color-warning)]">
                Pembayaran Kedaluwarsa
              </p>
              <p className="leading-relaxed text-[var(--color-text-primary)]">
                Batas waktu bayar habis, stok dikembalikan ke inventaris.
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
          >
            Pesan Ulang
          </Link>
        </div>
      )}

      <nav aria-label="Tahapan pemrosesan pesanan">
        <ol className="grid grid-cols-1 gap-2.5 md:grid-cols-5">
          {steps.map((step, index) => {
            const state: 'done' | 'active' | 'todo' =
              currentIndex === -1
                ? 'todo'
                : index < currentIndex
                  ? 'done'
                  : index === currentIndex
                    ? 'active'
                    : 'todo';

            const containerClasses =
              state === 'active'
                ? 'border-[var(--color-accent)] bg-[var(--color-bg-canvas)]'
                : state === 'done'
                  ? 'border-[var(--color-success)]/35 bg-[var(--color-success-bg)]/60'
                  : 'border-[var(--color-border)] bg-[var(--color-bg-surface)]';

            const iconClasses =
              state === 'active'
                ? 'bg-[var(--color-accent)] text-[var(--color-text-primary)]'
                : state === 'done'
                  ? 'bg-[var(--color-success)] text-white'
                  : 'bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)]';

            return (
              <li
                key={step.status}
                aria-current={state === 'active' ? 'step' : undefined}
                className={`flex items-start gap-3 rounded-[var(--ptw-radius-md)] border p-3 md:flex-col md:gap-2 ${containerClasses}`}
              >
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--ptw-radius-sm)] ${iconClasses}`}
                >
                  {renderStepIcon(step.status, state)}
                </span>
                <div className="min-w-0">
                  <p
                    className={`text-sm font-semibold leading-snug ${
                      state === 'active'
                        ? 'text-[var(--color-text-accent)]'
                        : state === 'done'
                          ? 'text-[var(--color-success)]'
                          : 'text-[var(--color-text-primary)]'
                    }`}
                  >
                    {step.label}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {step.description}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </nav>
    </section>
  );
}
