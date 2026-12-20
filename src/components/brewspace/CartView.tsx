'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Trash2,
  Minus,
  Plus,
  Sliders,
  Tag,
  ArrowRight,
  ArrowLeft,
  Truck,
  Store,
  MapPin,
  ShoppingBag,
  Package,
  Zap,
} from 'lucide-react';
import {
  useBrewSpace,
  type BrewCustomerInfo,
  type BrewOrderView,
} from '@/context/BrewSpaceProvider';
import type { CourierService } from '@/lib/types/domain';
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

export const CartView: React.FC = () => {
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
  } = useBrewSpace();

  const [checkoutStep, setCheckoutStep] = useState<1 | 2>(1);
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>(
    'delivery',
  );
  const [courierService, setCourierService] =
    useState<CourierService>('gosend');
  const [isGuestCheckout, setIsGuestCheckout] = useState(!isLoggedIn);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [destCity, setDestCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [address, setAddress] = useState('');
  const [voucherInput, setVoucherInput] = useState('');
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

  const shippingFee =
    deliveryType === 'pickup'
      ? 0
      : courierService === 'jne_yes'
        ? 35000
        : courierService === 'jne_reg'
          ? 22000
          : 15000;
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
        address: deliveryType === 'pickup' ? 'pickup' : address.trim(),
        voucher: appliedVoucher?.code || '',
      }),
    [cart, deliveryType, courierService, address, appliedVoucher?.code],
  );

  useEffect(() => {
    if (
      checkoutStep !== 2 ||
      !TURNSTILE_SITE_KEY ||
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
      if (!win.turnstile) return;
      if (turnstileWidgetIdRef.current) return;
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
  }, [checkoutStep, cart.length]);

  const resolvedCustomerInfo: BrewCustomerInfo =
    isGuestCheckout || !currentUser
      ? {
          name: guestName.trim(),
          email: guestEmail.trim(),
          phone: guestPhone.trim(),
          isGuest: true,
          destinationCity: destCity,
          postalCode,
        }
      : {
          name: currentUser.fullName || currentUser.email.split('@')[0],
          email: currentUser.email,
          phone: currentUser.phoneWa || guestPhone.trim(),
          isGuest: false,
          destinationCity: destCity,
          postalCode,
        };

  const handleApplyVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await applyVoucher(voucherInput);
    showToast(res.message);
  };

  const handleProceedToQris = async () => {
    if (!resolvedCustomerInfo.name || resolvedCustomerInfo.name.length < 2) {
      showToast('Nama lengkap pemesan minimal 2 karakter.');
      return;
    }
    if (!resolvedCustomerInfo.phone || resolvedCustomerInfo.phone.length < 9) {
      showToast('Nomor WhatsApp aktif wajib diisi (contoh: 0812...).');
      return;
    }
    if (deliveryType === 'delivery' && address.trim().length < 5) {
      showToast('Alamat lengkap pengantaran wajib diisi minimal 5 karakter.');
      return;
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken.trim()) {
      setTurnstileError(
        'Selesaikan verifikasi keamanan Turnstile terlebih dahulu.',
      );
      showToast('Selesaikan verifikasi keamanan Turnstile terlebih dahulu.');
      return;
    }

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
        address: address.trim(),
        customerInfo: resolvedCustomerInfo,
        courierService,
        ...(TURNSTILE_SITE_KEY
          ? { turnstileToken: turnstileToken.trim() }
          : {}),
        idempotencyKey: idempotencyRef.current.key,
      });
      idempotencyRef.current = null;
      setTurnstileToken('');
      setPendingOrder(created);
    } catch (err) {
      if (TURNSTILE_SITE_KEY) {
        setTurnstileToken('');
        const win = window as TurnstileWindow;
        if (turnstileWidgetIdRef.current && win.turnstile?.reset) {
          win.turnstile.reset(turnstileWidgetIdRef.current);
        }
      }
      showToast(
        err instanceof Error ? err.message : 'Gagal memproses pesanan.',
      );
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
              setCheckoutStep(1);
              setActiveTab('tracking');
            }}
            onHome={() => {
              setConfirmedOrder(null);
              setCheckoutStep(1);
              setActiveTab('home');
            }}
          />
        )}
        <div className="pb-12 pt-12 px-5 bg-[#FAF7F2] min-h-full flex flex-col items-center justify-center text-center font-sans">
          <div className="w-20 h-20 rounded-full bg-[#EFE8E0] flex items-center justify-center text-[#865225] mb-4 shadow-inner border border-[#ECE4DA]">
            <ShoppingBag className="w-10 h-10" />
          </div>
          <h3 className="font-serif text-[22px] font-bold text-[#26160F]">
            Keranjang Masih Kosong
          </h3>
          <p className="text-xs text-[#75645C] mt-1 max-w-[280px] leading-relaxed">
            Belum ada biji kopi sangrai segar pilihan Anda di keranjang.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className="min-h-[44px] mt-6 bg-[#26160F] hover:bg-[#C86826] text-white px-6 py-2.5 rounded-full font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95 flex items-center justify-center"
          >
            Eksplorasi Katalog Kopi
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="pb-24 pt-4 px-4 sm:px-6 bg-[#FAF7F2] min-h-full space-y-4 font-sans">
      {/* 1. Stepper Header */}
      <div className="bg-white border border-[#ECE4DA] p-2 rounded-[16px] flex items-center justify-between text-xs font-bold shadow-2xs depth-card rim-light">
        <div
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full transition-all ${
            checkoutStep === 1 ? 'bg-[#26160F] text-white shadow-xs' : 'text-[#75645C]'
          }`}
        >
          <span
            className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] ${
              checkoutStep === 1
                ? 'bg-[#C86826] text-white'
                : 'bg-[#D9CEC5] text-[#26160F]'
            }`}
          >
            1
          </span>
          Keranjang
        </div>

        <div
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full transition-all ${
            checkoutStep === 2 ? 'bg-[#26160F] text-white shadow-xs' : 'text-[#75645C]'
          }`}
        >
          <span
            className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] ${
              checkoutStep === 2
                ? 'bg-[#C86826] text-white'
                : 'bg-[#D9CEC5] text-[#26160F]'
            }`}
          >
            2
          </span>
          Pengiriman
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[#75645C]">
          <span className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] bg-[#D9CEC5] text-[#26160F]">
            3
          </span>
          Bayar
        </div>
      </div>

      {/* Fresh Roast Batch Card */}
      <div className="bg-white border border-[#ECE4DA] rounded-[24px] p-3 flex items-start gap-3 shadow-2xs depth-card rim-light">
        <div className="p-2.5 bg-[#FAF7F2] rounded-[12px] text-[#865225] shrink-0 border border-[#ECE4DA]">
          <Flame className="w-4 h-4 text-[#C86826]" />
        </div>
        <div>
          <span className="text-[11px] font-bold text-[#865225] uppercase tracking-wider block">
            FRESH ROAST BATCH • PATAWI ROASTERY
          </span>
          <p className="text-xs text-[#5C4D46] mt-0.5 leading-relaxed">
            Biji kopi Anda disangrai segar di Patawi Coffee Roastery Purwokerto
            Utara untuk menjaga puncak aroma profil seduhan.
          </p>
        </div>
      </div>

      {/* STEP 1 */}
      {checkoutStep === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          <div className="lg:col-span-2 space-y-3">
            {cart.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-[24px] border border-[#ECE4DA] p-3 shadow-2xs space-y-3 depth-card rim-light"
              >
                <div className="flex items-start gap-3">
                  <div className="w-16 h-16 aspect-square rounded-[12px] overflow-hidden bg-[#F4EFE9] shrink-0 border border-[#ECE4DA]">
                    <img
                      src={item.product.image}
                      alt={item.product.name}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-[#865225] uppercase tracking-wider">
                        {item.product.region}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        className="w-8 h-8 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-[#75645C] hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                        aria-label="Hapus Item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <h4 className="font-serif text-[15px] font-bold text-[#26160F] line-clamp-2 mt-0.5 leading-snug">
                      {item.product.name}
                    </h4>

                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      <span className="text-[10px] font-semibold bg-[#F4EFE9] text-[#865225] px-2 py-0.5 rounded-md">
                        {item.weight}
                      </span>
                      <span className="text-[10px] font-semibold bg-[#F4EFE9] text-[#5C4D46] px-2 py-0.5 rounded-md">
                        {item.product.roastLevel}
                      </span>
                      <span className="text-[10px] font-semibold bg-[#F4EFE9] text-[#5C4D46] px-2 py-0.5 rounded-md">
                        {item.grindLabel}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#F4EFE9]">
                  <span className="font-serif text-[16px] font-bold text-[#26160F]">
                    Rp {(item.price * item.quantity).toLocaleString('id-ID')}
                  </span>

                  <div className="flex items-center bg-[#EFE8E0] rounded-xl px-1.5 py-1 border border-[#ECE4DA]">
                    <button
                      type="button"
                      onClick={() => updateCartItemQty(item.id, -1)}
                      className="w-8 h-8 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-white text-[#26160F] transition-colors cursor-pointer"
                      aria-label="Kurangi Jumlah Item"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center text-xs font-bold text-[#26160F] font-mono">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartItemQty(item.id, 1)}
                      className="w-8 h-8 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-white text-[#26160F] transition-colors cursor-pointer"
                      aria-label="Tambah Jumlah Item"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="bg-[#FAF7F2] p-2.5 rounded-[12px] flex items-center justify-between text-xs border border-[#ECE4DA]">
                  {editingNoteId === item.id ? (
                    <div className="flex-1 flex items-center gap-2">
                      <input
                        type="text"
                        value={tempNote}
                        onChange={(e) => setTempNote(e.target.value)}
                        className="flex-1 min-h-[36px] bg-white px-2.5 py-1 rounded-[12px] border border-[#D9CEC5] text-xs text-[#26160F] font-sans"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => {
                          updateCartItemNotes(item.id, tempNote);
                          setEditingNoteId(null);
                        }}
                        className="min-h-[36px] bg-[#26160F] text-white px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer hover:bg-[#382015]"
                      >
                        Simpan
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start gap-1.5 text-[#5C4D46] mr-2 flex-1 min-w-0">
                        <Sliders className="w-3.5 h-3.5 text-[#865225] shrink-0 mt-0.5" />
                        <span className="text-[11px] leading-snug">
                          {item.notes || 'Belum ada catatan seduhan'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(item.id);
                          setTempNote(item.notes || '');
                        }}
                        className="min-h-[32px] text-[11px] font-bold text-[#865225] hover:underline shrink-0 cursor-pointer flex items-center"
                      >
                        Ubah
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            {/* Coupon Code */}
            <form
              onSubmit={handleApplyVoucher}
              className="bg-white rounded-[24px] border border-[#ECE4DA] p-3 shadow-2xs depth-card rim-light flex items-center justify-between gap-2 min-h-[50px]"
            >
              <div className="flex items-center gap-2.5 flex-1">
                <div className="p-2 bg-[#FAF7F2] rounded-[12px] text-[#865225] border border-[#ECE4DA] shrink-0">
                  <Tag className="w-4 h-4 text-[#C86826]" />
                </div>
                <input
                  type="text"
                  value={voucherInput}
                  onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                  placeholder="Masukkan kode promo"
                  className="w-full bg-transparent text-xs font-bold text-[#26160F] uppercase tracking-wider focus:outline-hidden font-sans"
                />
              </div>
              {appliedVoucher && appliedVoucher.code === voucherInput ? (
                <button
                  type="button"
                  onClick={removeVoucher}
                  className="min-h-[40px] bg-[#EFE8E0] text-[#865225] text-xs font-bold px-3.5 py-1.5 rounded-full hover:bg-[#E5DCD2] transition-colors cursor-pointer flex items-center justify-center shrink-0"
                >
                  TERPASANG ✓
                </button>
              ) : (
                <button
                  type="submit"
                  className="min-h-[40px] bg-[#26160F] hover:bg-[#C86826] text-white text-xs font-bold px-4 py-2 rounded-full transition-all cursor-pointer active:scale-95 flex items-center justify-center shrink-0 shadow-xs"
                >
                  Gunakan
                </button>
              )}
            </form>

            {/* Summary */}
            <div className="bg-white rounded-[24px] border border-[#ECE4DA] p-3 sm:p-4 shadow-2xs depth-card rim-light space-y-3">
              <h4 className="font-serif text-[18px] font-bold text-[#26160F] pb-2 border-b border-[#F4EFE9]">
                Ringkasan Pesanan
              </h4>

              <div className="flex justify-between text-xs text-[#5C4D46]">
                <span>Subtotal Produk ({cart.length} item)</span>
                <span className="font-semibold text-[#26160F]">
                  Rp {subtotal.toLocaleString('id-ID')}
                </span>
              </div>

              {discount > 0 && (
                <div className="flex justify-between text-xs text-[#C86826] font-semibold">
                  <span>Diskon {appliedVoucher?.code}</span>
                  <span>- Rp {discount.toLocaleString('id-ID')}</span>
                </div>
              )}

              <div className="pt-2 border-t border-[#F4EFE9] flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-[#75645C] tracking-wider uppercase block">
                    PERKIRAAN BIAYA
                  </span>
                  <span className="font-serif text-[20px] font-bold text-[#26160F]">
                    Rp {total.toLocaleString('id-ID')}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setCheckoutStep(2)}
                  className="min-h-[44px] flex items-center gap-2 bg-[#26160F] hover:bg-[#C86826] text-white px-5 py-3 rounded-full font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95"
                >
                  Lanjut Pengiriman <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2 */}
      {checkoutStep === 2 && (
        <div className="space-y-4 animate-in fade-in">
          <button
            type="button"
            onClick={() => setCheckoutStep(1)}
            className="min-h-[44px] flex items-center gap-1.5 text-xs font-bold text-[#865225] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Keranjang
          </button>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            <div className="lg:col-span-2 space-y-4">
              {/* Identity Mode */}
              <div className="bg-white rounded-[24px] border border-[#ECE4DA] p-3 sm:p-4 shadow-2xs depth-card rim-light space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-serif text-[17px] font-bold text-[#26160F]">
                    Identitas Pemesan
                  </span>
                  <span className="text-[10px] text-[#75645C] bg-[#FAF7F2] px-2.5 py-1 rounded-full border border-[#ECE4DA] font-semibold">
                    {isGuestCheckout ? 'Tamu Tanpa Akun' : 'Member Terdaftar'}
                  </span>
                </div>

                <div className="bg-[#FAF7F2] p-2 rounded-[16px] border border-[#ECE4DA] grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isLoggedIn) {
                        setShowAuthModal(true);
                        return;
                      }
                      setIsGuestCheckout(false);
                    }}
                    className={`min-h-[44px] py-2.5 px-2 rounded-[8px] text-xs text-center transition-all cursor-pointer flex items-center justify-center ${
                      !isGuestCheckout && isLoggedIn
                        ? 'bg-[#26160F] text-white shadow-xs font-bold'
                        : 'text-[#5C4D46] hover:bg-white/60 font-medium'
                    }`}
                  >
                    {isLoggedIn ? 'Gunakan Akun Member' : 'Masuk ke Akun'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsGuestCheckout(true)}
                    className={`min-h-[44px] py-2.5 px-2 rounded-[8px] text-xs text-center transition-all cursor-pointer flex items-center justify-center ${
                      isGuestCheckout || !isLoggedIn
                        ? 'bg-[#26160F] text-white shadow-xs font-bold'
                        : 'text-[#5C4D46] hover:bg-white/60 font-medium'
                    }`}
                  >
                    Checkout sebagai Tamu
                  </button>
                </div>

                {!isGuestCheckout && currentUser ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-3 p-3 bg-[#FAF7F2] rounded-[12px] border border-[#ECE4DA]">
                      <img
                        src={currentUser.avatarUrl || '/assets/9e21e.png'}
                        alt={currentUser.fullName || currentUser.email}
                        className="w-10 h-10 rounded-full object-cover border border-[#C86826] shrink-0"
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <div className="flex items-center gap-1.5">
                          <strong className="text-[#26160F] truncate">
                            {currentUser.fullName || currentUser.email}
                          </strong>
                          <span className="text-[9.5px] font-bold text-[#865225] bg-[#FDF3EB] px-1.5 py-0.2 rounded">
                            {currentUser.memberStatus === 'active'
                              ? 'Member Aktif'
                              : 'Pelanggan'}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#75645C] font-mono block truncate">
                          {currentUser.email}
                        </span>
                      </div>
                    </div>
                    {!currentUser.phoneWa && (
                      <div>
                        <label className="text-[11px] font-bold text-[#75645C] block mb-1">
                          Nomor WhatsApp Penerima *
                        </label>
                        <input
                          type="tel"
                          value={guestPhone}
                          onChange={(e) => setGuestPhone(e.target.value)}
                          placeholder="0812xxxxxxxx"
                          className="w-full min-h-[44px] bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3.5 py-2.5 text-xs text-[#26160F] focus:outline-hidden focus:border-[#C86826]"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-1 text-xs">
                    <div>
                      <label className="text-[11px] font-bold text-[#75645C] block mb-1">
                        Nama Lengkap Pemesan *
                      </label>
                      <input
                        type="text"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Nama penerima paket"
                        className="w-full min-h-[44px] bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3.5 py-2.5 text-xs text-[#26160F] focus:outline-hidden focus:border-[#C86826]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-bold text-[#75645C] block mb-1">
                          Email (Untuk Kirim Invoice)
                        </label>
                        <input
                          type="email"
                          value={guestEmail}
                          onChange={(e) => setGuestEmail(e.target.value)}
                          placeholder="contoh@gmail.com"
                          className="w-full min-h-[44px] bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3.5 py-2.5 text-xs text-[#26160F] focus:outline-hidden focus:border-[#C86826]"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-[#75645C] block mb-1">
                          Nomor WhatsApp *
                        </label>
                        <input
                          type="tel"
                          value={guestPhone}
                          onChange={(e) => setGuestPhone(e.target.value)}
                          placeholder="0812xxxxxxxx"
                          className="w-full min-h-[44px] bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3.5 py-2.5 text-xs text-[#26160F] focus:outline-hidden focus:border-[#C86826]"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Delivery & Courier Options */}
              <div className="space-y-2.5">
                <h4 className="font-serif text-[17px] font-bold text-[#26160F]">
                  Pilih Metode Pengiriman &amp; Ekspedisi
                </h4>

                {[
                  {
                    id: 'gosend' as CourierService,
                    type: 'delivery' as const,
                    title: 'GoSend Instant Delivery (Purwokerto)',
                    desc: 'Estimasi 25 - 40 Menit (Kurir DO Patawi)',
                    priceLabel: 'Rp 15.000',
                    icon: Truck,
                  },
                  {
                    id: 'jne_reg' as CourierService,
                    type: 'delivery' as const,
                    title: 'JNE Regular / SiCepat Standard',
                    desc: 'Estimasi 2 - 3 Hari (Seluruh Indonesia)',
                    priceLabel: 'Rp 22.000',
                    icon: Package,
                  },
                  {
                    id: 'jne_yes' as CourierService,
                    type: 'delivery' as const,
                    title: 'JNE YES (Next Day Delivery)',
                    desc: 'Garansi 1 Hari Tiba (Kilat Roastery)',
                    priceLabel: 'Rp 35.000',
                    icon: Zap,
                  },
                  {
                    id: 'pickup' as CourierService,
                    type: 'pickup' as const,
                    title: 'Pick Up Sendiri di Roastery Purwokerto Utara',
                    desc: 'Dapatkan 4-Digit PIN untuk Barista',
                    priceLabel: 'GRATIS',
                    icon: Store,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const selected =
                    opt.type === 'pickup'
                      ? deliveryType === 'pickup'
                      : deliveryType === 'delivery' && courierService === opt.id;
                  return (
                    <div
                      key={opt.id}
                      onClick={() => {
                        setDeliveryType(opt.type);
                        setCourierService(opt.id);
                      }}
                      className={`p-3 rounded-[16px] border transition-all cursor-pointer depth-card ${
                        selected
                          ? 'bg-white border-[#26160F] shadow-sm ring-1 ring-[#26160F] rim-light'
                          : 'bg-[#FAF7F2] border-[#ECE4DA] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div
                            className={`p-2 rounded-[8px] ${
                              selected
                                ? 'bg-[#26160F] text-[#FDB882]'
                                : 'bg-[#EFE8E0] text-[#75645C]'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <h5 className="text-xs font-bold text-[#26160F]">
                              {opt.title}
                            </h5>
                            <span className="text-[10.5px] text-[#75645C]">
                              {opt.desc}
                            </span>
                          </div>
                        </div>
                        {opt.priceLabel === 'GRATIS' ? (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                            GRATIS
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-[#26160F] font-mono">
                            {opt.priceLabel}
                          </span>
                        )}
                      </div>

                      {opt.type === 'pickup' && deliveryType === 'pickup' && (
                        <div className="mt-3 pt-3 border-t border-[#F4EFE9] text-xs text-[#5C4D46]">
                          <strong>Lokasi Pengambilan:</strong>
                          <p className="mt-0.5 text-[#75645C]">
                            Patawi Coffee Roastery, Perum Puri Intan No 91
                            Pabuaran, Purwokerto Utara, Kab. Banyumas, Jawa
                            Tengah 53171 (WA +62 813 2755 9999)
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}

                {deliveryType === 'delivery' && (
                  <div className="bg-white rounded-[24px] border border-[#ECE4DA] p-3 shadow-2xs depth-card rim-light space-y-2.5">
                    <label className="text-[11px] font-bold text-[#75645C] block">
                      Alamat Lengkap Pengantaran *
                    </label>
                    <div className="flex items-center gap-2 bg-[#FAF7F2] p-2.5 rounded-[12px] border border-[#ECE4DA]">
                      <MapPin className="w-4 h-4 text-[#C86826] shrink-0" />
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Nama jalan, nomor rumah, RT/RW, instruksi satpam"
                        className="w-full min-h-[36px] bg-transparent text-xs text-[#26160F] focus:outline-hidden font-sans"
                      />
                    </div>

                    {courierService.startsWith('jne') && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div>
                          <label className="text-[10px] font-bold text-[#75645C] block mb-1">
                            Kota / Kabupaten
                          </label>
                          <input
                            type="text"
                            value={destCity}
                            onChange={(e) => setDestCity(e.target.value)}
                            placeholder="Contoh: Bandung"
                            className="w-full min-h-[44px] bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2 text-xs text-[#26160F]"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-[#75645C] block mb-1">
                            Kode Pos
                          </label>
                          <input
                            type="text"
                            value={postalCode}
                            onChange={(e) => setPostalCode(e.target.value)}
                            placeholder="Contoh: 40115"
                            className="w-full min-h-[44px] bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2 text-xs text-[#26160F]"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Final Payment Summary */}
            <div className="bg-white rounded-[24px] border border-[#ECE4DA] p-3 sm:p-4 shadow-2xs depth-card rim-light space-y-3">
              <h4 className="font-serif text-[17px] font-bold text-[#26160F] pb-2 border-b border-[#F4EFE9]">
                Rincian Pembayaran
              </h4>

              <div className="flex justify-between text-xs text-[#5C4D46]">
                <span>Subtotal Produk</span>
                <span className="font-semibold text-[#26160F]">
                  Rp {subtotal.toLocaleString('id-ID')}
                </span>
              </div>

              {discount > 0 && (
                <div className="flex justify-between text-xs text-[#C86826] font-semibold">
                  <span>Diskon Kupon</span>
                  <span>- Rp {discount.toLocaleString('id-ID')}</span>
                </div>
              )}

              <div className="flex justify-between text-xs text-[#5C4D46]">
                <span>Ongkos Kirim</span>
                <span className="font-semibold text-[#26160F]">
                  {shippingFee > 0
                    ? `Rp ${shippingFee.toLocaleString('id-ID')}`
                    : 'Gratis'}
                </span>
              </div>

              {TURNSTILE_SITE_KEY && (
                <div className="pt-2 border-t border-[#F4EFE9] space-y-1.5">
                  <div
                    ref={turnstileContainerRef}
                    data-testid="brewspace-turnstile-container"
                  />
                  {turnstileError && (
                    <p className="text-[11px] font-semibold text-red-600">
                      {turnstileError}
                    </p>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-[#F4EFE9] flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-[#75645C] tracking-wider uppercase block">
                    TOTAL PEMBAYARAN
                  </span>
                  <span className="font-serif text-[20px] font-bold text-[#26160F]">
                    Rp {grandTotal.toLocaleString('id-ID')}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isSubmittingOrder}
                  onClick={handleProceedToQris}
                  className="min-h-[44px] flex items-center gap-2 bg-[#26160F] hover:bg-[#C86826] text-white px-5 py-3 rounded-full font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-60"
                >
                  {isSubmittingOrder ? 'Membuat QRIS...' : 'Bayar dengan QRIS'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {pendingOrder && (
        <QRISPaymentModal
          order={pendingOrder.order}
          accessToken={pendingOrder.token}
          onSuccess={(paidOrder) => {
            setPendingOrder(null);
            setConfirmedOrder(paidOrder);
          }}
          onClose={() => {
            setPendingOrder(null);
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
            setCheckoutStep(1);
            setActiveTab('tracking');
          }}
          onHome={() => {
            setConfirmedOrder(null);
            setCheckoutStep(1);
            setActiveTab('home');
          }}
        />
      )}
    </div>
  );
};
