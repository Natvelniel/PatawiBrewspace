import type {
  MemberStatus,
  NotificationStatus,
  OrderStatus,
  PaymentStatus,
  ShippingMethod,
  StockAdjustReason,
} from '@/lib/types/domain';

export const ORDER_STATUS_TONES: Record<OrderStatus, string> = {
  'Menunggu Pembayaran':
    'bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
  Baru: 'bg-[var(--ptw-caramel-400)]/25 text-[var(--color-text-primary)] border border-[var(--color-text-accent)]/35',
  Diproses:
    'bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] border border-[var(--color-border)]',
  'Siap Diambil': 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
  Dikirim: 'bg-[var(--color-bg-anchor)] text-[var(--color-text-on-anchor)]',
  Selesai: 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
  Dibatalkan: 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
  Kedaluwarsa: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
};

export const PAYMENT_STATUS_BADGES: Record<
  PaymentStatus,
  { label: string; className: string }
> = {
  paid: {
    label: 'PAID',
    className: 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
  },
  unpaid: {
    label: 'UNPAID',
    className: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
  },
  expired: {
    label: 'EXPIRED',
    className: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
  },
  failed: {
    label: 'FAILED',
    className: 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
  },
  refunded: {
    label: 'REFUNDED',
    className:
      'bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] border border-[var(--color-border)]',
  },
};

export const SHIPPING_METHOD_LABELS: Record<ShippingMethod, string> = {
  self_pickup: 'Self Pick-up',
  in_house: 'Kurir In-House',
  expedition: 'Ekspedisi',
};

export const STOCK_REASON_LABELS: Record<StockAdjustReason, string> = {
  admin_adjust: 'Penyesuaian Manual',
  initial_stock: 'Batch Sangrai / Stok Awal',
  order_reserve: 'Reservasi Pesanan',
  order_cancel_restock: 'Restock Pembatalan',
  order_expired_restock: 'Restock Kedaluwarsa',
};

export const MEMBER_STATUS_META: Record<
  MemberStatus,
  { label: string; className: string }
> = {
  none: {
    label: 'Regular',
    className:
      'bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] border border-[var(--color-border)]',
  },
  pending: {
    label: 'Menunggu Persetujuan',
    className: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
  },
  active: {
    label: 'Aktif',
    className: 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
  },
  suspended: {
    label: 'Ditangguhkan',
    className: 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
  },
};

export const NOTIFICATION_STATUS_META: Record<
  NotificationStatus,
  { label: string; className: string }
> = {
  mock_preview: {
    label: 'Pratinjau Beta',
    className: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
  },
  sent: {
    label: 'Terkirim',
    className: 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
  },
  queued: {
    label: 'Dalam Antrean',
    className:
      'bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] border border-[var(--color-border)]',
  },
  failed: {
    label: 'Gagal',
    className: 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
  },
};

export function extractApiErrorMessage(
  payload: unknown,
  fallback: string,
): string {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    typeof (payload as { error?: unknown }).error === 'string' &&
    (payload as { error: string }).error.trim().length > 0
  ) {
    return (payload as { error: string }).error;
  }
  return fallback;
}
