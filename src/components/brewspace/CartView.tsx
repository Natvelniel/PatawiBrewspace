'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Trash,
  Minus,
  Plus,
  Tag,
  ArrowRight,
  ArrowLeft,
  Truck,
  Storefront,
  MapPin,
  ShoppingBag,
  Lightning,
  WarningCircle,
  Check,
  X,
  PencilSimple,
} from '@phosphor-icons/react';
import { STORE_ADDRESS } from '@/lib/config/brand';
import {
  useBrewSpace,
  type BrewCustomerInfo,
  type BrewOrderView,
} from '@/context/BrewSpaceProvider';
import type {
  CourierService,
  ShippingMethod,
  ShippingQuoteResult,
} from '@/lib/types/domain';
import { QRISPaymentModal } from './QRISPaymentModal';
import { OrderConfirmationModal } from './OrderConfirmationModal';

type TurnstileWindow = Window & {
  turnstile?: {
    render: (
      container: HTMLElement,
      options: {
        sitekey: string;
        callback: (token: string) => void;
        'expired-callback'?: () => void;
        'error-callback'?: () => void;
      },
    ) => string;
    reset?: (widgetId: string) => void;
    remove?: (widgetId: string) => void;
  };
};

const TURNSTILE_SITE_KEY = (
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''
).trim();

function makeIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `ptw-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function courierToShippingMethod(c: CourierService): ShippingMethod {
  if (c === 'pickup') return 'self_pickup';
  if (c === 'gosend') return 'in_house';
  return 'expedition';
}

const COURIER_OPTIONS: {
  id: CourierService;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
}[] = [
  {
    id: 'gosend',
    label: 'Kurir In-House (Area Purwokerto)',
    desc: 'Pengantaran cepat area Purwokerto & Sokaraja',
    icon: Lightning,
  },
  {
    id: 'pickup',
    label: 'Pick Up di Outlet Purwokerto Utara',
    desc: `Gratis ongkir · ${STORE_ADDRESS}`,
    icon: Storefront,
  },
];

export const CartView: React.FC<{ turnstileEnabled?: boolean }> = ({
  turnstileEnabled,
}) => {
  const isTurnstileActive =
    (turnstileEnabled ?? Boolean(TURNSTILE_SITE_KEY)) &&
    Boolean(TURNSTILE_SITE_KEY);
  const {
    cart,
    updateCartItemQty,
    removeFromCart,
    updateCartItemNotes,
    subtotal,
    discount,
    total,
    appliedVoucher,
    applyVoucher,
    removeVoucher,
    setActiveTab,
    showToast,
    currentUser,
    isLoggedIn,
    placeOrder,
    setShowAuthModal,
    checkoutDraft,
    setCheckoutDraft,
    resetCheckoutDraft,
    storeStatus,
    addresses,
    guestLastAddress,
    clearGuestLastAddress,
    createAddress,
    updateProfile,
  } = useBrewSpace();
  const isStoreClosed = storeStatus !== null && !storeStatus.is_open;
  const clearFieldError = (key: string) =>
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

  const checkoutStep: 1 | 2 = checkoutDraft.step === 'checkout' ? 2 : 1;
  const courierService: CourierService =
    checkoutDraft.courierService === 'pickup' ? 'pickup' : 'gosend';
  const deliveryType: 'delivery' | 'pickup' =
    courierService === 'pickup' ? 'pickup' : 'delivery';
  const isGuestCheckout = !isLoggedIn ? true : checkoutDraft.isGuest;

  const [voucherInput, setVoucherInput] = useState('');
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [quote, setQuote] = useState<ShippingQuoteResult | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileError, setTurnstileError] = useState<string | null>(null);
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(
    null,
  );
  const [pendingOrder, setPendingOrder] = useState<{
    order: BrewOrderView;
    token: string | null;
  } | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<BrewOrderView | null>(
    null,
  );
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [tempNote, setTempNote] = useState('');
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    null,
  );
  const [saveNewAddress, setSaveNewAddress] = useState(false);
  const [newAddressLabel, setNewAddressLabel] = useState('Rumah');
  const [savePhoneToProfile, setSavePhoneToProfile] = useState(true);
  const courierPrefilledRef = useRef(false);
  const addrPrefilledRef = useRef(false);
  const lastUserIdRef = useRef<string | null>(currentUser?.id ?? null);

  // Reset one-time prefill latches whenever the signed-in user changes.
  useEffect(() => {
    const nextUserId = currentUser?.id ?? null;
    if (lastUserIdRef.current !== nextUserId) {
      lastUserIdRef.current = nextUserId;
      courierPrefilledRef.current = false;
      addrPrefilledRef.current = false;
      setSelectedAddressId(null);
    }
  }, [currentUser?.id]);

  // Keep selectedAddressId in sync with draft address (e.g., after reorder).
  useEffect(() => {
    if (!isLoggedIn || addresses.length === 0 || selectedAddressId) return;
    const trimmedAddr = checkoutDraft.address.trim().toLowerCase();
    const trimmedCity = checkoutDraft.destCity.trim().toLowerCase();
    if (!trimmedAddr) return;
    const matched = addresses.find(
      (a) =>
        a.address.trim().toLowerCase() === trimmedAddr &&
        a.city.trim().toLowerCase() === trimmedCity,
    );
    if (matched) {
      const timer = window.setTimeout(() => {
        setSelectedAddressId(matched.id);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [
    isLoggedIn,
    addresses,
    selectedAddressId,
    checkoutDraft.address,
    checkoutDraft.destCity,
  ]);

  // Ensure logged-in user defaults to non-guest seamlessly.
  useEffect(() => {
    if (isLoggedIn && checkoutDraft.isGuest && !checkoutDraft.customerName) {
      setCheckoutDraft((prev) => ({ ...prev, isGuest: false }));
    }
  }, [isLoggedIn, checkoutDraft.isGuest, checkoutDraft.customerName, setCheckoutDraft]);

  // Auto-fill checkout once from default saved address (logged-in) or last guest address.
  useEffect(() => {
    if (checkoutStep !== 2) return;

    if (isLoggedIn && currentUser) {
      if (!courierPrefilledRef.current && currentUser.defaultCourier) {
        courierPrefilledRef.current = true;
        setCheckoutDraft((prev) => ({
          ...prev,
          courierService: currentUser.defaultCourier!,
        }));
      }

      if (!addrPrefilledRef.current && addresses.length > 0) {
        const defaultAddr =
          addresses.find((a) => a.isDefault) ?? addresses[0] ?? null;
        if (
          defaultAddr &&
          !checkoutDraft.address.trim() &&
          !checkoutDraft.destCity.trim()
        ) {
          const timer = window.setTimeout(() => {
            addrPrefilledRef.current = true;
            setSelectedAddressId(defaultAddr.id);
            setCheckoutDraft((prev) => ({
              ...prev,
              address: defaultAddr.address,
              destCity: defaultAddr.city,
              postalCode: defaultAddr.postalCode,
              note: defaultAddr.deliveryNote || prev.note,
              phone:
                prev.phone ||
                (defaultAddr.recipientWa.startsWith('628')
                  ? `0${defaultAddr.recipientWa.slice(2)}`
                  : defaultAddr.recipientWa),
            }));
          }, 0);
          return () => window.clearTimeout(timer);
        }
        addrPrefilledRef.current = true;
      }
      return;
    }

    if (!isLoggedIn && guestLastAddress && !addrPrefilledRef.current) {
      addrPrefilledRef.current = true;
      const shouldFill =
        !checkoutDraft.customerName.trim() &&
        !checkoutDraft.phone.trim() &&
        !checkoutDraft.address.trim();
      if (shouldFill) {
        setCheckoutDraft((prev) => ({
          ...prev,
          customerName: guestLastAddress.customerName || prev.customerName,
          email: guestLastAddress.email || prev.email,
          phone: guestLastAddress.phone || prev.phone,
          address: guestLastAddress.address || prev.address,
          destCity: guestLastAddress.destCity || prev.destCity,
          postalCode: guestLastAddress.postalCode || prev.postalCode,
          courierService: guestLastAddress.courierService || prev.courierService,
        }));
      }
    }
  }, [
    checkoutStep,
    isLoggedIn,
    currentUser,
    addresses,
    guestLastAddress,
    checkoutDraft.address,
    checkoutDraft.destCity,
    checkoutDraft.customerName,
    checkoutDraft.phone,
    setCheckoutDraft,
  ]);

  // Live server-side shipping quote via POST /api/shipping/quote
  const quotePayloadKey = useMemo(
    () =>
      JSON.stringify({
        items: cart.map((i) => ({ variantId: i.variantId, qty: i.quantity })),
        shippingMethod: courierToShippingMethod(courierService),
        shippingAreaCode: checkoutDraft.destCity.trim().toLowerCase(),
        courierService,
      }),
    [cart, courierService, checkoutDraft.destCity],
  );

  useEffect(() => {
    if (
      cart.length === 0 ||
      (deliveryType === 'delivery' && checkoutDraft.destCity.trim().length < 3)
    ) {
      const clearTimer = window.setTimeout(() => {
        setQuote(null);
        setQuoteError(null);
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setQuoteLoading(true);
      setQuoteError(null);
      try {
        const res = await fetch('/api/shipping/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: quotePayloadKey,
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as
          | ShippingQuoteResult
          | { error?: string };
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setQuote(null);
          setQuoteError(
            'error' in data && data.error
              ? data.error
              : 'Ongkos kirim belum dapat dihitung.',
          );
          return;
        }
        setQuote(data as ShippingQuoteResult);
      } catch (err) {
        if (!controller.signal.aborted && (err as Error).name !== 'AbortError') {
          setQuoteError('Gagal memuat estimasi ongkir. Periksa koneksi Anda.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setQuoteLoading(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [cart.length, quotePayloadKey, deliveryType, checkoutDraft.destCity]);

  const shippingFee = deliveryType === 'pickup' ? 0 : (quote?.shippingCost ?? 0);
  const grandTotal = total + shippingFee;

  const cartFingerprint = useMemo(
    () =>
      JSON.stringify({
        items: cart.map((i) => ({
          variantId: i.variantId,
          grind: i.grind,
          qty: i.quantity,
        })),
        deliveryType,
        courierService,
        address:
          deliveryType === 'pickup' ? 'pickup' : checkoutDraft.address.trim(),
        voucher: appliedVoucher?.code || '',
      }),
    [
      cart,
      deliveryType,
      courierService,
      checkoutDraft.address,
      appliedVoucher?.code,
    ],
  );

  useEffect(() => {
    if (
      checkoutStep !== 2 ||
      !isTurnstileActive ||
      typeof window === 'undefined' ||
      cart.length === 0
    ) {
      return;
    }

    let cancelled = false;
    let widgetId: string | null = null;
    const container = turnstileContainerRef.current;
    if (!container) return;

    const renderWidget = () => {
      if (cancelled) return;
      const win = window as TurnstileWindow;
      if (!win.turnstile || turnstileWidgetIdRef.current) return;
      widgetId = win.turnstile.render(container, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token: string) => {
          setTurnstileToken(token);
          setTurnstileError(null);
        },
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => {
          setTurnstileToken('');
          setTurnstileError(
            'Verifikasi keamanan gagal dimuat. Muat ulang halaman untuk mencoba lagi.',
          );
        },
      });
      turnstileWidgetIdRef.current = widgetId;
    };

    const win = window as TurnstileWindow;
    if (win.turnstile) {
      renderWidget();
    } else {
      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[data-turnstile-script="true"]',
      );
      if (existingScript) {
        existingScript.addEventListener('load', renderWidget, { once: true });
      } else {
        const script = document.createElement('script');
        script.src =
          'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.dataset.turnstileScript = 'true';
        script.addEventListener('load', renderWidget, { once: true });
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      const w = window as TurnstileWindow;
      const idToRemove = widgetId ?? turnstileWidgetIdRef.current;
      if (idToRemove && w.turnstile?.remove) {
        w.turnstile.remove(idToRemove);
      }
      turnstileWidgetIdRef.current = null;
      setTurnstileToken('');
    };
  }, [checkoutStep, cart.length, isTurnstileActive]);

  const selectedSavedAddress =
    isLoggedIn && selectedAddressId
      ? (addresses.find((a) => a.id === selectedAddressId) ?? null)
      : null;

  const resolvedCustomerInfo: BrewCustomerInfo =
    isGuestCheckout || !currentUser
      ? {
          name: checkoutDraft.customerName.trim(),
          email: checkoutDraft.email.trim(),
          phone: checkoutDraft.phone.trim(),
          isGuest: true,
          destinationCity: checkoutDraft.destCity.trim(),
          postalCode: checkoutDraft.postalCode.trim(),
        }
      : {
          name:
            selectedSavedAddress && deliveryType === 'delivery'
              ? selectedSavedAddress.recipientName
              : currentUser.fullName || currentUser.email.split('@')[0],
          email: currentUser.email,
          phone:
            selectedSavedAddress && deliveryType === 'delivery'
              ? selectedSavedAddress.recipientWa
              : currentUser.phoneWa || checkoutDraft.phone.trim(),
          isGuest: false,
          destinationCity: checkoutDraft.destCity.trim(),
          postalCode: checkoutDraft.postalCode.trim(),
        };

  const handleApplyVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoucherError(null);
    const res = await applyVoucher(voucherInput);
    if (!res.success) {
      setVoucherError(res.message);
      return;
    }
    setVoucherInput('');
    showToast(res.message);
  };

  const handleProceedToQris = async () => {
    if (isStoreClosed) {
      setFieldErrors({
        submit:
          storeStatus?.closed_message ||
          'Toko sedang tutup sementara. Pesanan belum dapat diproses.',
      });
      setTimeout(() => errorSummaryRef.current?.focus(), 0);
      return;
    }
    const errors: Record<string, string> = {};
    if (!resolvedCustomerInfo.name || resolvedCustomerInfo.name.length < 2) {
      errors.name = 'Nama lengkap pemesan minimal 2 karakter.';
    }
    const phoneDigits = resolvedCustomerInfo.phone.replace(/[^\d+]/g, '');
    if (!/^(?:\+?62|0)8\d{8,14}$/.test(phoneDigits)) {
      errors.phone =
        'Nomor WhatsApp tidak valid. Gunakan format 08... atau 628...';
    }
    if (
      resolvedCustomerInfo.email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedCustomerInfo.email)
    ) {
      errors.email = 'Format email tidak valid.';
    }
    if (deliveryType === 'delivery' && checkoutDraft.address.trim().length < 5) {
      errors.address = 'Alamat lengkap pengantaran minimal 5 karakter.';
    }
    if (deliveryType === 'delivery' && checkoutDraft.destCity.trim().length < 3) {
      errors.destCity =
        'Kota / Kecamatan pengantaran wajib diisi (minimal 3 karakter).';
    }
    if (deliveryType === 'delivery' && (quoteError || !quote)) {
      errors.submit =
        quoteError ||
        'Ongkos kirim belum tersedia. Periksa area pengiriman atau pilih Self Pick-up.';
    }
    if (isTurnstileActive && !turnstileToken.trim()) {
      errors.turnstile =
        'Selesaikan verifikasi keamanan Turnstile terlebih dahulu.';
      setTurnstileError(errors.turnstile);
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setTimeout(() => errorSummaryRef.current?.focus(), 0);
      return;
    }

    setFieldErrors({});
    if (
      !idempotencyRef.current ||
      idempotencyRef.current.fingerprint !== cartFingerprint
    ) {
      idempotencyRef.current = {
        fingerprint: cartFingerprint,
        key: makeIdempotencyKey(),
      };
    }

    setIsSubmittingOrder(true);
    try {
      const created = await placeOrder({
        type: deliveryType,
        address: checkoutDraft.address.trim(),
        customerInfo: resolvedCustomerInfo,
        courierService,
        deliveryNote: deliveryType === 'delivery' ? checkoutDraft.note.trim() : '',
        ...(isTurnstileActive
          ? { turnstileToken: turnstileToken.trim() }
          : {}),
        idempotencyKey: idempotencyRef.current.key,
      });
      idempotencyRef.current = null;
      setTurnstileToken('');

      // Persist optional phone/address improvements without blocking order confirmation.
      if (isLoggedIn && currentUser) {
        if (!currentUser.phoneWa && savePhoneToProfile && checkoutDraft.phone.trim()) {
          void updateProfile({ phoneWa: checkoutDraft.phone.trim() });
        }
        if (
          deliveryType === 'delivery' &&
          !selectedAddressId &&
          saveNewAddress &&
          addresses.length < 5
        ) {
          void createAddress({
            label: newAddressLabel.trim() || 'Alamat Pengiriman',
            recipientName: resolvedCustomerInfo.name,
            recipientWa: resolvedCustomerInfo.phone,
            address: checkoutDraft.address.trim(),
            city: checkoutDraft.destCity.trim(),
            postalCode: checkoutDraft.postalCode.trim(),
            deliveryNote: checkoutDraft.note.trim(),
            isDefault: addresses.length === 0,
          });
        }
      }

      if (created.order.isPaymentVerified) {
        setConfirmedOrder(created.order);
      } else {
        setPendingOrder(created);
      }
    } catch (err) {
      // Clear idempotency key so retries after payment init / server failures start a fresh order.
      idempotencyRef.current = null;
      if (isTurnstileActive) {
        setTurnstileToken('');
        const win = window as TurnstileWindow;
        if (turnstileWidgetIdRef.current && win.turnstile?.reset) {
          win.turnstile.reset(turnstileWidgetIdRef.current);
        }
      }
      const message =
        err instanceof Error ? err.message : 'Gagal memproses pesanan.';
      setFieldErrors({ submit: message });
      setTimeout(() => errorSummaryRef.current?.focus(), 0);
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  if (cart.length === 0 && !pendingOrder) {
    return (
      <>
        {confirmedOrder && (
          <OrderConfirmationModal
            order={confirmedOrder}
            onTrack={() => {
              setConfirmedOrder(null);
              resetCheckoutDraft();
              setActiveTab('tracking');
            }}
            onHome={() => {
              setConfirmedOrder(null);
              resetCheckoutDraft();
              setActiveTab('home');
            }}
          />
        )}
        <div className="px-4 sm:px-6 py-16 flex flex-col items-center justify-center text-center font-sans">
          <div className="w-20 h-20 rounded-full bg-[var(--color-bg-oat)] flex items-center justify-center text-[var(--color-text-accent)] mb-5">
            <ShoppingBag className="w-9 h-9" aria-hidden="true" />
          </div>
          <h1 className="font-serif text-2xl font-bold text-[var(--color-text-primary)]">
            Keranjang Masih Kosong
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-2 max-w-sm leading-relaxed">
            Belum ada biji kopi pilihan di keranjang Anda. Jelajahi katalog
            Patawi untuk memilih berat dan profil gilingan.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className="mt-6 min-h-[48px] px-7 rounded-full ptw-btn-terracotta text-sm font-semibold"
          >
            Lihat Katalog Kopi
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-5 pb-8 space-y-5 font-sans">
      {/* Header + Step Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)]">
            {checkoutStep === 1 ? 'Keranjang Belanja' : 'Checkout & Pengiriman'}
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5 tabular-nums">
            Langkah {checkoutStep} dari 2 · {cart.reduce((s, i) => s + i.quantity, 0)}{' '}
            kemasan
          </p>
        </div>
        {checkoutStep === 2 && (
          <button
            type="button"
            onClick={() =>
              setCheckoutDraft((prev) => ({ ...prev, step: 'cart' }))
            }
            className="min-h-[44px] px-4 rounded-full ptw-btn-surface text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Kembali ke Keranjang</span>
          </button>
        )}
      </div>

      {checkoutStep === 1 ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Cart Item List */}
          <div className="lg:col-span-7 space-y-3">
            {cart.map((item) => (
              <article
                key={item.id}
                className="ptw-surface-card rounded-[20px] p-4 space-y-3"
              >
                <div className="flex gap-3.5">
                  <div className="w-20 h-20 aspect-square rounded-[12px] overflow-hidden bg-[var(--color-bg-soft)] shrink-0 ptw-img-frame">
                    <img
                      src={item.product.image}
                      alt={`Kemasan ${item.product.name}`}
                      width={80}
                      height={80}
                      onError={(e) => {
                        e.currentTarget.src = '/img/placeholder-bean.svg';
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="font-serif text-base font-bold text-[var(--color-text-primary)] leading-snug">
                          {item.product.name}
                        </h2>
                        <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                          {item.weight} · {item.grindLabel}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        aria-label={`Hapus ${item.product.name} dari keranjang`}
                        className="min-w-[44px] min-h-[44px] rounded-full hover:bg-[var(--color-danger-bg)] text-[var(--color-text-muted)] hover:text-[var(--color-danger)] flex items-center justify-center shrink-0 transition-colors"
                      >
                        <Trash className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center bg-[var(--color-bg-oat)] rounded-full p-0.5 border border-[var(--color-border)]">
                        <button
                          type="button"
                          onClick={() => updateCartItemQty(item.id, -1)}
                          aria-label={`Kurangi jumlah ${item.product.name}`}
                          className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--color-text-primary)] hover:bg-white transition-colors"
                        >
                          <Minus className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <span className="min-w-[28px] text-center text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartItemQty(item.id, 1)}
                          aria-label={`Tambah jumlah ${item.product.name}`}
                          className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--color-text-primary)] hover:bg-white transition-colors"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      <span className="text-base font-bold text-[var(--color-text-primary)] tabular-nums">
                        Rp {(item.price * item.quantity).toLocaleString('id-ID')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Note inline editor */}
                <div className="pt-2.5 border-t border-[var(--color-border)]">
                  {editingNoteId === item.id ? (
                    <div className="flex items-center gap-2">
                      <label htmlFor={`note-${item.id}`} className="sr-only">
                        Catatan untuk {item.product.name}
                      </label>
                      <input
                        id={`note-${item.id}`}
                        type="text"
                        value={tempNote}
                        onChange={(e) => setTempNote(e.target.value)}
                        placeholder="Catatan khusus item ini..."
                        className="flex-1 min-h-[44px] bg-white border border-[var(--color-border)] rounded-[10px] px-3 text-xs text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          updateCartItemNotes(item.id, tempNote.trim());
                          setEditingNoteId(null);
                        }}
                        aria-label="Simpan catatan"
                        className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)] flex items-center justify-center"
                      >
                        <Check className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingNoteId(null)}
                        aria-label="Batal ubah catatan"
                        className="min-w-[44px] min-h-[44px] rounded-full ptw-btn-surface flex items-center justify-center"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-[var(--color-text-secondary)] truncate">
                        {item.notes || 'Tanpa catatan tambahan'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(item.id);
                          setTempNote(item.notes || '');
                        }}
                        className="min-h-[36px] px-2.5 text-xs font-semibold text-[var(--color-text-accent)] hover:underline inline-flex items-center gap-1 shrink-0"
                      >
                        <PencilSimple className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Ubah Catatan</span>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>

          {/* Step 1 Summary Card */}
          <aside className="lg:col-span-5 ptw-surface-card rounded-[24px] p-5 space-y-4">
            <h2 className="font-serif text-lg font-bold text-[var(--color-text-primary)]">
              Ringkasan Belanja
            </h2>

            {/* Voucher Form */}
            <form onSubmit={handleApplyVoucher} className="space-y-2">
              <label
                htmlFor="cart-voucher-input"
                className="text-xs font-semibold text-[var(--color-text-primary)] flex items-center gap-1.5"
              >
                <Tag className="w-3.5 h-3.5 text-[var(--color-text-accent)]" aria-hidden="true" />
                <span>Kode Voucher</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="cart-voucher-input"
                  type="text"
                  value={voucherInput}
                  onChange={(e) => {
                    setVoucherInput(e.target.value.toUpperCase());
                    setVoucherError(null);
                  }}
                  placeholder="Masukkan kode voucher"
                  className="flex-1 min-h-[44px] bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 text-xs font-semibold uppercase text-[var(--color-text-primary)] placeholder:normal-case placeholder:font-normal placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-full ptw-btn-surface text-xs font-semibold shrink-0"
                >
                  Pakai
                </button>
              </div>
              {voucherError && (
                <p role="alert" className="text-xs text-[var(--color-danger)] font-medium">
                  {voucherError}
                </p>
              )}
              {appliedVoucher && (
                <div className="space-y-1">
                  <div
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-xs font-semibold ${
                      subtotal < appliedVoucher.minSpend
                        ? 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]'
                        : 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
                    }`}
                  >
                    <span>
                      {subtotal < appliedVoucher.minSpend
                        ? `Voucher ${appliedVoucher.code} butuh min. Rp ${appliedVoucher.minSpend.toLocaleString('id-ID')}`
                        : `Voucher ${appliedVoucher.code} aktif`}
                    </span>
                    <button
                      type="button"
                      onClick={removeVoucher}
                      className="underline underline-offset-2 min-h-[32px] px-1 shrink-0"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              )}
            </form>

            <dl className="space-y-2 pt-3 border-t border-[var(--color-border)] text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-[var(--color-text-secondary)]">Subtotal</dt>
                <dd className="font-semibold text-[var(--color-text-primary)] tabular-nums">
                  Rp {subtotal.toLocaleString('id-ID')}
                </dd>
              </div>
              {discount > 0 && (
                <div className="flex items-center justify-between text-[var(--color-success)]">
                  <dt>Diskon Voucher</dt>
                  <dd className="font-semibold tabular-nums">
                    - Rp {discount.toLocaleString('id-ID')}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between">
                <dt className="text-[var(--color-text-secondary)]">
                  Estimasi Ongkir
                </dt>
                <dd className="text-xs font-semibold text-[var(--color-text-muted)] tabular-nums">
                  {quoteLoading
                    ? 'Menghitung...'
                    : deliveryType === 'pickup'
                      ? 'Gratis (Pick Up)'
                      : quote
                        ? `Rp ${quote.shippingCost.toLocaleString('id-ID')}`
                        : 'Dihitung di Checkout'}
                </dd>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[var(--color-border)] text-base">
                <dt className="font-bold text-[var(--color-text-primary)]">
                  Total Sementara
                </dt>
                <dd className="font-bold text-[var(--color-text-primary)] tabular-nums">
                  Rp {grandTotal.toLocaleString('id-ID')}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              disabled={isStoreClosed}
              onClick={() => {
                setCheckoutDraft((prev) => ({ ...prev, step: 'checkout' }));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="w-full min-h-[48px] rounded-full ptw-btn-terracotta text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>{isStoreClosed ? 'Toko Sedang Tutup' : 'Lanjut ke Checkout'}</span>
              {!isStoreClosed && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
            </button>
          </aside>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Step 2 Form Column */}
          <div className="lg:col-span-7 space-y-5">
            {Object.values(fieldErrors).some(Boolean) && (
              <div
                ref={errorSummaryRef}
                role="alert"
                tabIndex={-1}
                className="rounded-[16px] bg-[var(--color-danger-bg)] border border-[var(--color-danger)]/40 p-4 space-y-1.5 text-sm text-[var(--color-danger)] focus:outline-2 focus:outline-[var(--color-danger)]"
              >
                <p className="font-bold flex items-center gap-2">
                  <WarningCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Mohon lengkapi data berikut sebelum melanjutkan:
                </p>
                <ul className="list-disc pl-6 text-xs space-y-0.5">
                  {Object.values(fieldErrors)
                    .filter(Boolean)
                    .map((msg, idx) => (
                      <li key={idx}>{msg}</li>
                    ))}
                </ul>
              </div>
            )}

            {/* Identity Section */}
            <section className="ptw-surface-card rounded-[24px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-lg font-bold text-[var(--color-text-primary)]">
                  Data Pemesan
                </h2>
                {!isLoggedIn && (
                  <button
                    type="button"
                    onClick={() => setShowAuthModal(true)}
                    className="min-h-[36px] text-xs font-semibold text-[var(--color-text-accent)] hover:underline underline-offset-4"
                  >
                    Punya akun? Masuk dulu
                  </button>
                )}
              </div>

              {isLoggedIn && currentUser && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-pressed={!isGuestCheckout}
                    onClick={() =>
                      setCheckoutDraft((prev) => ({ ...prev, isGuest: false }))
                    }
                    className={`min-h-[44px] flex-1 rounded-full text-xs font-semibold transition-colors ${
                      !isGuestCheckout
                        ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)]'
                        : 'ptw-btn-surface'
                    }`}
                  >
                    Akun ({currentUser.fullName || currentUser.email.split('@')[0]})
                  </button>
                  <button
                    type="button"
                    aria-pressed={isGuestCheckout}
                    onClick={() =>
                      setCheckoutDraft((prev) => ({ ...prev, isGuest: true }))
                    }
                    className={`min-h-[44px] flex-1 rounded-full text-xs font-semibold transition-colors ${
                      isGuestCheckout
                        ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)]'
                        : 'ptw-btn-surface'
                    }`}
                  >
                    Penerima Berbeda
                  </button>
                </div>
              )}

              {(isGuestCheckout || !currentUser) && (
                <div className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="checkout-name"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      Nama Lengkap Penerima *
                    </label>
                    <input
                      id="checkout-name"
                      type="text"
                      value={checkoutDraft.customerName}
                      onChange={(e) => {
                        setCheckoutDraft((prev) => ({
                          ...prev,
                          customerName: e.target.value,
                        }));
                        clearFieldError('name');
                      }}
                      placeholder="Nama sesuai penerima"
                      className="w-full min-h-[44px] bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]"
                    />
                    {fieldErrors.name && (
                      <p className="text-xs text-[var(--color-danger)] mt-1">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="checkout-phone"
                        className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                      >
                        Nomor WhatsApp Aktif *
                      </label>
                      <input
                        id="checkout-phone"
                        type="tel"
                        value={checkoutDraft.phone}
                        onChange={(e) => {
                          setCheckoutDraft((prev) => ({
                            ...prev,
                            phone: e.target.value,
                          }));
                          clearFieldError('phone');
                        }}
                        placeholder="Contoh: 081234567890"
                        className="w-full min-h-[44px] bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]"
                      />
                      {fieldErrors.phone && (
                        <p className="text-xs text-[var(--color-danger)] mt-1">
                          {fieldErrors.phone}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-email"
                        className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                      >
                        Email (Opsional untuk Invoice)
                      </label>
                      <input
                        id="checkout-email"
                        type="email"
                        value={checkoutDraft.email}
                        onChange={(e) => {
                          setCheckoutDraft((prev) => ({
                            ...prev,
                            email: e.target.value,
                          }));
                          clearFieldError('email');
                        }}
                        placeholder="nama@domain.com"
                        className="w-full min-h-[44px] bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]"
                      />
                      {fieldErrors.email && (
                        <p className="text-xs text-[var(--color-danger)] mt-1">
                          {fieldErrors.email}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {!isGuestCheckout &&
                currentUser &&
                !currentUser.phoneWa &&
                !(selectedSavedAddress && deliveryType === 'delivery') && (
                <div>
                  <label
                    htmlFor="checkout-member-phone"
                    className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                  >
                    Nomor WhatsApp Aktif *
                  </label>
                  <input
                    id="checkout-member-phone"
                    type="tel"
                    value={checkoutDraft.phone}
                    onChange={(e) => {
                      setCheckoutDraft((prev) => ({
                        ...prev,
                        phone: e.target.value,
                      }));
                      clearFieldError('phone');
                    }}
                    placeholder="Contoh: 081234567890"
                    className="w-full min-h-[44px] bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 text-sm text-[var(--color-text-primary)] tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]"
                  />
                  {fieldErrors.phone && (
                    <p className="text-xs text-[var(--color-danger)] mt-1">
                      {fieldErrors.phone}
                    </p>
                  )}
                  <label className="mt-2 inline-flex items-center gap-2 text-xs text-[var(--color-text-secondary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={savePhoneToProfile}
                      onChange={(e) => setSavePhoneToProfile(e.target.checked)}
                      className="w-4 h-4 accent-[var(--color-accent)] rounded"
                    />
                    <span>Simpan nomor WA ini ke profil saya</span>
                  </label>
                </div>
              )}
            </section>

            {/* Courier / Fulfillment Radio Fieldset */}
            <fieldset className="ptw-surface-card rounded-[24px] p-5 min-w-0">
              <legend className="sr-only">Metode Pengiriman</legend>
              <h2
                aria-hidden="true"
                className="font-serif text-lg font-bold text-[var(--color-text-primary)] flex items-center gap-2 mb-3.5"
              >
                <Truck
                  className="w-4 h-4 text-[var(--color-text-accent)]"
                  aria-hidden={true}
                />
                <span>Metode Pengiriman</span>
              </h2>
              <div className="space-y-2.5">
                {COURIER_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const checked = courierService === opt.id;
                  return (
                    <label
                      key={opt.id}
                      className={`flex items-start gap-3 p-3.5 rounded-[14px] border cursor-pointer transition-[background-color,border-color,box-shadow] duration-150 ${
                        checked
                          ? 'bg-[#FDF4EA] border-[var(--color-accent)] ring-1 ring-[var(--color-accent)] shadow-[0_6px_16px_-8px_rgba(158,75,20,0.36),0_1px_2px_rgba(22,12,7,0.08)]'
                          : 'bg-white border-[rgba(38,22,15,0.18)] shadow-[0_1px_2px_rgba(22,12,7,0.06)] hover:border-[rgba(158,75,20,0.45)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="courierService"
                        value={opt.id}
                        checked={checked}
                        onChange={() =>
                          setCheckoutDraft((prev) => ({
                            ...prev,
                            courierService: opt.id,
                          }))
                        }
                        className="mt-1 w-4 h-4 accent-[var(--color-accent)] shrink-0"
                      />
                      <div className="w-9 h-9 rounded-[8px] bg-[var(--color-bg-oat)] text-[var(--color-text-accent)] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" aria-hidden={true} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="block text-sm font-semibold text-[var(--color-text-primary)]">
                          {opt.label}
                        </span>
                        <span className="block text-xs text-[var(--color-text-secondary)] mt-0.5">
                          {opt.desc}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {/* Address Section */}
            {deliveryType === 'delivery' && (
              <section className="ptw-surface-card rounded-[24px] p-5 space-y-3.5">
                <h2 className="font-serif text-lg font-bold text-[var(--color-text-primary)] flex items-center gap-2">
                  <MapPin
                    className="w-4 h-4 text-[var(--color-text-accent)]"
                    aria-hidden="true"
                  />
                  <span>Alamat Pengantaran</span>
                </h2>

                {isLoggedIn && addresses.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-[var(--color-text-muted)]">
                      Pilih dari alamat tersimpan:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {addresses.map((addr) => {
                        const active = selectedAddressId === addr.id;
                        return (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => {
                              setSelectedAddressId(addr.id);
                              setSaveNewAddress(false);
                              setCheckoutDraft((prev) => ({
                                ...prev,
                                address: addr.address,
                                destCity: addr.city,
                                postalCode: addr.postalCode,
                                note: addr.deliveryNote || '',
                                ...(isGuestCheckout
                                  ? {
                                      customerName: addr.recipientName,
                                      phone: addr.recipientWa.startsWith('628')
                                        ? `0${addr.recipientWa.slice(2)}`
                                        : addr.recipientWa,
                                    }
                                  : {}),
                              }));
                              clearFieldError('address');
                              clearFieldError('destCity');
                            }}
                            className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                              active
                                ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)] border-[var(--color-bg-anchor)]'
                                : 'bg-white text-[var(--color-text-secondary)] border-[var(--color-border-strong)] hover:border-[var(--color-accent)]'
                            }`}
                          >
                            {addr.label}
                            {addr.isDefault ? ' (Utama)' : ''}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAddressId(null);
                          setCheckoutDraft((prev) => ({
                            ...prev,
                            address: '',
                            destCity: '',
                            postalCode: '',
                            note: '',
                          }));
                        }}
                        className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                          selectedAddressId === null
                            ? 'bg-[#FDF4EA] text-[var(--color-text-accent)] border-[var(--color-accent)]'
                            : 'bg-white text-[var(--color-text-secondary)] border-[var(--color-border-strong)] hover:border-[var(--color-accent)]'
                        }`}
                      >
                        + Alamat Baru
                      </button>
                    </div>
                  </div>
                )}

                {!isLoggedIn && guestLastAddress?.address && (
                  <div className="flex items-center justify-between gap-2 bg-[var(--color-bg-soft)] border border-[var(--color-border)] rounded-[12px] px-3 py-2 text-xs">
                    <span className="text-[var(--color-text-secondary)] truncate">
                      Alamat terakhir dari perangkat ini dimuat otomatis.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearGuestLastAddress();
                        setCheckoutDraft((prev) => ({
                          ...prev,
                          address: '',
                          destCity: '',
                          postalCode: '',
                          note: '',
                        }));
                      }}
                      className="font-semibold text-[var(--color-danger)] hover:underline shrink-0"
                    >
                      Hapus
                    </button>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="checkout-address"
                    className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                  >
                    Alamat Lengkap *
                  </label>
                  <textarea
                    id="checkout-address"
                    rows={3}
                    value={checkoutDraft.address}
                    onChange={(e) => {
                      setSelectedAddressId(null);
                      setCheckoutDraft((prev) => ({
                        ...prev,
                        address: e.target.value,
                        note: selectedAddressId ? '' : prev.note,
                      }));
                      clearFieldError('address');
                    }}
                    placeholder="Jalan, nomor rumah/kedai, RT/RW, patokan..."
                    className="w-full bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]"
                  />
                  {fieldErrors.address && (
                    <p className="text-xs text-[var(--color-danger)] mt-1">
                      {fieldErrors.address}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="checkout-city"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      Kota / Kecamatan *
                    </label>
                    <input
                      id="checkout-city"
                      type="text"
                      list="ptw-inhouse-areas"
                      value={checkoutDraft.destCity}
                      onChange={(e) => {
                        setSelectedAddressId(null);
                        setCheckoutDraft((prev) => ({
                          ...prev,
                          destCity: e.target.value,
                          note: selectedAddressId ? '' : prev.note,
                        }));
                        clearFieldError('destCity');
                      }}
                      placeholder="Pilih atau ketik: Purwokerto Utara"
                      className="w-full min-h-[44px] bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]"
                    />
                    <datalist id="ptw-inhouse-areas">
                      {[
                        'Purwokerto',
                        'Purwokerto Utara',
                        'Purwokerto Selatan',
                        'Purwokerto Barat',
                        'Purwokerto Timur',
                        'Sokaraja',
                        'Banyumas',
                      ].map((area) => (
                        <option key={area} value={area} />
                      ))}
                    </datalist>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {[
                        'Purwokerto Utara',
                        'Purwokerto Selatan',
                        'Purwokerto Barat',
                        'Purwokerto Timur',
                        'Sokaraja',
                        'Banyumas',
                      ].map((label) => {
                        const isSelected =
                          checkoutDraft.destCity.trim().toLowerCase() ===
                          label.toLowerCase();
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() => {
                              setSelectedAddressId(null);
                              setCheckoutDraft((prev) => ({
                                ...prev,
                                destCity: label,
                              }));
                              clearFieldError('destCity');
                            }}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                              isSelected
                                ? 'bg-[#FDF4EA] text-[var(--color-text-accent)] border-[var(--color-accent)]'
                                : 'bg-white text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--color-accent)]'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                    {fieldErrors.destCity && (
                      <p className="text-xs text-[var(--color-danger)] mt-1">
                        {fieldErrors.destCity}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-postal"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      Kode Pos (Opsional)
                    </label>
                    <input
                      id="checkout-postal"
                      type="text"
                      value={checkoutDraft.postalCode}
                      onChange={(e) => {
                        setSelectedAddressId(null);
                        setCheckoutDraft((prev) => ({
                          ...prev,
                          postalCode: e.target.value,
                          note: selectedAddressId ? '' : prev.note,
                        }));
                      }}
                      placeholder="Contoh: 53171"
                      className="w-full min-h-[44px] bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="checkout-note"
                    className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                  >
                    Catatan Kurir (Opsional)
                  </label>
                  <input
                    id="checkout-note"
                    type="text"
                    maxLength={200}
                    value={checkoutDraft.note}
                    onChange={(e) =>
                      setCheckoutDraft((prev) => ({
                        ...prev,
                        note: e.target.value,
                      }))
                    }
                    placeholder="Contoh: Titip satpam, gerbang hijau..."
                    className="w-full min-h-[44px] bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]"
                  />
                </div>

                {isLoggedIn && !selectedAddressId && addresses.length < 5 && (
                  <div className="pt-2 border-t border-[var(--color-border)] space-y-2">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={saveNewAddress}
                        onChange={(e) => setSaveNewAddress(e.target.checked)}
                        className="w-4 h-4 accent-[var(--color-accent)] rounded"
                      />
                      <span>Simpan alamat ini ke Buku Alamat</span>
                    </label>
                    {saveNewAddress && (
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="checkout-addr-label"
                          className="text-xs text-[var(--color-text-muted)] shrink-0"
                        >
                          Label:
                        </label>
                        <input
                          id="checkout-addr-label"
                          type="text"
                          value={newAddressLabel}
                          onChange={(e) => setNewAddressLabel(e.target.value)}
                          placeholder="Rumah / Kantor / Kedai"
                          maxLength={40}
                          className="flex-1 min-h-[38px] bg-white border border-[var(--color-border-strong)] rounded-[10px] px-3 text-xs text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                        />
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Step 2 Sticky Summary with Step 1 items visible */}
          <aside className="lg:col-span-5 ptw-surface-card rounded-[24px] p-5 space-y-4">
            <h2 className="font-serif text-lg font-bold text-[var(--color-text-primary)]">
              Ringkasan Pesanan ({cart.reduce((s, i) => s + i.quantity, 0)} item)
            </h2>

            <ul className="divide-y divide-[var(--color-border)] max-h-56 overflow-y-auto pr-1">
              {cart.map((item) => (
                <li
                  key={item.id}
                  className="py-2.5 flex items-start justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--color-text-primary)] truncate">
                      {item.quantity}× {item.product.name}
                    </p>
                    <p className="text-[var(--color-text-muted)]">
                      {item.weight} · {item.grindLabel}
                    </p>
                  </div>
                  <span className="font-semibold text-[var(--color-text-primary)] tabular-nums shrink-0">
                    Rp {(item.price * item.quantity).toLocaleString('id-ID')}
                  </span>
                </li>
              ))}
            </ul>

            <dl className="space-y-2 pt-3 border-t border-[var(--color-border)] text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-[var(--color-text-secondary)]">Subtotal</dt>
                <dd className="font-semibold text-[var(--color-text-primary)] tabular-nums">
                  Rp {subtotal.toLocaleString('id-ID')}
                </dd>
              </div>
              {discount > 0 && (
                <div className="flex items-center justify-between text-[var(--color-success)]">
                  <dt>Diskon Voucher</dt>
                  <dd className="font-semibold tabular-nums">
                    - Rp {discount.toLocaleString('id-ID')}
                  </dd>
                </div>
              )}
              <div className="flex items-start justify-between gap-2">
                <dt className="text-[var(--color-text-secondary)]">
                  Ongkos Kirim
                  {quote?.estimatedNote && deliveryType === 'delivery' && (
                    <span className="block text-xs text-[var(--color-text-muted)]">
                      {quote.estimatedNote}
                    </span>
                  )}
                </dt>
                <dd className="font-semibold text-[var(--color-text-primary)] tabular-nums shrink-0">
                  {deliveryType === 'pickup'
                    ? 'Rp 0'
                    : quoteLoading
                      ? 'Menghitung...'
                      : quoteError || !quote
                        ? 'Belum tersedia'
                        : `Rp ${shippingFee.toLocaleString('id-ID')}`}
                </dd>
              </div>
            </dl>

            {quoteError && deliveryType === 'delivery' && (
              <p role="alert" className="text-xs text-[var(--color-danger)] font-medium">
                {quoteError}
              </p>
            )}

            {isTurnstileActive && (
              <div className="space-y-1.5 pt-1">
                <div
                  ref={turnstileContainerRef}
                  data-testid="brewspace-turnstile-container"
                />
                {turnstileError && (
                  <p className="text-xs font-semibold text-[var(--color-danger)]">
                    {turnstileError}
                  </p>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-[var(--color-border)] space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                  Total Pembayaran
                </span>
                <span className="text-xl font-bold text-[var(--color-text-primary)] tabular-nums">
                  Rp {grandTotal.toLocaleString('id-ID')}
                </span>
              </div>

              <button
                type="button"
                disabled={
                  isStoreClosed ||
                  isSubmittingOrder ||
                  (deliveryType === 'delivery' && (quoteLoading || Boolean(quoteError) || !quote))
                }
                onClick={handleProceedToQris}
                className="w-full min-h-[48px] px-5 rounded-full ptw-btn-terracotta text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <span>
                  {isStoreClosed
                    ? 'Toko Sedang Tutup'
                    : isSubmittingOrder
                      ? 'Membuat Pembayaran...'
                      : 'Buat Pesanan & Bayar'}
                </span>
                {!isStoreClosed && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </aside>
        </div>
      )}

      {pendingOrder && (
        <QRISPaymentModal
          order={pendingOrder.order}
          accessToken={pendingOrder.token}
          onSuccess={(paidOrder) => {
            setPendingOrder(null);
            resetCheckoutDraft();
            setConfirmedOrder(paidOrder);
          }}
          onClose={() => {
            setPendingOrder(null);
            resetCheckoutDraft();
            showToast(
              'Pesanan menunggu pembayaran tersimpan di tab Pesanan Anda.',
            );
            setActiveTab('tracking');
          }}
        />
      )}

      {confirmedOrder && (
        <OrderConfirmationModal
          order={confirmedOrder}
          onTrack={() => {
            setConfirmedOrder(null);
            resetCheckoutDraft();
            setActiveTab('tracking');
          }}
          onHome={() => {
            setConfirmedOrder(null);
            resetCheckoutDraft();
            setActiveTab('home');
          }}
        />
      )}
    </div>
  );
};
