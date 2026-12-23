'use client';

import { CheckCircle, FloppyDisk, WarningCircle } from '@phosphor-icons/react';
import { useState, type FormEvent } from 'react';
import { extractApiErrorMessage } from '@/components/admin/admin-labels';
import type {
  AdminSettingsResponse,
  PaymentConfigDto,
  ShippingConfigDto,
  StoreStatusDto,
} from '@/lib/types/domain';
import { STORE_ADDRESS } from '@/lib/config/brand';

export interface AdminSettingsClientProps {
  initialSettings: AdminSettingsResponse | null;
  initialError?: string | null;
}

export function AdminSettingsClient({
  initialSettings,
  initialError = null,
}: AdminSettingsClientProps) {
  const [isOpen, setIsOpen] = useState(
    initialSettings?.storeStatus.is_open ?? true,
  );
  const [closedMessage, setClosedMessage] = useState(
    initialSettings?.storeStatus.closed_message ??
      'Roastery sedang tutup sementara. Pesanan akan dibuka kembali.',
  );

  const [allowCodPickup, setAllowCodPickup] = useState(
    initialSettings?.paymentConfig.allow_cod_pickup ?? false,
  );
  const [expiryMinutes, setExpiryMinutes] = useState(
    String(initialSettings?.paymentConfig.payment_expiry_minutes ?? 30),
  );

  const [savedSettings, setSavedSettings] =
    useState<AdminSettingsResponse | null>(initialSettings);
  const existingShipping = savedSettings?.shippingConfig;
  const [originCity, setOriginCity] = useState(
    existingShipping?.origin_city ?? 'Purwokerto Utara, Banyumas',
  );
  const [pickupAddress, setPickupAddress] = useState(
    existingShipping?.methods.self_pickup.address ?? STORE_ADDRESS,
  );
  const [inHouseEnabled, setInHouseEnabled] = useState(
    existingShipping?.methods.in_house.enabled ?? true,
  );
  const [inHouseFee, setInHouseFee] = useState(
    String(existingShipping?.methods.in_house.flat_fee ?? 15000),
  );
  const [inHouseAreas, setInHouseAreas] = useState(
    (
      existingShipping?.methods.in_house.areas ?? [
        'purwokerto',
        'purwokerto utara',
        'purwokerto selatan',
        'purwokerto barat',
        'purwokerto timur',
        'sokaraja',
        'banyumas',
      ]
    ).join(', '),
  );

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedExpiry = Number(expiryMinutes);
    if (!Number.isInteger(parsedExpiry) || parsedExpiry < 5 || parsedExpiry > 1440) {
      setErrorMsg('Batas waktu pembayaran harus antara 5 hingga 1440 menit.');
      return;
    }

    const parsedInHouseFee = Number(inHouseFee);
    if (!Number.isInteger(parsedInHouseFee) || parsedInHouseFee < 0) {
      setErrorMsg('Tarif Kurir In-House harus berupa angka bulat >= 0.');
      return;
    }

    const areaList = inHouseAreas
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const storeStatus: StoreStatusDto = {
      is_open: isOpen,
      closed_message:
        closedMessage.trim() || 'Roastery sedang tutup sementara.',
    };

    const paymentConfig: PaymentConfigDto = {
      allow_cod_pickup: allowCodPickup,
      payment_expiry_minutes: parsedExpiry,
    };

    const shippingConfig: ShippingConfigDto = {
      origin_city: originCity.trim() || 'Purwokerto Utara, Banyumas',
      methods: {
        self_pickup: {
          enabled: true,
          label:
            existingShipping?.methods.self_pickup.label ??
            'Pick Up di Outlet (Purwokerto)',
          flat_fee: 0,
          address: pickupAddress.trim() || STORE_ADDRESS,
        },
        in_house: {
          enabled: inHouseEnabled,
          label:
            existingShipping?.methods.in_house.label ?? 'Kurir In-House Patawi',
          flat_fee: parsedInHouseFee,
          areas: areaList.length > 0 ? areaList : ['purwokerto'],
        },
        expedition: existingShipping?.methods.expedition
          ? {
              enabled: Boolean(existingShipping.methods.expedition.enabled),
              label: String(existingShipping.methods.expedition.label || 'Ekspedisi'),
              base_per_kg: Math.max(
                0,
                Math.round(Number(existingShipping.methods.expedition.base_per_kg ?? 22000)),
              ),
              area_rates_per_kg:
                existingShipping.methods.expedition.area_rates_per_kg ?? {
                  jateng: 22000,
                },
            }
          : {
              enabled: false,
              label: 'Ekspedisi',
              base_per_kg: 22000,
              area_rates_per_kg: { jateng: 22000 },
            },
      },
      couriers: {
        ...(existingShipping?.couriers ?? {}),
        gosend: {
          ...(existingShipping?.couriers?.gosend ?? {}),
          enabled: inHouseEnabled,
          label:
            existingShipping?.couriers?.gosend?.label ||
            'Kurir In-House (Area Purwokerto)',
          flat_fee: parsedInHouseFee,
          eta:
            existingShipping?.couriers?.gosend?.eta ||
            'Kilat 25-60 Menit (Area Purwokerto)',
        },
        jne_reg: existingShipping?.couriers?.jne_reg ?? {
          enabled: false,
          label: 'JNE Regular / SiCepat',
          flat_fee: 22000,
          eta: 'Estimasi 2-3 Hari',
        },
        jne_yes: existingShipping?.couriers?.jne_yes ?? {
          enabled: false,
          label: 'JNE YES (Next Day)',
          flat_fee: 35000,
          eta: 'Besok Sampai (Kota Besar)',
        },
        pickup: {
          ...(existingShipping?.couriers?.pickup ?? {}),
          enabled: true,
          label:
            existingShipping?.couriers?.pickup?.label ||
            'Pick Up di Outlet (Purwokerto)',
          flat_fee: 0,
          address: pickupAddress.trim() || STORE_ADDRESS,
          eta: existingShipping?.couriers?.pickup?.eta || 'Ambil di outlet',
        },
      },
    };

    setIsSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeStatus,
          paymentConfig,
          shippingConfig,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(
          extractApiErrorMessage(json, 'Gagal menyimpan pengaturan toko.'),
        );
        return;
      }
      setSavedSettings(json as AdminSettingsResponse);
      setSuccessMsg('Pengaturan toko berhasil disimpan.');
    } catch {
      setErrorMsg('Koneksi bermasalah saat menyimpan pengaturan.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-serif text-2xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-3xl">
          Pengaturan Toko
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Atur status operasional, batas waktu QRIS, alamat pickup, dan tarif Kurir In-House tanpa edit database manual.
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/35 bg-[var(--color-danger-bg)] px-4 py-3 text-sm text-[var(--color-danger)]"
        >
          <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[var(--ptw-radius-md)] border border-[var(--color-success)]/35 bg-[var(--color-success-bg)] px-4 py-3 text-sm text-[var(--color-success)]"
        >
          <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-5">
        <section className="ptw-admin-card rounded-[16px] p-5 space-y-4">
          <h2 className="font-sans text-base font-bold text-[var(--color-text-primary)]">
            Operasional &amp; Pembayaran
          </h2>

          <label className="flex min-h-[44px] items-center justify-between gap-4 cursor-pointer">
            <span className="text-sm font-medium text-[var(--color-text-primary)]">
              Toko Buka (terima pesanan baru)
            </span>
            <input
              type="checkbox"
              checked={isOpen}
              onChange={(e) => setIsOpen(e.target.checked)}
              className="h-5 w-5 accent-[var(--color-accent)]"
            />
          </label>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-closed-msg"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Pesan Saat Toko Tutup
            </label>
            <textarea
              id="settings-closed-msg"
              rows={2}
              value={closedMessage}
              onChange={(e) => setClosedMessage(e.target.value)}
              className="ptw-admin-input w-full rounded-[10px] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="settings-expiry"
                className="block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Batas Waktu Bayar QRIS (menit)
              </label>
              <input
                id="settings-expiry"
                type="number"
                min={5}
                max={1440}
                value={expiryMinutes}
                onChange={(e) => setExpiryMinutes(e.target.value)}
                className="ptw-admin-input min-h-[44px] w-full rounded-[10px] px-3 text-sm tabular-nums text-[var(--color-text-primary)]"
              />
            </div>

            <label className="flex min-h-[44px] items-start gap-3 self-end cursor-pointer">
              <input
                type="checkbox"
                checked={allowCodPickup}
                onChange={(e) => setAllowCodPickup(e.target.checked)}
                className="mt-0.5 h-5 w-5 accent-[var(--color-accent)]"
              />
              <span className="text-sm font-medium text-[var(--color-text-primary)]">
                Izinkan Bayar di Outlet (COD Pick-up)
                <span className="block text-xs font-normal text-[var(--color-text-muted)]">
                  Berlaku untuk pesanan Self Pick-up via API (checkout utama SPA memakai QRIS Dinamis).
                </span>
              </span>
            </label>
          </div>
        </section>

        <section className="ptw-admin-card rounded-[16px] p-5 space-y-4">
          <h2 className="font-sans text-base font-bold text-[var(--color-text-primary)]">
            Pengiriman &amp; Alamat Outlet
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="settings-origin"
                className="block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Kota Asal Pengiriman
              </label>
              <input
                id="settings-origin"
                type="text"
                value={originCity}
                onChange={(e) => setOriginCity(e.target.value)}
                className="ptw-admin-input min-h-[44px] w-full rounded-[10px] px-3 text-sm text-[var(--color-text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-inhouse-fee"
                className="block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Tarif Flat Kurir In-House (Rp)
              </label>
              <input
                id="settings-inhouse-fee"
                type="number"
                min={0}
                value={inHouseFee}
                onChange={(e) => setInHouseFee(e.target.value)}
                className="ptw-admin-input min-h-[44px] w-full rounded-[10px] px-3 text-sm tabular-nums text-[var(--color-text-primary)]"
              />
            </div>
          </div>

          <label className="flex min-h-[44px] items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={inHouseEnabled}
              onChange={(e) => setInHouseEnabled(e.target.checked)}
              className="h-5 w-5 accent-[var(--color-accent)]"
            />
            <span className="text-sm font-medium text-[var(--color-text-primary)]">
              Aktifkan Kurir In-House (Area Purwokerto)
            </span>
          </label>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-areas"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Area Terjangkau Kurir In-House (pisahkan dengan koma)
            </label>
            <input
              id="settings-areas"
              type="text"
              value={inHouseAreas}
              onChange={(e) => setInHouseAreas(e.target.value)}
              className="ptw-admin-input min-h-[44px] w-full rounded-[10px] px-3 text-sm text-[var(--color-text-primary)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-pickup-address"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Alamat Self Pick-up Outlet
            </label>
            <textarea
              id="settings-pickup-address"
              rows={2}
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              className="ptw-admin-input w-full rounded-[10px] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-3">
          {!savedSettings && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[46px] items-center justify-center rounded-[10px] border border-[var(--card-border)] bg-[var(--color-bg-surface)] px-5 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
            >
              Muat Ulang Halaman
            </button>
          )}
          <button
            type="submit"
            disabled={isSaving || !savedSettings}
            className="ptw-btn-press inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] bg-[var(--color-accent)] px-6 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-55"
          >
            <FloppyDisk size={18} weight="bold" aria-hidden="true" />
            <span>{isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
