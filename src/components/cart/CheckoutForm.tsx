'use client';

import { ArrowClockwise, WarningCircle } from '@phosphor-icons/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { STORE_ADDRESS } from '@/lib/config/brand';
import { useCart } from '@/components/cart/CartProvider';
import { ShippingQuoteSummary } from '@/components/cart/ShippingQuoteSummary';
import { MemberBanner } from '@/components/catalog/MemberBanner';
import { StoreStatusBanner } from '@/components/catalog/StoreStatusBanner';
import { useStoreStatus } from '@/components/layout/StoreStatusContext';
import { formatRupiah } from '@/lib/format';
import type { PlaceOrderResult } from '@/lib/services/checkout';
import type {
  CheckoutInput,
  PaymentConfigDto,
  PaymentMode,
  ProductDto,
  ShippingConfigDto,
  ShippingMethod,
  ShippingQuoteResult,
  StoreStatusDto,
} from '@/lib/types/domain';
import { normalizeWhatsappNumber } from '@/lib/validators/common';

export interface CheckoutFormProps {
  initialStoreStatus: StoreStatusDto | null;
  shippingConfig: ShippingConfigDto | null;
  paymentConfig: PaymentConfigDto;
  initialProfile?: {
    fullName: string;
    phoneWa: string | null;
    isMemberActive: boolean;
  } | null;
  initialCatalogProducts?: ProductDto[];
  turnstileEnabled?: boolean;
  turnstileSiteKey?: string;
  configError?: string | null;
  onExternalRedirect?: (url: string) => void;
}

interface ErrorSummaryItem {
  fieldId: string;
  message: string;
}

interface FieldErrors {
  customerName?: string;
  customerWa?: string;
  shippingAddress?: string;
  turnstile?: string;
}

interface TurnstileWindow extends Window {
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
    reset?: (widgetId?: string) => void;
    remove?: (widgetId: string) => void;
  };
}

const DEFAULT_SHIPPING_LABELS: Record<ShippingMethod, string> = {
  self_pickup: 'Self Pick-up di Roastery',
  in_house: 'Kurir In-House Purwokerto',
  expedition: 'Ekspedisi (JNE / J&T / SiCepat)',
};

const DEFAULT_PICKUP_ADDRESS = STORE_ADDRESS;

function tryNormalizeWa(raw: string): string | null {
  try {
    return normalizeWhatsappNumber(raw);
  } catch {
    return null;
  }
}

function generateIdempotencyKey(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `ptw-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function formatAreaLabel(areaKey: string): string {
  return areaKey
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function resolveInitialMethod(
  shippingConfig: ShippingConfigDto | null,
): ShippingMethod {
  if (!shippingConfig) return 'self_pickup';
  const order: ShippingMethod[] = ['self_pickup', 'in_house', 'expedition'];
  return (
    order.find((method) => shippingConfig.methods[method]?.enabled) ??
    'self_pickup'
  );
}

function isExternalPaymentRedirect(
  paymentUrl: string | null | undefined,
  paymentProvider: string | null | undefined,
): boolean {
  if (!paymentUrl) return false;
  try {
    const parsed = new URL(paymentUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (
      paymentProvider === 'midtrans' ||
      paymentProvider === 'midtrans_sandbox'
    ) {
      return true;
    }
    return !parsed.pathname.startsWith('/orders/');
  } catch {
    return false;
  }
}

export function CheckoutForm({
  initialStoreStatus,
  shippingConfig,
  paymentConfig,
  initialProfile = null,
  initialCatalogProducts,
  turnstileEnabled = false,
  turnstileSiteKey = '',
  configError = null,
  onExternalRedirect,
}: CheckoutFormProps) {
  const router = useRouter();
  const {
    items,
    isHydrated,
    isMemberActive,
    setIsMemberActive,
    subtotalRegular,
    activeSubtotal,
    syncCatalog,
    clearCart,
  } = useCart();
  const { storeStatus, setStoreStatus } = useStoreStatus();

  const [customerName, setCustomerName] = useState<string>(
    () => initialProfile?.fullName ?? '',
  );
  const [customerWa, setCustomerWa] = useState<string>(
    () => initialProfile?.phoneWa ?? '',
  );
  const [normalizedWaPreview, setNormalizedWaPreview] = useState<string | null>(
    () =>
      initialProfile?.phoneWa
        ? tryNormalizeWa(initialProfile.phoneWa)
        : null,
  );
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>(() =>
    resolveInitialMethod(shippingConfig),
  );
  const [shippingAreaCode, setShippingAreaCode] = useState<string>('');
  const [shippingAddress, setShippingAddress] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('online');
  const [note, setNote] = useState<string>('');
  const [turnstileToken, setTurnstileToken] = useState<string>('');

  const cartItemsFingerprint = useMemo(
    () =>
      JSON.stringify(
        items.map((item) => ({
          variantId: item.variantId,
          grindProfile: item.grindProfile,
          qty: item.qty,
        })),
      ),
    [items],
  );

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [errorSummary, setErrorSummary] = useState<ErrorSummaryItem[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingOrderFallbackState, setPendingOrderFallbackState] = useState<{
    orderId: string;
    token: string;
    cartFingerprint: string;
  } | null>(null);
  const pendingOrderFallback =
    pendingOrderFallbackState &&
    pendingOrderFallbackState.cartFingerprint === cartItemsFingerprint
      ? {
          orderId: pendingOrderFallbackState.orderId,
          token: pendingOrderFallbackState.token,
        }
      : null;
  const [alertFocusTick, setAlertFocusTick] = useState(0);

  const [quote, setQuote] = useState<ShippingQuoteResult | null>(null);
  const [isLoadingQuote, setIsLoadingQuote] = useState<boolean>(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteRetryCounter, setQuoteRetryCounter] = useState(0);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const errorSummaryRef = useRef<HTMLDivElement | null>(null);
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const waTouchedRef = useRef(false);
  const submittingRef = useRef(false);
  const idempotencyStateRef = useRef<{
    fingerprint: string;
    key: string;
  } | null>(null);

  useEffect(() => {
    if (initialStoreStatus) {
      setStoreStatus(initialStoreStatus);
    }
    if (initialProfile) {
      setIsMemberActive(initialProfile.isMemberActive);
    }
    if (initialCatalogProducts) {
      syncCatalog(initialCatalogProducts);
    }
  }, [
    initialCatalogProducts,
    initialProfile,
    initialStoreStatus,
    setIsMemberActive,
    setStoreStatus,
    syncCatalog,
  ]);

  useEffect(() => {
    if (alertFocusTick === 0) return;
    errorSummaryRef.current?.focus();
  }, [alertFocusTick]);

  useEffect(() => {
    if (
      !turnstileEnabled ||
      !turnstileSiteKey.trim() ||
      !isHydrated ||
      items.length === 0
    ) {
      return;
    }

    let cancelled = false;
    let widgetId: string | undefined;
    const container = turnstileContainerRef.current;
    if (!container) return;

    const renderWidget = () => {
      if (cancelled || !container) return;
      const win = window as TurnstileWindow;
      if (!win.turnstile) return;
      const renderedId = win.turnstile.render(container, {
        sitekey: turnstileSiteKey,
        callback: (token) => {
          setTurnstileToken(token);
          setFieldErrors((prev) => ({ ...prev, turnstile: undefined }));
        },
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      });
      widgetId = renderedId;
      turnstileWidgetIdRef.current = renderedId;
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
    };
  }, [turnstileEnabled, turnstileSiteKey, isHydrated, items.length]);

  const quoteItems = useMemo(
    () => items.map((item) => ({ variantId: item.variantId, qty: item.qty })),
    [items],
  );
  const quoteItemsKey = JSON.stringify(quoteItems);

  useEffect(() => {
    if (!isHydrated || quoteItems.length === 0) {
      setQuote(null);
      setQuoteError(null);
      setIsLoadingQuote(false);
      return;
    }

    const controller = new AbortController();
    let active = true;

    const fetchQuote = async () => {
      setIsLoadingQuote(true);
      setQuoteError(null);
      try {
        const response = await fetch('/api/shipping/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: JSON.parse(quoteItemsKey) as Array<{
              variantId: string;
              qty: number;
            }>,
            shippingMethod,
            shippingAreaCode,
          }),
          signal: controller.signal,
        });

        const payload = (await response.json()) as
          | ShippingQuoteResult
          | { error?: string };

        if (!response.ok) {
          throw new Error(
            (payload as { error?: string }).error ??
              'Gagal menghitung ongkos kirim.',
          );
        }

        if (active) {
          setQuote(payload as ShippingQuoteResult);
          setQuoteError(null);
        }
      } catch (err) {
        if (!active || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        setQuote(null);
        setQuoteError(
          err instanceof Error
            ? err.message
            : 'Gagal menghitung ongkos kirim.',
        );
      } finally {
        if (active) {
          setIsLoadingQuote(false);
        }
      }
    };

    void fetchQuote();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    isHydrated,
    quoteItems.length,
    quoteItemsKey,
    shippingMethod,
    shippingAreaCode,
    quoteRetryCounter,
  ]);

  const activeStoreStatus = initialStoreStatus ?? storeStatus;
  const activeMemberFlag =
    Boolean(initialProfile?.isMemberActive) || isMemberActive;
  const isClosed = activeStoreStatus?.is_open === false;

  const expeditionAreaEntries = useMemo(() => {
    const rates = shippingConfig?.methods.expedition?.area_rates_per_kg ?? {};
    return Object.entries(rates);
  }, [shippingConfig]);

  const inHouseAreas = useMemo(() => {
    return shippingConfig?.methods.in_house?.areas ?? [];
  }, [shippingConfig]);

  const allowCodOption =
    shippingMethod === 'self_pickup' && paymentConfig.allow_cod_pickup;

  const handleShippingMethodChange = (nextMethod: ShippingMethod) => {
    setShippingMethod(nextMethod);
    setShippingAreaCode('');
    if (nextMethod !== 'self_pickup' && paymentMode === 'cod_pickup') {
      setPaymentMode('online');
    }
    if (nextMethod === 'self_pickup') {
      setFieldErrors((prev) => ({ ...prev, shippingAddress: undefined }));
      setErrorSummary((prev) =>
        prev.filter((err) => err.fieldId !== 'shipping-address'),
      );
    }
  };

  const handleNameBlur = () => {
    const trimmed = customerName.trim();
    if (trimmed.length === 0 && !fieldErrors.customerName) return;
    if (trimmed.length < 2) {
      setFieldErrors((prev) => ({
        ...prev,
        customerName: 'Nama penerima minimal 2 karakter.',
      }));
    } else {
      setFieldErrors((prev) => ({ ...prev, customerName: undefined }));
    }
  };

  const handleWaBlur = () => {
    const trimmed = customerWa.trim();
    if (!trimmed) {
      setNormalizedWaPreview(null);
      if (waTouchedRef.current || fieldErrors.customerWa) {
        setFieldErrors((prev) => ({
          ...prev,
          customerWa: 'Nomor WhatsApp wajib diisi.',
        }));
      }
      return;
    }

    try {
      const normalized = normalizeWhatsappNumber(trimmed);
      setNormalizedWaPreview(normalized);
      setFieldErrors((prev) => ({ ...prev, customerWa: undefined }));
    } catch (err) {
      setNormalizedWaPreview(null);
      setFieldErrors((prev) => ({
        ...prev,
        customerWa:
          err instanceof Error
            ? err.message
            : 'Nomor WhatsApp tidak valid. Gunakan format 08... atau 628....',
      }));
    }
  };

  const handleAddressBlur = () => {
    if (shippingMethod === 'self_pickup') return;
    const trimmed = shippingAddress.trim();
    if (trimmed.length === 0 && !fieldErrors.shippingAddress) return;
    if (trimmed.length < 5) {
      setFieldErrors((prev) => ({
        ...prev,
        shippingAddress: 'Alamat pengiriman wajib diisi minimal 5 karakter.',
      }));
    } else {
      setFieldErrors((prev) => ({ ...prev, shippingAddress: undefined }));
    }
  };

  const validateBeforeSubmit = useCallback((): {
    valid: boolean;
    normalizedWa: string;
    errors: FieldErrors;
    summary: ErrorSummaryItem[];
  } => {
    const errors: FieldErrors = {};
    const summary: ErrorSummaryItem[] = [];

    const trimmedName = customerName.trim();
    if (!trimmedName) {
      errors.customerName = 'Nama lengkap penerima wajib diisi.';
      summary.push({
        fieldId: 'customer-name',
        message: errors.customerName,
      });
    } else if (trimmedName.length < 2) {
      errors.customerName = 'Nama penerima minimal 2 karakter.';
      summary.push({
        fieldId: 'customer-name',
        message: errors.customerName,
      });
    }

    let normalizedWa = '';
    const trimmedWa = customerWa.trim();
    if (!trimmedWa) {
      errors.customerWa = 'Nomor WhatsApp wajib diisi.';
      summary.push({
        fieldId: 'customer-wa',
        message: errors.customerWa,
      });
    } else {
      try {
        normalizedWa = normalizeWhatsappNumber(trimmedWa);
      } catch (err) {
        errors.customerWa =
          err instanceof Error
            ? err.message
            : 'Nomor WhatsApp tidak valid. Gunakan format 08... atau 628....';
        summary.push({
          fieldId: 'customer-wa',
          message: errors.customerWa,
        });
      }
    }

    if (
      shippingMethod !== 'self_pickup' &&
      shippingAddress.trim().length < 5
    ) {
      errors.shippingAddress =
        'Alamat pengiriman wajib diisi minimal 5 karakter.';
      summary.push({
        fieldId: 'shipping-address',
        message: errors.shippingAddress,
      });
    }

    if (turnstileEnabled && !turnstileSiteKey.trim()) {
      errors.turnstile =
        'Konfigurasi verifikasi keamanan (NEXT_PUBLIC_TURNSTILE_SITE_KEY) belum tersedia.';
      summary.push({
        fieldId: 'turnstile-section',
        message: errors.turnstile,
      });
    } else if (turnstileEnabled && !turnstileToken.trim()) {
      errors.turnstile = 'Selesaikan verifikasi keamanan Turnstile terlebih dahulu.';
      summary.push({
        fieldId: 'turnstile-section',
        message: errors.turnstile,
      });
    }

    return {
      valid: summary.length === 0,
      normalizedWa,
      errors,
      summary,
    };
  }, [
    customerName,
    customerWa,
    shippingAddress,
    shippingMethod,
    turnstileEnabled,
    turnstileSiteKey,
    turnstileToken,
  ]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || isClosed || items.length === 0) {
      return;
    }

    setSubmitError(null);

    const validation = validateBeforeSubmit();
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setErrorSummary(validation.summary);
      setNormalizedWaPreview(validation.normalizedWa || null);
      setAlertFocusTick((tick) => tick + 1);
      return;
    }

    setFieldErrors({});
    setErrorSummary([]);
    setNormalizedWaPreview(validation.normalizedWa);

    const effectivePaymentMode: PaymentMode =
      shippingMethod === 'self_pickup' && paymentConfig.allow_cod_pickup
        ? paymentMode
        : 'online';

    const payload: CheckoutInput = {
      customerName: customerName.trim(),
      customerWa: validation.normalizedWa,
      shippingMethod,
      shippingAddress:
        shippingMethod === 'self_pickup' ? '' : shippingAddress.trim(),
      shippingAreaCode:
        shippingMethod === 'self_pickup' ? '' : shippingAreaCode.trim(),
      paymentMode: effectivePaymentMode,
      note: note.trim(),
      turnstileToken: turnstileEnabled ? turnstileToken.trim() : '',
      items: items.map((item) => ({
        variantId: item.variantId,
        grindProfile: item.grindProfile,
        qty: item.qty,
      })),
    };

    // Exclude single-use turnstileToken from fingerprint so retries after widget reset keep the same key.
    const fingerprint = JSON.stringify({ ...payload, turnstileToken: '' });
    const idempotencyKey =
      idempotencyStateRef.current?.fingerprint === fingerprint
        ? idempotencyStateRef.current.key
        : generateIdempotencyKey();
    idempotencyStateRef.current = { fingerprint, key: idempotencyKey };

    submittingRef.current = true;
    setIsSubmitting(true);
    let hasCommittedOrderId = false;

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });

      const body = (await response.json().catch(() => ({}))) as Partial<PlaceOrderResult> & {
        error?: string;
        orderId?: string;
        token?: string | null;
      };

      if (!response.ok) {
        if (response.status === 502) {
          // Server cancelled the failed payment-init order and released its idempotency key.
          idempotencyStateRef.current = null;
          setPendingOrderFallbackState(null);
        } else if (body.orderId) {
          hasCommittedOrderId = true;
          if (body.token) {
            setPendingOrderFallbackState({
              orderId: body.orderId,
              token: body.token,
              cartFingerprint: cartItemsFingerprint,
            });
          } else if (
            pendingOrderFallback &&
            pendingOrderFallback.orderId !== body.orderId
          ) {
            setPendingOrderFallbackState(null);
          }
        }
        throw new Error(body.error ?? 'Gagal memproses pesanan.');
      }

      if (!body.orderId) {
        throw new Error('Respons pesanan dari server tidak lengkap.');
      }

      const reusedFallbackToken =
        !body.token && pendingOrderFallback?.orderId === body.orderId
          ? pendingOrderFallback.token
          : null;
      const resolvedToken = body.token || reusedFallbackToken;
      if (
        pendingOrderFallback &&
        pendingOrderFallback.orderId !== body.orderId
      ) {
        setPendingOrderFallbackState(null);
      }

      hasCommittedOrderId = true;
      clearCart();

      const paymentUrl = body.order?.paymentUrl;
      const paymentProvider = body.order?.paymentProvider;
      const hasInlineQr = Boolean(body.order?.qrString);

      // Avoid redirecting off-site to a raw Midtrans Core API QR PNG image; render it on /orders/[id].
      if (!hasInlineQr && isExternalPaymentRedirect(paymentUrl, paymentProvider)) {
        if (onExternalRedirect) {
          onExternalRedirect(paymentUrl!);
        } else {
          window.location.assign(paymentUrl!);
        }
        return;
      }

      if (resolvedToken) {
        router.push(
          `/orders/${encodeURIComponent(body.orderId)}?token=${encodeURIComponent(resolvedToken)}`,
        );
        return;
      }

      if (paymentUrl) {
        try {
          const parsedUrl = new URL(paymentUrl);
          if (
            parsedUrl.protocol === 'https:' ||
            parsedUrl.protocol === 'http:'
          ) {
            router.push(`${parsedUrl.pathname}${parsedUrl.search}`);
            return;
          }
        } catch {
          // Fall through to base order route when URL cannot be parsed.
        }
      }

      router.push(`/orders/${encodeURIComponent(body.orderId)}`);
    } catch (err) {
      submittingRef.current = false;
      setIsSubmitting(false);
      // Turnstile tokens are single-use; reset the widget after pre-commit failures so retries get a fresh token.
      if (turnstileEnabled && !hasCommittedOrderId) {
        setTurnstileToken('');
        const win = window as TurnstileWindow;
        if (turnstileWidgetIdRef.current && win.turnstile?.reset) {
          win.turnstile.reset(turnstileWidgetIdRef.current);
        }
      }
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim pesanan. Silakan coba lagi.',
      );
      setAlertFocusTick((tick) => tick + 1);
    }
  };

  const pickupAddressText =
    shippingConfig?.methods.self_pickup.address || DEFAULT_PICKUP_ADDRESS;

  return (
    <div>
      <StoreStatusBanner storeStatus={activeStoreStatus} />
      <MemberBanner isMemberActive={activeMemberFlag} />

      <div className="mx-auto max-w-5xl px-4 pt-5 sm:px-6 sm:pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--color-text-primary)] sm:text-3xl">
              Checkout Pesanan
            </h1>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Lengkapi data penerima dan pengiriman untuk membuat pesanan.
            </p>
          </div>
          <Link
            href="/cart"
            className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-3.5 text-sm font-medium text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
          >
            Kembali ke Keranjang
          </Link>
        </div>

        {configError && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-warning)]/40 bg-[var(--color-warning-bg)] px-4 py-3 text-sm text-[var(--color-warning)]"
          >
            <p>{configError}</p>
            <button
              type="button"
              onClick={() => router.refresh()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-canvas)]"
            >
              <ArrowClockwise size={14} aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
          </div>
        )}

        {!isHydrated ? (
          <div
            role="status"
            aria-label="Memuat halaman checkout"
            className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_0.8fr]"
          >
            <p className="sr-only">Memuat formulir checkout...</p>
            <div
              aria-hidden="true"
              className="h-96 rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-surface)]"
            />
            <div
              aria-hidden="true"
              className="h-64 rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-surface)]"
            />
          </div>
        ) : items.length === 0 ? (
          <section className="mt-6 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-6 text-center sm:p-10">
            <h2 className="font-display text-xl font-bold text-[var(--color-text-primary)]">
              Keranjang belanja masih kosong
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Tambahkan biji kopi ke keranjang sebelum mengisi formulir
              checkout.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
              >
                Jelajahi Katalog
              </Link>
              <Link
                href="/menu"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
              >
                Buka QR Menu Kedai
              </Link>
            </div>
          </section>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
            <form
              noValidate
              onSubmit={handleSubmit}
              className="space-y-6 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-6"
            >
              {(errorSummary.length > 0 || submitError) && (
                <div
                  ref={errorSummaryRef}
                  role="alert"
                  tabIndex={-1}
                  className="rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/45 bg-[var(--color-danger-bg)] p-4 text-sm text-[var(--color-danger)]"
                >
                  <div className="flex items-start gap-2.5">
                    <WarningCircle
                      size={20}
                      weight="bold"
                      aria-hidden="true"
                      className="mt-0.5 shrink-0"
                    />
                    <div className="min-w-0 space-y-2">
                      <p className="font-bold">
                        {errorSummary.length > 0
                          ? 'Periksa kembali data pesanan Anda'
                          : 'Pesanan belum dapat dibuat'}
                      </p>

                      {errorSummary.length > 0 && (
                        <ul className="list-disc space-y-1 pl-4">
                          {errorSummary.map((err) => (
                            <li key={err.fieldId}>
                              <a
                                href={`#${err.fieldId}`}
                                className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-2"
                              >
                                {err.message}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}

                      {submitError && <p>{submitError}</p>}

                      {pendingOrderFallback && (
                        <Link
                          href={`/orders/${encodeURIComponent(pendingOrderFallback.orderId)}?token=${encodeURIComponent(pendingOrderFallback.token)}`}
                          className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] underline underline-offset-2"
                        >
                          Lihat Status Pesanan
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="customer-name"
                    className="mb-1.5 block text-sm font-semibold text-[var(--color-text-primary)]"
                  >
                    Nama Lengkap <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="customer-name"
                    name="customerName"
                    type="text"
                    required
                    autoComplete="name"
                    value={customerName}
                    onChange={(event) => {
                      const next = event.target.value;
                      setCustomerName(next);
                      if (
                        fieldErrors.customerName &&
                        next.trim().length >= 2
                      ) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          customerName: undefined,
                        }));
                      }
                    }}
                    onBlur={handleNameBlur}
                    aria-invalid={fieldErrors.customerName ? 'true' : 'false'}
                    aria-describedby={
                      fieldErrors.customerName
                        ? 'customer-name-error'
                        : undefined
                    }
                    placeholder="Nama lengkap penerima"
                    className="min-h-[48px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 text-base text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
                  />
                  {fieldErrors.customerName && (
                    <p
                      id="customer-name-error"
                      className="mt-1.5 text-xs font-medium text-[var(--color-danger)]"
                    >
                      {fieldErrors.customerName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="customer-wa"
                    className="mb-1 block text-sm font-semibold text-[var(--color-text-primary)]"
                  >
                    Nomor WhatsApp <span aria-hidden="true">*</span>
                  </label>
                  <p
                    id="customer-wa-hint"
                    className="mb-1.5 text-xs text-[var(--color-text-secondary)]"
                  >
                    Gunakan awalan 08... atau 628... (9 hingga 15 digit setelah
                    62).
                  </p>
                  <input
                    id="customer-wa"
                    name="customerWa"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                    value={customerWa}
                    onChange={(event) => {
                      const next = event.target.value;
                      waTouchedRef.current = true;
                      setCustomerWa(next);
                      const normalized = tryNormalizeWa(next);
                      if (normalized) {
                        setNormalizedWaPreview(normalized);
                        if (fieldErrors.customerWa) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            customerWa: undefined,
                          }));
                        }
                      } else {
                        setNormalizedWaPreview(null);
                      }
                    }}
                    onBlur={handleWaBlur}
                    aria-invalid={fieldErrors.customerWa ? 'true' : 'false'}
                    aria-describedby={
                      fieldErrors.customerWa
                        ? 'customer-wa-hint customer-wa-error'
                        : 'customer-wa-hint'
                    }
                    placeholder="Contoh: 081234567890"
                    className="min-h-[48px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 text-base tabular-nums text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
                  />
                  {fieldErrors.customerWa ? (
                    <p
                      id="customer-wa-error"
                      className="mt-1.5 text-xs font-medium text-[var(--color-danger)]"
                    >
                      {fieldErrors.customerWa}
                    </p>
                  ) : normalizedWaPreview ? (
                    <p
                      role="status"
                      className="mt-1.5 text-xs font-medium tabular-nums text-[var(--color-success)]"
                    >
                      Nomor WhatsApp terformat: {normalizedWaPreview}
                    </p>
                  ) : null}
                </div>
              </div>

              <fieldset className="space-y-2.5 border-t border-[var(--color-border)] pt-4">
                <legend className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Metode Pengiriman
                </legend>
                <div className="space-y-2">
                  {(
                    ['self_pickup', 'in_house', 'expedition'] as ShippingMethod[]
                  ).map((method) => {
                    const methodCfg = shippingConfig?.methods[method];
                    const enabled = methodCfg ? methodCfg.enabled : true;
                    const label =
                      methodCfg?.label || DEFAULT_SHIPPING_LABELS[method];
                    const checked = shippingMethod === method;

                    let subLabel = '';
                    if (method === 'self_pickup') {
                      subLabel = `Gratis, ambil di ${pickupAddressText}`;
                    } else if (method === 'in_house') {
                      const fee = methodCfg && 'flat_fee' in methodCfg
                        ? methodCfg.flat_fee
                        : 10000;
                      subLabel = `Tarif flat ${formatRupiah(fee)} untuk area Purwokerto`;
                    } else {
                      const base = methodCfg && 'base_per_kg' in methodCfg
                        ? methodCfg.base_per_kg
                        : 12000;
                      subLabel = `Tarif mulai ${formatRupiah(base)} / kg`;
                    }

                    return (
                      <label
                        key={method}
                        className={`flex min-h-[48px] items-start gap-3 rounded-[var(--ptw-radius-md)] border p-3 transition-colors duration-150 ${
                          !enabled
                            ? 'cursor-not-allowed border-[var(--color-border)] bg-[var(--color-bg-canvas)]/60 opacity-55'
                            : checked
                              ? 'border-[var(--color-text-accent)] bg-[var(--color-bg-canvas)] ring-1 ring-[var(--color-text-accent)]'
                              : 'border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-canvas)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="shippingMethod"
                          value={method}
                          checked={checked}
                          disabled={!enabled}
                          onChange={() => handleShippingMethodChange(method)}
                          className="mt-1 h-4 w-4 accent-[var(--color-text-accent)]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-[var(--color-text-primary)]">
                            {label}
                          </span>
                          <span className="mt-0.5 block text-xs text-[var(--color-text-secondary)]">
                            {enabled ? subLabel : 'Sedang tidak tersedia'}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {shippingMethod === 'self_pickup' ? (
                <div className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    Lokasi Pengambilan:{' '}
                  </span>
                  {pickupAddressText}
                </div>
              ) : (
                <div className="space-y-4">
                  {shippingMethod === 'expedition' &&
                    expeditionAreaEntries.length > 0 && (
                      <div>
                        <label
                          htmlFor="shipping-area"
                          className="mb-1.5 block text-sm font-semibold text-[var(--color-text-primary)]"
                        >
                          Zona / Area Pengiriman
                        </label>
                        <select
                          id="shipping-area"
                          name="shippingAreaCode"
                          value={shippingAreaCode}
                          onChange={(event) =>
                            setShippingAreaCode(event.target.value)
                          }
                          className="min-h-[48px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3 text-base text-[var(--color-text-primary)]"
                        >
                          <option value="">
                            Tarif dasar ekspedisi (
                            {formatRupiah(
                              shippingConfig?.methods.expedition.base_per_kg ??
                                0,
                            )}
                            /kg)
                          </option>
                          {expeditionAreaEntries.map(([areaKey, rate]) => (
                            <option key={areaKey} value={areaKey}>
                              {formatAreaLabel(areaKey)} (
                              {formatRupiah(rate)}/kg)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                  {shippingMethod === 'in_house' &&
                    inHouseAreas.length > 0 && (
                      <div>
                        <label
                          htmlFor="shipping-area"
                          className="mb-1.5 block text-sm font-semibold text-[var(--color-text-primary)]"
                        >
                          Area / Kode Pos Purwokerto (Opsional)
                        </label>
                        <select
                          id="shipping-area"
                          name="shippingAreaCode"
                          value={shippingAreaCode}
                          onChange={(event) =>
                            setShippingAreaCode(event.target.value)
                          }
                          className="min-h-[48px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3 text-base text-[var(--color-text-primary)]"
                        >
                          <option value="">Area Purwokerto lainnya</option>
                          {inHouseAreas.map((area) => (
                            <option key={area} value={area}>
                              {formatAreaLabel(area)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                  <div>
                    <label
                      htmlFor="shipping-address"
                      className="mb-1.5 block text-sm font-semibold text-[var(--color-text-primary)]"
                    >
                      Alamat Pengiriman Lengkap <span aria-hidden="true">*</span>
                    </label>
                    <textarea
                      id="shipping-address"
                      name="shippingAddress"
                      rows={3}
                      required
                      autoComplete="street-address"
                      maxLength={500}
                      value={shippingAddress}
                      onChange={(event) => {
                        const next = event.target.value;
                        setShippingAddress(next);
                        if (
                          fieldErrors.shippingAddress &&
                          next.trim().length >= 5
                        ) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            shippingAddress: undefined,
                          }));
                        }
                      }}
                      onBlur={handleAddressBlur}
                      aria-invalid={
                        fieldErrors.shippingAddress ? 'true' : 'false'
                      }
                      aria-describedby={
                        fieldErrors.shippingAddress
                          ? 'shipping-address-error'
                          : undefined
                      }
                      placeholder="Jalan, nomor rumah, RT/RW, kelurahan, kecamatan, patokan"
                      className="min-h-[88px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2.5 text-base text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
                    />
                    {fieldErrors.shippingAddress && (
                      <p
                        id="shipping-address-error"
                        className="mt-1.5 text-xs font-medium text-[var(--color-danger)]"
                      >
                        {fieldErrors.shippingAddress}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <fieldset className="space-y-2.5 border-t border-[var(--color-border)] pt-4">
                <legend className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Metode Pembayaran
                </legend>
                <div className="space-y-2">
                  <label
                    className={`flex min-h-[48px] items-start gap-3 rounded-[var(--ptw-radius-md)] border p-3 transition-colors duration-150 ${
                      paymentMode === 'online'
                        ? 'border-[var(--color-text-accent)] bg-[var(--color-bg-canvas)] ring-1 ring-[var(--color-text-accent)]'
                        : 'border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-canvas)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMode"
                      value="online"
                      checked={paymentMode === 'online'}
                      onChange={() => setPaymentMode('online')}
                      className="mt-1 h-4 w-4 accent-[var(--color-text-accent)]"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-[var(--color-text-primary)]">
                        Pembayaran Online
                      </span>
                      <span className="mt-0.5 block text-xs text-[var(--color-text-secondary)]">
                        QRIS, Virtual Account, atau e-wallet sesuai batas waktu{' '}
                        {paymentConfig.payment_expiry_minutes} menit.
                      </span>
                    </span>
                  </label>

                  {allowCodOption && (
                    <label
                      className={`flex min-h-[48px] items-start gap-3 rounded-[var(--ptw-radius-md)] border p-3 transition-colors duration-150 ${
                        paymentMode === 'cod_pickup'
                          ? 'border-[var(--color-text-accent)] bg-[var(--color-bg-canvas)] ring-1 ring-[var(--color-text-accent)]'
                          : 'border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-canvas)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMode"
                        value="cod_pickup"
                        checked={paymentMode === 'cod_pickup'}
                        onChange={() => setPaymentMode('cod_pickup')}
                        className="mt-1 h-4 w-4 accent-[var(--color-text-accent)]"
                      />
                      <span>
                        <span className="block text-sm font-semibold text-[var(--color-text-primary)]">
                          Bayar di Kedai saat Ambil
                        </span>
                        <span className="mt-0.5 block text-xs text-[var(--color-text-secondary)]">
                          Lunasi langsung di kasir roastery saat pesanan siap
                          diambil.
                        </span>
                      </span>
                    </label>
                  )}
                </div>
              </fieldset>

              <div className="border-t border-[var(--color-border)] pt-4">
                <label
                  htmlFor="order-note"
                  className="mb-1.5 block text-sm font-semibold text-[var(--color-text-primary)]"
                >
                  Catatan Pesanan (Opsional)
                </label>
                <textarea
                  id="order-note"
                  name="note"
                  rows={2}
                  maxLength={500}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Contoh: giling untuk V60, ambil sore pukul 16.00"
                  className="min-h-[68px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2.5 text-base text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
                />
              </div>

              {turnstileEnabled && (
                <div
                  id="turnstile-section"
                  tabIndex={-1}
                  className="rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)] p-3.5"
                >
                  <p className="mb-2 text-xs font-semibold text-[var(--color-text-secondary)]">
                    Verifikasi Keamanan
                  </p>
                  {!turnstileSiteKey.trim() ? (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/35 bg-[var(--color-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--color-danger)]"
                    >
                      <WarningCircle
                        size={16}
                        weight="bold"
                        aria-hidden="true"
                        className="mt-0.5 shrink-0"
                      />
                      <p>
                        Konfigurasi verifikasi keamanan
                        (NEXT_PUBLIC_TURNSTILE_SITE_KEY) belum tersedia. Hubungi
                        admin toko sebelum melanjutkan checkout.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div
                        ref={turnstileContainerRef}
                        data-testid="turnstile-container"
                      />
                      {fieldErrors.turnstile && (
                        <p className="mt-1.5 text-xs font-medium text-[var(--color-danger)]">
                          {fieldErrors.turnstile}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || isClosed}
                aria-busy={isSubmitting ? 'true' : 'false'}
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-5 py-3 text-base font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
              >
                {isSubmitting
                  ? 'Membuat Pesanan...'
                  : isClosed
                    ? 'Toko Tutup Sementara'
                    : 'Buat Pesanan'}
              </button>
            </form>

            <ShippingQuoteSummary
              items={items}
              isMemberActive={activeMemberFlag}
              subtotalRegular={subtotalRegular}
              activeSubtotal={activeSubtotal}
              quote={quote}
              isLoadingQuote={isLoadingQuote}
              quoteError={quoteError}
              onRetryQuote={() => setQuoteRetryCounter((c) => c + 1)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
