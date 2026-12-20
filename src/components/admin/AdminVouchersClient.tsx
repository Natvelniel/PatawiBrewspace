'use client';

import {
  ArrowClockwise,
  Plus,
  Prohibit,
  Tag,
  ToggleLeft,
  ToggleRight,
  X,
} from '@phosphor-icons/react';
import { useRef, useState } from 'react';
import { extractApiErrorMessage } from '@/components/admin/admin-labels';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';
import { formatRupiah } from '@/lib/format';
import type { VoucherDto } from '@/lib/types/domain';

export interface AdminVouchersClientProps {
  initialVouchers: VoucherDto[];
  initialError?: string | null;
}

interface VoucherFormState {
  code: string;
  discountType: 'nominal' | 'percent';
  discountAmount: string;
  percentValue: string;
  minSpend: string;
  maxUses: string;
  expiresAt: string;
  description: string;
  isActive: boolean;
}

const EMPTY_FORM: VoucherFormState = {
  code: '',
  discountType: 'nominal',
  discountAmount: '',
  percentValue: '',
  minSpend: '0',
  maxUses: '',
  expiresAt: '',
  description: '',
  isActive: true,
};

function voucherToForm(v: VoucherDto): VoucherFormState {
  return {
    code: v.code,
    discountType: v.discountType,
    discountAmount: String(v.discountAmount || ''),
    percentValue: v.percentValue ? String(v.percentValue) : '',
    minSpend: String(v.minSpend || 0),
    maxUses: v.maxUses ? String(v.maxUses) : '',
    expiresAt: v.expiresAt ? v.expiresAt.slice(0, 10) : '',
    description: v.description || '',
    isActive: v.isActive,
  };
}

function VoucherFormDialog({
  initialForm,
  isEditing,
  triggerElement,
  onClose,
  onSaved,
}: {
  initialForm: VoucherFormState;
  isEditing: boolean;
  triggerElement: HTMLElement | null;
  onClose: () => void;
  onSaved: (voucher: VoucherDto) => void;
}) {
  const [form, setForm] = useState<VoucherFormState>(initialForm);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const captureOpener = useDialogFocusRestore(true, triggerElement);

  useDialogKeyTrap({
    dialogRef,
    triggerElement,
    onCaptureOpener: captureOpener,
    onClose,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const code = form.code.trim().toUpperCase();
    if (code.length < 3) {
      setErrorMsg('Kode voucher minimal 3 karakter.');
      return;
    }

    const discountAmount = Number(form.discountAmount || 0);
    const percentValue = form.percentValue ? Number(form.percentValue) : null;
    if (
      form.discountType === 'nominal' &&
      (!Number.isInteger(discountAmount) || discountAmount <= 0)
    ) {
      setErrorMsg('Potongan nominal wajib bilangan bulat lebih dari 0.');
      return;
    }
    if (
      form.discountType === 'percent' &&
      (!percentValue || !Number.isInteger(percentValue) || percentValue < 1 || percentValue > 100)
    ) {
      setErrorMsg('Persentase diskon wajib angka 1 sampai 100.');
      return;
    }

    const minSpend = Number(form.minSpend || 0);
    if (!Number.isInteger(minSpend) || minSpend < 0) {
      setErrorMsg('Minimal belanja tidak boleh negatif.');
      return;
    }

    const maxUses = form.maxUses.trim() ? Number(form.maxUses) : null;
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses <= 0)) {
      setErrorMsg('Kuota pemakaian harus berupa bilangan bulat lebih dari 0.');
      return;
    }

    const expiresAt = form.expiresAt.trim()
      ? new Date(`${form.expiresAt}T23:59:59+07:00`).toISOString()
      : null;

    setSaving(true);
    try {
      const response = await fetch('/api/admin/vouchers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          discountType: form.discountType,
          discountAmount: form.discountType === 'nominal' ? discountAmount : 0,
          percentValue: form.discountType === 'percent' ? percentValue : null,
          minSpend,
          description: form.description.trim(),
          maxUses,
          isActive: form.isActive,
          expiresAt,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        voucher?: VoucherDto;
        error?: string;
      };
      if (!response.ok || !payload.voucher) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal menyimpan voucher.'),
        );
      }
      onSaved(payload.voucher);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan voucher.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-[var(--color-bg-anchor-deep)]/65 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="voucher-form-title"
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[var(--ptw-radius-lg)] border border-[var(--card-border)] bg-[var(--color-bg-surface)] shadow-[var(--ptw-shadow-float)] sm:rounded-[var(--ptw-radius-lg)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
          <h2
            id="voucher-form-title"
            className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]"
          >
            {isEditing ? `Ubah Voucher ${form.code}` : 'Buat Voucher Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form voucher"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-canvas)] hover:text-[var(--color-text-primary)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-5">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/35 bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-danger)]"
            >
              {errorMsg}
            </div>
          )}

          <div>
            <label
              htmlFor="voucher-code"
              className="mb-1 block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Kode Voucher *
            </label>
            <input
              id="voucher-code"
              type="text"
              required
              disabled={isEditing}
              value={form.code}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  code: e.target.value.toUpperCase(),
                }))
              }
              placeholder="CONTOH: PROMO10"
              className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-white px-3.5 font-mono text-sm uppercase text-[var(--color-text-primary)] disabled:bg-[var(--color-bg-oat)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="voucher-type"
                className="mb-1 block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Jenis Diskon
              </label>
              <select
                id="voucher-type"
                value={form.discountType}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    discountType: e.target.value as 'nominal' | 'percent',
                  }))
                }
                className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-white px-3 text-sm text-[var(--color-text-primary)]"
              >
                <option value="nominal">Potongan Nominal (Rp)</option>
                <option value="percent">Persentase (%)</option>
              </select>
            </div>

            {form.discountType === 'nominal' ? (
              <div>
                <label
                  htmlFor="voucher-amount"
                  className="mb-1 block text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  Nominal Diskon (Rp) *
                </label>
                <input
                  id="voucher-amount"
                  type="number"
                  min={1}
                  required
                  value={form.discountAmount}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      discountAmount: e.target.value,
                    }))
                  }
                  placeholder="Contoh: 15000"
                  className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-white px-3.5 text-sm tabular-nums text-[var(--color-text-primary)]"
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="voucher-percent"
                  className="mb-1 block text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  Persentase Diskon (%) *
                </label>
                <input
                  id="voucher-percent"
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={form.percentValue}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      percentValue: e.target.value,
                    }))
                  }
                  placeholder="Contoh: 10"
                  className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-white px-3.5 text-sm tabular-nums text-[var(--color-text-primary)]"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="voucher-min-spend"
                className="mb-1 block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Min. Belanja (Rp)
              </label>
              <input
                id="voucher-min-spend"
                type="number"
                min={0}
                value={form.minSpend}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, minSpend: e.target.value }))
                }
                className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-white px-3 text-sm tabular-nums text-[var(--color-text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="voucher-max-uses"
                className="mb-1 block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Kuota (Opsional)
              </label>
              <input
                id="voucher-max-uses"
                type="number"
                min={1}
                value={form.maxUses}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, maxUses: e.target.value }))
                }
                placeholder="Tanpa batas"
                className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-white px-3 text-sm tabular-nums text-[var(--color-text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="voucher-expires"
                className="mb-1 block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Berlaku s.d.
              </label>
              <input
                id="voucher-expires"
                type="date"
                value={form.expiresAt}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, expiresAt: e.target.value }))
                }
                className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-white px-3 text-sm text-[var(--color-text-primary)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="voucher-desc"
              className="mb-1 block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Deskripsi Singkat (Opsional)
            </label>
            <input
              id="voucher-desc"
              type="text"
              value={form.description}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, description: e.target.value }))
              }
              placeholder="Contoh: Diskon pembelian paket 1kg"
              className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-white px-3.5 text-sm text-[var(--color-text-primary)]"
            />
          </div>

          <label className="flex min-h-[44px] items-center gap-2.5 text-sm font-medium text-[var(--color-text-primary)]">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, isActive: e.target.checked }))
              }
              className="h-4 w-4 accent-[var(--color-accent)]"
            />
            Aktifkan voucher ini sekarang
          </label>

          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--color-border)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--color-bg-surface)] px-4 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-5 text-sm font-semibold text-[var(--btn-primary-fg)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Voucher'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DisableConfirmDialog({
  voucher,
  triggerElement,
  isBusy,
  onCancel,
  onConfirm,
}: {
  voucher: VoucherDto;
  triggerElement: HTMLElement | null;
  isBusy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const captureOpener = useDialogFocusRestore(true, triggerElement);

  useDialogKeyTrap({
    dialogRef,
    triggerElement,
    onCaptureOpener: captureOpener,
    onClose: onCancel,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-[var(--color-bg-anchor-deep)]/65 p-4"
      onClick={onCancel}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="voucher-disable-title"
        className="w-full max-w-md space-y-4 rounded-[var(--ptw-radius-lg)] border border-[var(--card-border)] bg-[var(--color-bg-surface)] p-5 shadow-[var(--ptw-shadow-float)]"
        onClick={(e) => e.stopPropagation()}
      >
        <h2
          id="voucher-disable-title"
          className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]"
        >
          Nonaktifkan Voucher {voucher.code}?
        </h2>
        <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Voucher akan dinonaktifkan secara aman (soft-disable) sehingga tidak
          bisa dipakai pada pesanan baru, sementara riwayat transaksi lama tetap
          utuh.
        </p>
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] px-4 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onConfirm}
            className="min-h-[44px] rounded-[var(--ptw-radius-md)] bg-[var(--color-danger)] px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {isBusy ? 'Menonaktifkan...' : 'Nonaktifkan'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminVouchersClient({
  initialVouchers,
  initialError = null,
}: AdminVouchersClientProps) {
  const [vouchers, setVouchers] = useState<VoucherDto[]>(initialVouchers);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  const [formState, setFormState] = useState<{
    form: VoucherFormState;
    isEditing: boolean;
    triggerElement: HTMLElement | null;
  } | null>(null);

  const [disableTarget, setDisableTarget] = useState<{
    voucher: VoucherDto;
    triggerElement: HTMLElement | null;
  } | null>(null);

  const refreshVouchers = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/admin/vouchers', { cache: 'no-store' });
      const payload = (await response.json().catch(() => ({}))) as {
        vouchers?: VoucherDto[];
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.vouchers)) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memuat daftar voucher.'),
        );
      }
      setVouchers(payload.vouchers);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat daftar voucher.',
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleToggleActive = async (voucher: VoucherDto) => {
    setBusyCode(voucher.code);
    setErrorMessage(null);
    try {
      const response = await fetch(
        `/api/admin/vouchers/${encodeURIComponent(voucher.code)}`,
        { method: 'PATCH' },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        voucher?: VoucherDto;
        error?: string;
      };
      if (!response.ok || !payload.voucher) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal mengubah status voucher.'),
        );
      }
      setVouchers((prev) =>
        prev.map((item) =>
          item.code === payload.voucher!.code ? payload.voucher! : item,
        ),
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal mengubah status voucher.',
      );
    } finally {
      setBusyCode(null);
    }
  };

  const handleConfirmDisable = async () => {
    if (!disableTarget) return;
    const targetCode = disableTarget.voucher.code;
    setBusyCode(targetCode);
    setErrorMessage(null);
    try {
      const response = await fetch(
        `/api/admin/vouchers/${encodeURIComponent(targetCode)}`,
        { method: 'DELETE' },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal menonaktifkan voucher.'),
        );
      }
      setVouchers((prev) =>
        prev.map((item) =>
          item.code === targetCode ? { ...item, isActive: false } : item,
        ),
      );
      setDisableTarget(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menonaktifkan voucher.',
      );
    } finally {
      setBusyCode(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-strong)] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-text-accent)]">
            Promosi &amp; Diskon
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-[28px]">
            Voucher &amp; Promo
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Kelola kode diskon nominal atau persentase. Menonaktifkan voucher
            tidak menghapus riwayat transaksi lama.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => void refreshVouchers()}
            className="ptw-btn-surface inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] px-4 text-sm font-semibold text-[var(--color-text-primary)]"
          >
            <ArrowClockwise
              size={16}
              weight="bold"
              aria-hidden="true"
              className={isRefreshing ? 'animate-spin' : ''}
            />
            <span>Segarkan</span>
          </button>

          <button
            type="button"
            onClick={(event) =>
              setFormState({
                form: EMPTY_FORM,
                isEditing: false,
                triggerElement: event.currentTarget,
              })
            }
            className="ptw-btn-terracotta inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] px-4 text-sm font-semibold"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span>Buat Voucher</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/35 bg-[var(--color-danger-bg)] p-4 text-sm font-medium text-[var(--color-danger)]"
        >
          {errorMessage}
        </div>
      )}

      {vouchers.length === 0 ? (
        <section className="space-y-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-8 text-center">
          <Tag
            size={28}
            aria-hidden="true"
            className="mx-auto text-[var(--color-text-accent)]"
          />
          <h2 className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]">
            Belum Ada Voucher Promo
          </h2>
          <p className="mx-auto max-w-md text-sm text-[var(--color-text-secondary)]">
            Tambahkan kode voucher pertama jika Patawi ingin menjalankan promo
            pelanggan atau kampanye khusus.
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {vouchers.map((voucher) => {
            const isBusy = busyCode === voucher.code;
            return (
              <article
                key={voucher.code}
                className={`ptw-admin-card ptw-admin-card-interactive flex flex-col gap-4 rounded-[var(--ptw-radius-lg)] border-l-[4px] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${
                  voucher.isActive
                    ? 'border-l-[var(--color-success)]'
                    : 'border-l-[var(--color-border-strong)] opacity-85'
                }`}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-oat)] px-2.5 py-0.5 font-mono text-base font-bold text-[var(--color-text-primary)] ring-1 ring-inset ring-[var(--color-border-strong)]">
                      {voucher.code}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                        voucher.isActive
                          ? 'bg-[var(--color-success-bg)] text-[var(--color-success)] ring-[var(--color-success)]/25'
                          : 'bg-[var(--color-bg-oat)] text-[var(--color-text-muted)] ring-[var(--color-border-strong)]'
                      }`}
                    >
                      {voucher.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                    <span className="rounded-[var(--ptw-radius-sm)] bg-[#FDF0E3] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#7D380C] ring-1 ring-inset ring-[var(--color-text-accent)]/25">
                      {voucher.discountType === 'percent' && voucher.percentValue
                        ? `Diskon ${voucher.percentValue}%`
                        : `Potongan ${formatRupiah(voucher.discountAmount)}`}
                    </span>
                  </div>

                  {voucher.description && (
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {voucher.description}
                    </p>
                  )}

                  <p className="text-xs tabular-nums text-[var(--color-text-muted)]">
                    Min. belanja {formatRupiah(voucher.minSpend)} · Terpakai{' '}
                    {voucher.usedCount}
                    {voucher.maxUses !== null ? ` / ${voucher.maxUses}` : ''}
                    {voucher.expiresAt
                      ? ` · s.d. ${new Intl.DateTimeFormat('id-ID', {
                          timeZone: 'Asia/Jakarta',
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        }).format(new Date(voucher.expiresAt))}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={(event) =>
                      setFormState({
                        form: voucherToForm(voucher),
                        isEditing: true,
                        triggerElement: event.currentTarget,
                      })
                    }
                    className="ptw-btn-surface min-h-[44px] rounded-[var(--ptw-radius-md)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Ubah
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleActive(voucher)}
                    className="ptw-btn-surface inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    {voucher.isActive ? (
                      <ToggleRight size={18} aria-hidden="true" className="text-[var(--color-success)]" />
                    ) : (
                      <ToggleLeft size={18} aria-hidden="true" className="text-[var(--color-text-muted)]" />
                    )}
                    <span>{voucher.isActive ? 'Nonaktifkan' : 'Aktifkan'}</span>
                  </button>

                  {voucher.isActive && (
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={`Nonaktifkan permanen voucher ${voucher.code}`}
                      onClick={(event) =>
                        setDisableTarget({
                          voucher,
                          triggerElement: event.currentTarget,
                        })
                      }
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/35 text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)]"
                    >
                      <Prohibit size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {formState && (
        <VoucherFormDialog
          initialForm={formState.form}
          isEditing={formState.isEditing}
          triggerElement={formState.triggerElement}
          onClose={() => setFormState(null)}
          onSaved={(saved) => {
            setVouchers((prev) => {
              const exists = prev.some((item) => item.code === saved.code);
              return exists
                ? prev.map((item) => (item.code === saved.code ? saved : item))
                : [saved, ...prev];
            });
            setFormState(null);
          }}
        />
      )}

      {disableTarget && (
        <DisableConfirmDialog
          voucher={disableTarget.voucher}
          triggerElement={disableTarget.triggerElement}
          isBusy={busyCode === disableTarget.voucher.code}
          onCancel={() => setDisableTarget(null)}
          onConfirm={() => void handleConfirmDisable()}
        />
      )}
    </div>
  );
}
