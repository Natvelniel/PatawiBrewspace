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
    'bg-[var(--color-warning-bg)] text-[var(--color-warning)] ring-1 ring-inset ring-[var(--color-warning)]/25',
  Baru: 'bg-[#FDF0E3] text-[#7D380C] ring-1 ring-inset ring-[var(--color-text-accent)]/35',
  Diproses:
    'bg-[var(--color-bg-oat)] text-[var(--color-text-primary)] ring-1 ring-inset ring-[var(--color-border-strong)]',
  'Siap Diambil':
    'bg-[var(--color-success-bg)] text-[var(--color-success)] ring-1 ring-inset ring-[var(--color-success)]/25',
  Dikirim:
    'bg-[var(--color-bg-anchor)] text-[var(--color-text-on-anchor)] ring-1 ring-inset ring-[var(--ptw-crema-300)]/25',
  Selesai:
    'bg-[var(--color-success-bg)] text-[var(--color-success)] ring-1 ring-inset ring-[var(--color-success)]/25',
  Dibatalkan:
    'bg-[var(--color-danger-bg)] text-[var(--color-danger)] ring-1 ring-inset ring-[var(--color-danger)]/25',
  Kedaluwarsa:
    'bg-[var(--color-warning-bg)] text-[var(--color-warning)] ring-1 ring-inset ring-[var(--color-warning)]/25',
};

export const ORDER_STATUS_ACCENT_BAR: Record<OrderStatus, string> = {
  'Menunggu Pembayaran': 'border-l-[4px] border-l-[var(--color-warning)]',
  Baru: 'border-l-[4px] border-l-[var(--color-accent)]',
  Diproses: 'border-l-[4px] border-l-[var(--ptw-copper-700)]',
  'Siap Diambil': 'border-l-[4px] border-l-[var(--color-success)]',
  Dikirim: 'border-l-[4px] border-l-[var(--color-bg-anchor)]',
  Selesai: 'border-l-[4px] border-l-[var(--color-success)]',
  Dibatalkan: 'border-l-[4px] border-l-[var(--color-danger)]',
  Kedaluwarsa: 'border-l-[4px] border-l-[var(--ptw-bark-600)]',
};

export const PAYMENT_STATUS_BADGES: Record<
  PaymentStatus,
  { label: string; className: string }
> = {
  paid: {
    label: 'PAID',
    className:
      'bg-[var(--color-success-bg)] text-[var(--color-success)] ring-1 ring-inset ring-[var(--color-success)]/30',
  },
  unpaid: {
    label: 'UNPAID',
    className:
      'bg-[var(--color-warning-bg)] text-[var(--color-warning)] ring-1 ring-inset ring-[var(--color-warning)]/30',
  },
  expired: {
    label: 'EXPIRED',
    className:
      'bg-[var(--color-warning-bg)] text-[var(--color-warning)] ring-1 ring-inset ring-[var(--color-warning)]/30',
  },
  failed: {
    label: 'FAILED',
    className:
      'bg-[var(--color-danger-bg)] text-[var(--color-danger)] ring-1 ring-inset ring-[var(--color-danger)]/30',
  },
  refunded: {
    label: 'REFUNDED',
    className:
      'bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] ring-1 ring-inset ring-[var(--color-border-strong)]',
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
      'bg-[var(--color-bg-oat)] text-[var(--color-text-secondary)] ring-1 ring-inset ring-[var(--color-border-strong)]',
  },
  pending: {
    label: 'Menunggu Persetujuan',
    className:
      'bg-[var(--color-warning-bg)] text-[var(--color-warning)] ring-1 ring-inset ring-[var(--color-warning)]/30',
  },
  active: {
    label: 'Aktif',
    className:
      'bg-[var(--color-success-bg)] text-[var(--color-success)] ring-1 ring-inset ring-[var(--color-success)]/30',
  },
  suspended: {
    label: 'Ditangguhkan',
    className:
      'bg-[var(--color-danger-bg)] text-[var(--color-danger)] ring-1 ring-inset ring-[var(--color-danger)]/30',
  },
};

export const NOTIFICATION_STATUS_META: Record<
  NotificationStatus,
  { label: string; className: string }
> = {
  mock_preview: {
    label: 'Pratinjau Beta',
    className:
      'bg-[var(--color-warning-bg)] text-[var(--color-warning)] ring-1 ring-inset ring-[var(--color-warning)]/30',
  },
  sent: {
    label: 'Terkirim',
    className:
      'bg-[var(--color-success-bg)] text-[var(--color-success)] ring-1 ring-inset ring-[var(--color-success)]/30',
  },
  queued: {
    label: 'Dalam Antrean',
    className:
      'bg-[var(--color-bg-oat)] text-[var(--color-text-primary)] ring-1 ring-inset ring-[var(--color-border-strong)]',
  },
  failed: {
    label: 'Gagal',
    className:
      'bg-[var(--color-danger-bg)] text-[var(--color-danger)] ring-1 ring-inset ring-[var(--color-danger)]/30',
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
