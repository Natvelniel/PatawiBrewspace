'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname } from 'next/navigation';
import { STORE_ADDRESS, STORE_WHATSAPP_DISPLAY } from '@/lib/config/brand';
import { createSupabaseBrowserClient } from '@/lib/auth/supabase-browser';
import type {
  BrewSpaceOrderStepDto,
  CatalogResponse,
  CourierService,
  GrindProfile as DomainGrindProfile,
  OrderDetail,
  OrderStatus,
  ProductDto,
  StoreStatusDto,
  UserAddressDto,
  UserProfileDto,
  VoucherDto,
} from '@/lib/types/domain';

export type BrewActiveTab = 'home' | 'catalog' | 'cart' | 'tracking' | 'profile';
export type BrewPackageWeight = '200g' | '500g' | '1kg';
export type BrewGrindProfile = 'whole' | 'coarse' | 'medium' | 'fine';
export type BrewRoastFilter = 'Semua' | 'Light' | 'Medium' | 'Medium-Dark';

export interface BrewFilterCriteria {
  category: string;
  roast: BrewRoastFilter;
  process: string;
  maxPrice: number;
  sortBy: 'featured' | 'rating' | 'price-asc' | 'price-desc' | 'cupping';
}

export interface BrewCoffeeProduct {
  id: string;
  categoryId: string | null;
  roastId: string | null;
  name: string;
  subtitle: string;
  region: string;
  altitude: string;
  roastLevel: string;
  process: string;
  flavorNotes: string[];
  scores: {
    acidity: string;
    body: string;
    sweetness: string;
    cuppingScore: number;
  };
  roastDate: string;
  basePrice: number;
  baseWeightLabel: string;
  image: string;
  stock: number;
  rating: number;
  tag?: string;
  description: string;
  brewMethods: string[];
  isActive: boolean;
  version: number;
  variants: ProductDto['variants'];
}

interface BrewCartItem {
  id: string;
  productId: string;
  variantId: string;
  product: BrewCoffeeProduct;
  weight: BrewPackageWeight;
  grind: BrewGrindProfile;
  grindLabel: string;
  price: number;
  quantity: number;
  notes?: string;
}

export interface BrewCustomerInfo {
  name: string;
  email: string;
  phone: string;
  isGuest: boolean;
  destinationCity?: string;
  postalCode?: string;
}

export interface BrewOrderView {
  id: string;
  orderNumber: string;
  type: 'delivery' | 'pickup';
  date: string;
  items: Array<{
    id: string;
    productId: string;
    name: string;
    weightLabel: string;
    grindLabel: string;
    price: number;
    quantity: number;
    image: string;
  }>;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  ppnAmount: number;
  dbStatus: OrderStatus;
  status: 'processing' | 'roasting' | 'on_the_way' | 'ready_pickup' | 'delivered';
  currentStepIndex: number;
  steps: BrewSpaceOrderStepDto[];
  customerInfo: BrewCustomerInfo;
  courierService: CourierService;
  trackingCode?: string;
  isPaymentVerified: boolean;
  readyForDelivery: boolean;
  address: string;
  paymentStatus: OrderDetail['paymentStatus'];
  paymentUrl?: string | null;
  qrString?: string | null;
  canSimulate?: boolean;
  accessToken?: string | null;
  voucherCode?: string | null;
  courier?: {
    name: string;
    vehicle: string;
    plateNumber: string;
    avatar: string;
    etaMinutes: number;
    etaTime: string;
    distance: string;
  };
  pickupPin?: string;
  pickupLocation?: {
    name: string;
    address: string;
    hours: string;
  };
  raw: OrderDetail;
}

interface BrewCheckoutDraft {
  step: 'cart' | 'checkout';
  customerName: string;
  email: string;
  phone: string;
  isGuest: boolean;
  courierService: CourierService;
  address: string;
  destCity: string;
  postalCode: string;
  note: string;
}

const DEFAULT_CHECKOUT_DRAFT: BrewCheckoutDraft = {
  step: 'cart',
  customerName: '',
  email: '',
  phone: '',
  isGuest: true,
  courierService: 'gosend',
  address: '',
  destCity: '',
  postalCode: '',
  note: '',
};

const CART_STORAGE_KEY = 'patawi_brewspace_cart_v1';
const LEGACY_CART_STORAGE_KEY = 'patawi_cart_v1';
const CHECKOUT_DRAFT_STORAGE_KEY = 'patawi_brewspace_checkout_draft_v1';
const GUEST_ORDERS_STORAGE_KEY = 'patawi_brewspace_guest_orders_v1';
const GUEST_FAV_STORAGE_KEY = 'patawi_brewspace_guest_favs_v1';
const GUEST_ADDRESS_STORAGE_KEY = 'patawi_brewspace_guest_address_v1';

export interface GuestSavedAddress {
  customerName: string;
  email: string;
  phone: string;
  address: string;
  destCity: string;
  postalCode: string;
  courierService: 'gosend' | 'pickup';
}

export interface UpdateProfilePayload {
  fullName?: string;
  phoneWa?: string | null;
  businessName?: string | null;
  defaultGrind?: DomainGrindProfile | null;
  defaultCourier?: 'gosend' | 'pickup' | null;
}

export interface UpsertAddressPayload {
  label: string;
  recipientName: string;
  recipientWa: string;
  address: string;
  city: string;
  postalCode?: string;
  deliveryNote?: string;
  isDefault?: boolean;
}

const GRIND_TO_DOMAIN: Record<BrewGrindProfile, DomainGrindProfile> = {
  whole: 'Biji Utuh',
  coarse: 'Giling Kasar',
  medium: 'Giling Medium',
  fine: 'Giling Halus',
};

const GRIND_LABELS: Record<BrewGrindProfile, string> = {
  whole: 'Biji Utuh (Whole Bean)',
  coarse: 'Giling Kasar (Cold Brew, French Press)',
  medium: 'Giling Sedang (V60, Aeropress)',
  fine: 'Giling Halus (Espresso, Tubruk)',
};

const WEIGHT_TO_GRAMS: Record<BrewPackageWeight, number> = {
  '200g': 200,
  '500g': 500,
  '1kg': 1000,
};

function mapRoastLabel(roastId: string | null): string {
  switch (roastId) {
    case 'light':
      return 'Light';
    case 'light-med':
      return 'Light-Med';
    case 'medium':
      return 'Medium';
    case 'medium-dark':
    case 'dark':
      return 'Medium-Dark';
    default:
      return 'Medium';
  }
}

const CATEGORY_ID_MAP: Record<string, string> = {
  'Premium Espresso Blend': 'premium-espresso',
  'Komersial Espresso Blend': 'komersial-espresso',
  Robusta: 'robusta',
};

export function matchesProductCategory(
  product: BrewCoffeeProduct,
  category: string,
): boolean {
  if (!category || category === 'Semua') return true;
  const mappedId = CATEGORY_ID_MAP[category];
  if (mappedId && product.categoryId === mappedId) return true;
  if (product.categoryId === category) return true;
  return Boolean(product.brewMethods?.includes(category));
}

export function getNormalizedPricePerKg(product: BrewCoffeeProduct): number {
  const activeVariants = [...(product.variants ?? [])]
    .filter((v) => v.isActive && v.sizeGrams > 0)
    .sort((a, b) => a.sizeGrams - b.sizeGrams);
  const target =
    activeVariants.find((v) => v.sizeGrams === 200) ?? activeVariants[0];
  if (target) {
    return Math.round((product.basePrice / target.sizeGrams) * 1000);
  }
  const grams = product.baseWeightLabel.endsWith('KG')
    ? parseFloat(product.baseWeightLabel) * 1000
    : parseFloat(product.baseWeightLabel);
  if (Number.isFinite(grams) && grams > 0) {
    return Math.round((product.basePrice / grams) * 1000);
  }
  return product.basePrice;
}

function mapProductDtoToBrew(
  p: ProductDto,
  isMemberActive = false,
): BrewCoffeeProduct {
  const activeVariants = [...(p.variants ?? [])]
    .filter((v) => v.isActive)
    .sort((a, b) => a.sizeGrams - b.sizeGrams);
  const baseVariant =
    activeVariants.find((v) => v.sizeGrams === 200) ?? activeVariants[0];
  const baseWeightLabel = baseVariant
    ? baseVariant.sizeGrams >= 1000
      ? `${baseVariant.sizeGrams / 1000}KG`
      : `${baseVariant.sizeGrams}G`
    : '200G';
  const basePrice = baseVariant
    ? isMemberActive
      ? baseVariant.priceMember
      : baseVariant.priceRegular
    : 90000;
  const stockKg = Number(
    activeVariants
      .reduce((sum, v) => sum + (v.stock * v.sizeGrams) / 1000, 0)
      .toFixed(1),
  );

  return {
    id: p.id,
    categoryId: p.categoryId,
    roastId: p.roastId,
    name: p.name,
    subtitle: p.subtitle || '',
    region: p.region || 'NUSANTARA',
    altitude: p.altitude || '1.400 MDPL',
    roastLevel: mapRoastLabel(p.roastId),
    process: p.process || 'Washed',
    flavorNotes:
      p.flavorNotes && p.flavorNotes.length > 0
        ? p.flavorNotes
        : p.tastingNotes
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
    scores: {
      acidity: p.acidityScore || 'Medium',
      body: p.bodyScore || 'Medium',
      sweetness: p.sweetnessScore || 'Tinggi',
      cuppingScore: p.cuppingScore ?? 85.0,
    },
    roastDate: p.roastDateLabel || 'Sangrai: Fresh Batch',
    basePrice,
    baseWeightLabel,
    image: p.imageUrl || '/assets/patawi-fijne-dag.jpg',
    stock: stockKg,
    rating: p.rating ?? 4.8,
    tag: p.badgeTag ?? undefined,
    description: p.description || '',
    brewMethods:
      p.brewMethods && p.brewMethods.length > 0
        ? p.brewMethods
        : ['Single Origin'],
    isActive: p.isActive,
    version: p.version,
    variants: p.variants ?? [],
  };
}

function mapOrderDetailToBrew(
  o: OrderDetail,
  productsById: Map<string, BrewCoffeeProduct>,
  accessToken?: string | null,
): BrewOrderView {
  const steps = o.steps ?? [];
  const currentIdx = Math.max(
    0,
    steps.findIndex((s) => s.status === 'current'),
  );
  const completedIdx = o.status === 'Selesai' ? 5 : currentIdx;

  let uiStatus: BrewOrderView['status'] = 'processing';
  if (o.status === 'Selesai') uiStatus = 'delivered';
  else if (o.status === 'Siap Diambil') uiStatus = 'ready_pickup';
  else if (o.status === 'Dikirim' || o.readyForDelivery) uiStatus = 'on_the_way';
  else if (o.status === 'Diproses') uiStatus = 'roasting';

  const type =
    o.fulfillmentType ??
    (o.shippingMethod === 'self_pickup' ? 'pickup' : 'delivery');
  const courierService: CourierService =
    o.courierService ??
    (type === 'pickup'
      ? 'pickup'
      : o.shippingMethod === 'in_house'
        ? 'gosend'
        : 'jne_reg');

  const dateLabel = (() => {
    const d = new Date(o.createdAt);
    if (Number.isNaN(d.getTime())) return o.createdAt;
    const t = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
    return `${t} WIB`;
  })();

  return {
    id: o.id,
    orderNumber: o.id,
    type,
    date: dateLabel,
    items: (o.items ?? []).map((it) => {
      const prod = productsById.get(it.productId);
      const weightLabel =
        it.sizeGramsSnapshot >= 1000
          ? `${it.sizeGramsSnapshot / 1000}kg`
          : `${it.sizeGramsSnapshot}g`;
      return {
        id: it.id,
        productId: it.productId,
        name: it.productNameSnapshot,
        weightLabel,
        grindLabel: it.grindProfile,
        price: it.unitPrice,
        quantity: it.qty,
        image: prod?.image || '/assets/patawi-fijne-dag.jpg',
      };
    }),
    subtotal: o.subtotal,
    discount: o.discountTotal,
    shippingFee: o.shippingCost,
    total: o.grandTotal,
    ppnAmount: o.ppnAmount ?? 0,
    dbStatus: o.status,
    status: uiStatus,
    currentStepIndex: completedIdx,
    steps,
    customerInfo: {
      name: o.customerName,
      email: o.customerEmail || '',
      phone: o.customerWa,
      isGuest: Boolean(o.isGuest),
      destinationCity: o.destinationCity ?? undefined,
      postalCode: o.postalCode ?? undefined,
    },
    courierService,
    trackingCode: o.trackingNumber ?? undefined,
    isPaymentVerified: o.paymentStatus === 'paid',
    readyForDelivery: Boolean(o.readyForDelivery),
    address: o.shippingAddress,
    paymentStatus: o.paymentStatus,
    paymentUrl: o.paymentUrl,
    qrString: o.qrString,
    canSimulate: o.canSimulate,
    accessToken: accessToken ?? null,
    voucherCode: o.voucherCode ?? null,
    courier:
      type === 'delivery' && courierService === 'gosend' && o.courierName
        ? {
            name: o.courierName,
            vehicle: 'Kurir In-House Patawi',
            plateNumber: '',
            avatar: '/assets/9e21e.png',
            etaMinutes: 0,
            etaTime: '',
            distance: '',
          }
        : undefined,
    pickupPin: o.pickupPin ?? undefined,
    pickupLocation:
      type === 'pickup'
        ? {
            name: 'Patawi Coffee Roastery',
            address: STORE_ADDRESS,
            hours: `Free sampling di toko · WA ${STORE_WHATSAPP_DISPLAY}`,
          }
        : undefined,
    raw: o,
  };
}

interface StoredCartRow {
  id: string;
  productId: string;
  variantId: string;
  weight: BrewPackageWeight;
  grind: BrewGrindProfile;
  quantity: number;
  notes?: string;
}

interface GuestOrderRef {
  orderId: string;
  token: string;
}

interface BrewSpaceContextValue {
  activeTab: BrewActiveTab;
  setActiveTab: (tab: BrewActiveTab) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedRoast: BrewRoastFilter;
  setSelectedRoast: (r: BrewRoastFilter) => void;
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  filterCriteria: BrewFilterCriteria;
  setFilterCriteria: React.Dispatch<React.SetStateAction<BrewFilterCriteria>>;
  showFilterModal: boolean;
  setShowFilterModal: (v: boolean) => void;
  resetFilter: () => void;

  // Auth & Profile
  currentUser: UserProfileDto | null;
  isLoggedIn: boolean;
  showAuthModal: boolean;
  setShowAuthModal: (v: boolean) => void;
  signInWithPassword: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUpWithEmail: (
    fullName: string,
    email: string,
    password: string,
  ) => Promise<{ ok: boolean; needsEmailConfirmation?: boolean; error?: string }>;
  logout: () => Promise<void>;
  addresses: UserAddressDto[];
  guestLastAddress: GuestSavedAddress | null;
  refreshAddresses: () => Promise<void>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<{ ok: boolean; error?: string; profile?: UserProfileDto }>;
  createAddress: (payload: UpsertAddressPayload) => Promise<{ ok: boolean; error?: string; address?: UserAddressDto }>;
  updateAddress: (id: string, payload: Partial<UpsertAddressPayload>) => Promise<{ ok: boolean; error?: string; address?: UserAddressDto }>;
  deleteAddress: (id: string) => Promise<{ ok: boolean; error?: string }>;
  submitMemberRequest: (payload: { fullName?: string; phoneWa: string; businessName: string }) => Promise<{ ok: boolean; error?: string }>;
  clearGuestLastAddress: () => void;

  // Catalog & Favorites
  products: BrewCoffeeProduct[];
  catalogLoading: boolean;
  catalogError: string | null;
  storeStatus: StoreStatusDto | null;
  isMemberActive: boolean;
  refreshCatalog: () => Promise<void>;
  favorites: string[];
  toggleFavorite: (productId: string) => Promise<void>;

  // Cart & Vouchers
  cart: BrewCartItem[];
  getVariantQtyInCart: (variantId: string) => number;
  addToCart: (
    product: BrewCoffeeProduct,
    weight: BrewPackageWeight,
    grind: BrewGrindProfile,
    quantity: number,
    notes?: string,
  ) => void;
  updateCartItemQty: (id: string, delta: number) => void;
  removeFromCart: (id: string) => void;
  updateCartItemNotes: (id: string, notes: string) => void;
  clearCart: () => void;
  cartCount: number;
  subtotal: number;
  discount: number;
  total: number;
  appliedVoucher: VoucherDto | null;
  applyVoucher: (code: string) => Promise<{ success: boolean; message: string }>;
  removeVoucher: () => void;
  checkoutDraft: BrewCheckoutDraft;
  setCheckoutDraft: React.Dispatch<React.SetStateAction<BrewCheckoutDraft>>;
  resetCheckoutDraft: () => void;
  reorderOrder: (order: BrewOrderView) => void;

  // Orders & Checkout
  orders: BrewOrderView[];
  refreshOrders: () => Promise<void>;
  placeOrder: (params: {
    type: 'delivery' | 'pickup';
    address: string;
    customerInfo: BrewCustomerInfo;
    courierService: CourierService;
    deliveryNote?: string;
    turnstileToken?: string;
    idempotencyKey?: string;
  }) => Promise<{ order: BrewOrderView; token: string | null }>;
  simulateOrderPayment: (orderId: string, token?: string | null) => Promise<BrewOrderView | null>;
  refreshSingleOrder: (orderId: string, token?: string | null) => Promise<BrewOrderView | null>;
  resendInvoiceEmail: (
    orderId: string,
    email?: string,
    token?: string | null,
  ) => Promise<{ sent: boolean; message: string }>;

  // Modals & Toast
  selectedProductModal: BrewCoffeeProduct | null;
  setSelectedProductModal: (p: BrewCoffeeProduct | null) => void;
  showGrindGuide: boolean;
  setShowGrindGuide: (v: boolean) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const BrewSpaceContext = createContext<BrewSpaceContextValue | undefined>(undefined);

export function BrewSpaceProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isStaffRoute = Boolean(pathname?.startsWith('/admin'));
  const [activeTab, setActiveTabState] = useState<BrewActiveTab>('home');

  const setActiveTab = useCallback((tab: BrewActiveTab) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined' && window.location.pathname === '/') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('tab') || url.searchParams.has('orderId')) {
        url.searchParams.delete('tab');
        url.searchParams.delete('orderId');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    }
  }, []);

  // Support deep links such as /?tab=catalog (used by legacy route redirects & soft nav).
  useEffect(() => {
    if (isStaffRoute || typeof window === 'undefined') return;
    const rawTab = new URLSearchParams(window.location.search).get('tab');
    const validTabs: BrewActiveTab[] = [
      'home',
      'catalog',
      'cart',
      'tracking',
      'profile',
    ];
    if (rawTab && validTabs.includes(rawTab as BrewActiveTab)) {
      const timer = window.setTimeout(() => {
        setActiveTabState(rawTab as BrewActiveTab);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [isStaffRoute, pathname]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRoast, setSelectedRoast] = useState<BrewRoastFilter>('Semua');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [filterCriteria, setFilterCriteria] = useState<BrewFilterCriteria>({
    category: 'Semua',
    roast: 'Semua',
    process: 'Semua',
    maxPrice: 0,
    sortBy: 'featured',
  });

  const [currentUser, setCurrentUser] = useState<UserProfileDto | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [addresses, setAddresses] = useState<UserAddressDto[]>([]);
  const lastUserIdRef = useRef<string | null>(null);
  const sessionReqSeqRef = useRef(0);
  const ordersReqSeqRef = useRef(0);
  const [guestLastAddress, setGuestLastAddress] = useState<GuestSavedAddress | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const [rawProducts, setRawProducts] = useState<ProductDto[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [storeStatus, setStoreStatus] = useState<StoreStatusDto | null>(null);
  const [isMemberActive, setIsMemberActive] = useState(false);

  const [favorites, setFavorites] = useState<string[]>([]);
  const [storedCart, setStoredCart] = useState<StoredCartRow[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [checkoutDraft, setCheckoutDraft] = useState<BrewCheckoutDraft>(
    DEFAULT_CHECKOUT_DRAFT,
  );
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherDto | null>(null);
  const [orders, setOrders] = useState<BrewOrderView[]>([]);

  const [selectedProductModal, setSelectedProductModal] =
    useState<BrewCoffeeProduct | null>(null);
  const [showGrindGuide, setShowGrindGuide] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const products = useMemo(
    () => rawProducts.map((p) => mapProductDtoToBrew(p, isMemberActive)),
    [rawProducts, isMemberActive],
  );

  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const refreshCatalog = useCallback(async () => {
    setCatalogError(null);
    try {
      const res = await fetch('/api/catalog', { cache: 'no-store' });
      if (!res.ok) {
        setCatalogError('Katalog kopi belum bisa dimuat. Silakan coba lagi.');
        return;
      }
      const data = (await res.json()) as CatalogResponse;
      setRawProducts(data.products ?? []);
      setStoreStatus(data.storeStatus ?? null);
      setIsMemberActive(Boolean(data.isMemberActive));
      setCatalogError(null);
    } catch {
      setCatalogError(
        'Koneksi terputus saat memuat katalog. Periksa jaringan lalu coba lagi.',
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const refreshOrders = useCallback(async () => {
    const reqSeq = ++ordersReqSeqRef.current;
    const nextOrders: BrewOrderView[] = [];
    const seenIds = new Set<string>();

    if (currentUser) {
      try {
        const res = await fetch('/api/me/orders?limit=25', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as { items?: OrderDetail[] };
          for (const o of data.items ?? []) {
            if (!seenIds.has(o.id)) {
              seenIds.add(o.id);
              nextOrders.push(mapOrderDetailToBrew(o, productsById));
            }
          }
        }
      } catch {
        // Ignore transient network errors during poll.
      }
    }

    if (!currentUser && typeof window !== 'undefined') {
      try {
        const rawGuest = localStorage.getItem(GUEST_ORDERS_STORAGE_KEY);
        const guestRefs: GuestOrderRef[] = rawGuest ? JSON.parse(rawGuest) : [];
        const activeRefs = guestRefs.slice(0, 8).filter((r) => !seenIds.has(r.orderId));
        if (activeRefs.length > 0) {
          const results = await Promise.allSettled(
            activeRefs.map(async (ref) => {
              const res = await fetch(
                `/api/orders/${encodeURIComponent(ref.orderId)}?token=${encodeURIComponent(ref.token)}`,
                { cache: 'no-store' },
              );
              return { ref, res };
            }),
          );
          const staleIds = new Set<string>();
          for (const outcome of results) {
            if (outcome.status !== 'fulfilled') continue;
            const { ref, res } = outcome.value;
            if (res.status === 404 || res.status === 403) {
              staleIds.add(ref.orderId);
              continue;
            }
            if (res.ok) {
              const payload = (await res.json()) as { order?: OrderDetail };
              if (payload.order) {
                seenIds.add(payload.order.id);
                nextOrders.push(
                  mapOrderDetailToBrew(payload.order, productsById, ref.token),
                );
              }
            }
          }
          if (staleIds.size > 0) {
            const pruned = guestRefs.filter((r) => !staleIds.has(r.orderId));
            localStorage.setItem(GUEST_ORDERS_STORAGE_KEY, JSON.stringify(pruned));
          }
        }
      } catch {
        // Ignore malformed guest order cache.
      }
    }

    nextOrders.sort(
      (a, b) =>
        new Date(b.raw.createdAt).getTime() - new Date(a.raw.createdAt).getTime(),
    );
    if (reqSeq !== ordersReqSeqRef.current) return;
    setOrders(nextOrders);
  }, [currentUser, productsById]);

  const refreshAddresses = useCallback(async () => {
    try {
      const res = await fetch('/api/me/addresses', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as { items?: UserAddressDto[] };
        setAddresses(json.items ?? []);
      }
    } catch {
      // Keep previous list on transient error.
    }
  }, []);

  const refreshSessionAndFavorites = useCallback(async () => {
    const reqSeq = ++sessionReqSeqRef.current;
    const clearAccountClientState = (removeGuestOrderTokens: boolean) => {
      ordersReqSeqRef.current += 1;
      setOrders([]);
      setCheckoutDraft(DEFAULT_CHECKOUT_DRAFT);
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.removeItem(CHECKOUT_DRAFT_STORAGE_KEY);
          if (removeGuestOrderTokens) {
            localStorage.removeItem(GUEST_ORDERS_STORAGE_KEY);
          }
        } catch {
          // Ignore storage errors.
        }
      }
    };
    try {
      const meRes = await fetch('/api/me', { cache: 'no-store' });
      if (reqSeq !== sessionReqSeqRef.current) return;
      if (meRes.ok) {
        const profile = (await meRes.json()) as UserProfileDto;
        if (reqSeq !== sessionReqSeqRef.current) return;
        const prevUserId = lastUserIdRef.current;
        if (prevUserId && prevUserId !== profile.id) {
          clearAccountClientState(true);
        }
        lastUserIdRef.current = profile.id;
        setCurrentUser(profile);
        setIsMemberActive(profile.memberStatus === 'active');

        try {
          const [favRes, addrRes] = await Promise.all([
            fetch('/api/favorites', { cache: 'no-store' }),
            fetch('/api/me/addresses', { cache: 'no-store' }),
          ]);
          if (reqSeq !== sessionReqSeqRef.current) return;
          if (favRes.ok) {
            const favJson = (await favRes.json()) as { favorites?: string[] };
            setFavorites(favJson.favorites ?? []);
          }
          if (addrRes.ok) {
            const addrJson = (await addrRes.json()) as { items?: UserAddressDto[] };
            setAddresses(addrJson.items ?? []);
          }
        } catch {
          // Keep verified session state intact on transient favorites/addresses error.
        }
      } else {
        const wasLoggedIn = lastUserIdRef.current !== null;
        lastUserIdRef.current = null;
        if (wasLoggedIn) {
          clearAccountClientState(true);
        }
        setCurrentUser(null);
        setAddresses([]);
        setIsMemberActive(false);
        if (typeof window !== 'undefined') {
          try {
            const savedFavs = localStorage.getItem(GUEST_FAV_STORAGE_KEY);
            setFavorites(savedFavs ? JSON.parse(savedFavs) : []);
          } catch {
            setFavorites([]);
          }
        }
      }
    } catch {
      // Preserve existing session state on transient /api/me network errors
      // instead of falling through to guest orders cache.
      if (reqSeq !== sessionReqSeqRef.current) return;
    } finally {
      if (reqSeq === sessionReqSeqRef.current) {
        setAuthReady(true);
      }
    }
  }, []);

  // Initial hydration + localStorage cart restore + Supabase auth listener.
  useEffect(() => {
    if (isStaffRoute) {
      const timer = window.setTimeout(() => {
        setCatalogLoading(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }

    const timer = setTimeout(() => {
      if (typeof window !== 'undefined') {
        try {
          const rawCart = localStorage.getItem(CART_STORAGE_KEY);
          const parsedBrewCart = rawCart
            ? (JSON.parse(rawCart) as StoredCartRow[])
            : null;
          if (Array.isArray(parsedBrewCart) && parsedBrewCart.length > 0) {
            setStoredCart(parsedBrewCart);
          } else {
            // Seed from legacy CartProvider storage so items added on /menu carry over to /.
            const rawLegacy = localStorage.getItem(LEGACY_CART_STORAGE_KEY);
            if (rawLegacy) {
              const legacyParsed = JSON.parse(rawLegacy) as {
                version?: number;
                items?: Array<{
                  productId?: string;
                  variantId?: string;
                  sizeGrams?: number;
                  grindProfile?: DomainGrindProfile;
                  qty?: number;
                }>;
              };
              const grindMap: Record<string, BrewGrindProfile> = {
                'Biji Utuh': 'whole',
                'Giling Kasar': 'coarse',
                'Giling Medium': 'medium',
                'Giling Halus': 'fine',
              };
              if (Array.isArray(legacyParsed?.items) && legacyParsed.items.length > 0) {
                const seeded: StoredCartRow[] = legacyParsed.items
                  .filter(
                    (it) =>
                      typeof it.productId === 'string' &&
                      typeof it.variantId === 'string' &&
                      typeof it.qty === 'number' &&
                      it.qty > 0,
                  )
                  .map((it) => {
                    const grams = Number(it.sizeGrams ?? 200);
                    const weight: BrewPackageWeight =
                      grams >= 1000 ? '1kg' : grams >= 500 ? '500g' : '200g';
                    const grind: BrewGrindProfile =
                      (it.grindProfile && grindMap[it.grindProfile]) || 'whole';
                    return {
                      id: `${it.variantId}-${grind}`,
                      productId: it.productId!,
                      variantId: it.variantId!,
                      weight,
                      grind,
                      quantity: Math.floor(it.qty!),
                      notes: '',
                    };
                  });
                if (seeded.length > 0) {
                  setStoredCart(seeded);
                }
              }
            }
          }
          const rawDraft = sessionStorage.getItem(CHECKOUT_DRAFT_STORAGE_KEY);
          if (rawDraft) {
            const parsed = JSON.parse(rawDraft) as Partial<BrewCheckoutDraft>;
            const nextCourier: CourierService =
              parsed.courierService === 'pickup' ? 'pickup' : 'gosend';
            setCheckoutDraft((prev) => ({
              ...prev,
              ...parsed,
              courierService: nextCourier,
            }));
          }
          const rawGuestAddr = localStorage.getItem(GUEST_ADDRESS_STORAGE_KEY);
          if (rawGuestAddr) {
            setGuestLastAddress(JSON.parse(rawGuestAddr) as GuestSavedAddress);
          }
        } catch {
          // Ignore invalid cart or draft cache.
        } finally {
          setCartHydrated(true);
          setDraftHydrated(true);
        }
      }
      void refreshCatalog();
      void refreshSessionAndFavorites();
    }, 0);

    try {
      const supabase = createSupabaseBrowserClient();
      const { data } = supabase.auth.onAuthStateChange(() => {
        void refreshSessionAndFavorites();
        void refreshCatalog();
      });
      return () => {
        clearTimeout(timer);
        data.subscription.unsubscribe();
      };
    } catch {
      return () => clearTimeout(timer);
    }
  }, [isStaffRoute, refreshCatalog, refreshSessionAndFavorites]);

  // Persist cart to localStorage only after initial hydration to avoid wiping saved items.
  useEffect(() => {
    if (!cartHydrated) return;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(storedCart));
      } catch {
        // Ignore storage quota or restricted-mode errors.
      }
    }
  }, [storedCart, cartHydrated]);

  // Refresh orders whenever user or catalog changes, only after auth state is known.
  useEffect(() => {
    if (isStaffRoute || catalogLoading || !authReady) return;
    const timer = setTimeout(() => {
      void refreshOrders();
    }, 0);
    return () => clearTimeout(timer);
  }, [isStaffRoute, catalogLoading, authReady, currentUser, refreshOrders]);

  // Hydrate full cart items from live catalog.
  const cart: BrewCartItem[] = useMemo(() => {
    const items: BrewCartItem[] = [];
    for (const row of storedCart) {
      const product = productsById.get(row.productId);
      if (!product) continue;
      const targetGrams = WEIGHT_TO_GRAMS[row.weight];
      const variant =
        product.variants.find((v) => v.id === row.variantId && v.isActive) ??
        product.variants.find((v) => v.sizeGrams === targetGrams && v.isActive);
      if (!variant) continue;

      const unitPrice = isMemberActive
        ? variant.priceMember
        : variant.priceRegular;
      items.push({
        id: row.id,
        productId: product.id,
        variantId: variant.id,
        product,
        weight: row.weight,
        grind: row.grind,
        grindLabel: GRIND_LABELS[row.grind],
        price: unitPrice,
        quantity: row.quantity,
        notes: row.notes,
      });
    }
    return items;
  }, [storedCart, productsById, isMemberActive]);

  const cartCount = useMemo(
    () => cart.reduce((acc, item) => acc + item.quantity, 0),
    [cart],
  );
  const subtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.price * item.quantity, 0),
    [cart],
  );
  const discount = useMemo(() => {
    if (!appliedVoucher || !appliedVoucher.isActive) return 0;
    if (subtotal < appliedVoucher.minSpend) return 0;
    if (
      appliedVoucher.discountType === 'percent' &&
      appliedVoucher.percentValue
    ) {
      return Math.min(
        subtotal,
        Math.round((subtotal * appliedVoucher.percentValue) / 100),
      );
    }
    return Math.min(subtotal, appliedVoucher.discountAmount);
  }, [appliedVoucher, subtotal]);
  const total = useMemo(
    () => Math.max(0, subtotal - discount),
    [subtotal, discount],
  );

  const resetFilter = () => {
    setSelectedCategory('Semua');
    setSelectedRoast('Semua');
    setSearchQuery('');
    setFilterCriteria({
      category: 'Semua',
      roast: 'Semua',
      process: 'Semua',
      maxPrice: 0,
      sortBy: 'featured',
    });
    showToast('Semua filter berhasil direset');
  };

  const signInWithPassword = async (email: string, password: string) => {
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      await refreshSessionAndFavorites();
      await refreshCatalog();
      setShowAuthModal(false);
      showToast('Berhasil masuk ke akun Patawi!');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal masuk.',
      };
    }
  };

  const signUpWithEmail = async (
    fullName: string,
    email: string,
    password: string,
  ) => {
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: fullName.trim() },
        },
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      if (!data.session) {
        showToast('Akun dibuat! Cek email kamu untuk konfirmasi.');
        return { ok: true, needsEmailConfirmation: true };
      }
      await refreshSessionAndFavorites();
      setShowAuthModal(false);
      showToast('Akun berhasil didaftarkan & masuk!');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal mendaftar.',
      };
    }
  };

  const logout = async () => {
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } finally {
      sessionReqSeqRef.current += 1;
      setCurrentUser(null);
      lastUserIdRef.current = null;
      ordersReqSeqRef.current += 1;
      setAddresses([]);
      setOrders([]);
      setIsMemberActive(false);
      setCheckoutDraft(DEFAULT_CHECKOUT_DRAFT);
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.removeItem(CHECKOUT_DRAFT_STORAGE_KEY);
          localStorage.removeItem(GUEST_ORDERS_STORAGE_KEY);
          const savedFavs = localStorage.getItem(GUEST_FAV_STORAGE_KEY);
          setFavorites(savedFavs ? JSON.parse(savedFavs) : []);
        } catch {
          setFavorites([]);
        }
      } else {
        setFavorites([]);
      }
      showToast('Anda telah keluar dari akun.');
    }
  };

  const updateProfile = useCallback(
    async (payload: UpdateProfilePayload) => {
      try {
        const res = await fetch('/api/me', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = (await res.json().catch(() => ({}))) as
          | UserProfileDto
          | { error?: string };
        if (!res.ok) {
          return {
            ok: false,
            error:
              'error' in json && json.error
                ? json.error
                : 'Gagal memperbarui profil.',
          };
        }
        const updated = json as UserProfileDto;
        setCurrentUser(updated);
        setIsMemberActive(updated.memberStatus === 'active');
        return { ok: true, profile: updated };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server.' };
      }
    },
    [],
  );

  const createAddress = useCallback(
    async (payload: UpsertAddressPayload) => {
      try {
        const res = await fetch('/api/me/addresses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = (await res.json().catch(() => ({}))) as
          | UserAddressDto
          | { error?: string };
        if (!res.ok) {
          return {
            ok: false,
            error:
              'error' in json && json.error
                ? json.error
                : 'Gagal menyimpan alamat.',
          };
        }
        await refreshAddresses();
        return { ok: true, address: json as UserAddressDto };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server.' };
      }
    },
    [refreshAddresses],
  );

  const updateAddress = useCallback(
    async (id: string, payload: Partial<UpsertAddressPayload>) => {
      try {
        const res = await fetch(`/api/me/addresses/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = (await res.json().catch(() => ({}))) as
          | UserAddressDto
          | { error?: string };
        if (!res.ok) {
          return {
            ok: false,
            error:
              'error' in json && json.error
                ? json.error
                : 'Gagal memperbarui alamat.',
          };
        }
        await refreshAddresses();
        return { ok: true, address: json as UserAddressDto };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server.' };
      }
    },
    [refreshAddresses],
  );

  const deleteAddress = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/me/addresses/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          return {
            ok: false,
            error: json.error || 'Gagal menghapus alamat.',
          };
        }
        await refreshAddresses();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server.' };
      }
    },
    [refreshAddresses],
  );

  const submitMemberRequest = useCallback(
    async (payload: {
      fullName?: string;
      phoneWa: string;
      businessName: string;
    }) => {
      try {
        const res = await fetch('/api/me/member-request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = (await res.json().catch(() => ({}))) as
          | UserProfileDto
          | { error?: string };
        if (!res.ok) {
          return {
            ok: false,
            error:
              'error' in json && json.error
                ? json.error
                : 'Gagal mengirim pengajuan member B2B.',
          };
        }
        setCurrentUser(json as UserProfileDto);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server.' };
      }
    },
    [],
  );

  const clearGuestLastAddress = useCallback(() => {
    setGuestLastAddress(null);
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(GUEST_ADDRESS_STORAGE_KEY);
      } catch {
        // Ignore storage errors.
      }
    }
  }, []);

  const toggleFavorite = async (productId: string) => {
    if (currentUser) {
      try {
        const res = await fetch('/api/favorites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            favorited: boolean;
            favorites: string[];
          };
          setFavorites(json.favorites);
          showToast(
            json.favorited
              ? 'Ditambahkan ke daftar favorit'
              : 'Dihapus dari daftar favorit',
          );
          return;
        }
      } catch {
        // Fallback below on transient error.
      }
    }

    setFavorites((prev) => {
      const exists = prev.includes(productId);
      const next = exists
        ? prev.filter((id) => id !== productId)
        : [...prev, productId];
      if (typeof window !== 'undefined') {
        localStorage.setItem(GUEST_FAV_STORAGE_KEY, JSON.stringify(next));
      }
      showToast(
        exists ? 'Dihapus dari daftar favorit' : 'Ditambahkan ke daftar favorit',
      );
      return next;
    });
  };

  useEffect(() => {
    if (!draftHydrated || typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(
        CHECKOUT_DRAFT_STORAGE_KEY,
        JSON.stringify(checkoutDraft),
      );
    } catch {
      // Ignore storage quota issues.
    }
  }, [checkoutDraft, draftHydrated]);

  const resetCheckoutDraft = useCallback(() => {
    // Keep recipient & address intact so repeat orders do not require re-typing.
    setCheckoutDraft((prev) => ({
      ...prev,
      step: 'cart',
    }));
  }, []);

  const getVariantQtyInCart = useCallback(
    (variantId: string) =>
      storedCart
        .filter((item) => item.variantId === variantId)
        .reduce((sum, item) => sum + item.quantity, 0),
    [storedCart],
  );

  const addToCart = (
    product: BrewCoffeeProduct,
    weight: BrewPackageWeight,
    grind: BrewGrindProfile,
    quantity: number,
    notes?: string,
  ) => {
    const targetGrams = WEIGHT_TO_GRAMS[weight];
    const variant =
      product.variants.find((v) => v.sizeGrams === targetGrams && v.isActive) ??
      product.variants.find((v) => v.isActive);
    if (!variant) {
      showToast('Varian kemasan tidak tersedia saat ini.');
      return;
    }

    const inCartSameVariant = storedCart
      .filter((i) => i.variantId === variant.id)
      .reduce((sum, i) => sum + i.quantity, 0);
    const remaining = Math.max(0, variant.stock - inCartSameVariant);
    if (remaining <= 0) {
      showToast(
        `Stok ${product.name} (${weight}) sudah habis di keranjang Anda.`,
      );
      return;
    }
    const safeQty = Math.min(quantity, remaining);

    setStoredCart((prev) => {
      const idx = prev.findIndex(
        (i) =>
          i.productId === product.id &&
          i.variantId === variant.id &&
          i.grind === grind,
      );
      if (idx > -1) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: next[idx].quantity + safeQty,
          notes: notes || next[idx].notes,
        };
        return next;
      }
      return [
        ...prev,
        {
          id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: product.id,
          variantId: variant.id,
          weight,
          grind,
          quantity: safeQty,
          notes: notes || `Catatan: ${GRIND_LABELS[grind]}`,
        },
      ];
    });

    showToast(
      safeQty < quantity
        ? `${safeQty}x ${product.name} (${weight}) ditambahkan (batas stok tersedia).`
        : `${safeQty}x ${product.name} (${weight}) ditambahkan ke keranjang.`,
    );
  };

  const updateCartItemQty = (id: string, delta: number) => {
    const targetItem = storedCart.find((i) => i.id === id);
    if (!targetItem) return;
    if (delta > 0) {
      const prod = productsById.get(targetItem.productId);
      const variant = prod?.variants.find((v) => v.id === targetItem.variantId);
      if (variant) {
        const totalForVariant = getVariantQtyInCart(variant.id);
        if (totalForVariant + delta > variant.stock) {
          showToast(`Stok maksimum tersedia: ${variant.stock} pcs.`);
          return;
        }
      }
    }

    setStoredCart((prev) =>
      prev
        .map((item) => {
          if (item.id !== id) return item;
          const nextQty = item.quantity + delta;
          return nextQty > 0 ? { ...item, quantity: nextQty } : null;
        })
        .filter((item): item is StoredCartRow => item !== null),
    );
  };

  const reorderOrder = (order: BrewOrderView) => {
    const rawItems = order.raw?.items ?? [];
    if (rawItems.length === 0) {
      showToast('Tidak ada item untuk dipesan ulang.');
      return;
    }

    const grindFromDomain: Record<string, BrewGrindProfile> = {
      'Biji Utuh': 'whole',
      'Giling Kasar': 'coarse',
      'Giling Medium': 'medium',
      'Giling Halus': 'fine',
    };
    const weightFromGrams = (g: number): BrewPackageWeight =>
      g >= 1000 ? '1kg' : g >= 500 ? '500g' : '200g';

    let added = 0;
    const skipped: string[] = [];

    const nextRows = [...storedCart];
    const qtyByVariant = new Map<string, number>();
    for (const row of nextRows) {
      qtyByVariant.set(row.variantId, (qtyByVariant.get(row.variantId) ?? 0) + row.quantity);
    }

    for (const item of rawItems) {
      const prod = productsById.get(item.productId);
      if (!prod) {
        skipped.push(item.productNameSnapshot);
        continue;
      }
      const weight = weightFromGrams(item.sizeGramsSnapshot);
      const targetGrams = WEIGHT_TO_GRAMS[weight];
      const variant =
        prod.variants.find((v) => v.id === item.variantId && v.isActive) ??
        prod.variants.find((v) => v.sizeGrams === targetGrams && v.isActive);
      if (!variant || variant.stock <= 0) {
        skipped.push(item.productNameSnapshot);
        continue;
      }
      const used = qtyByVariant.get(variant.id) ?? 0;
      const remaining = variant.stock - used;
      if (remaining <= 0) {
        skipped.push(`${item.productNameSnapshot} (stok habis)`);
        continue;
      }
      const addQty = Math.min(item.qty, remaining);
      const grind = grindFromDomain[item.grindProfile] ?? 'whole';
      const existingIdx = nextRows.findIndex(
        (r) => r.variantId === variant.id && r.grind === grind,
      );
      if (existingIdx !== -1) {
        nextRows[existingIdx] = {
          ...nextRows[existingIdx],
          quantity: nextRows[existingIdx].quantity + addQty,
        };
      } else {
        nextRows.push({
          id: `${variant.id}-${grind}`,
          productId: prod.id,
          variantId: variant.id,
          weight,
          grind,
          quantity: addQty,
          notes: '',
        });
      }
      qtyByVariant.set(variant.id, used + addQty);
      added += 1;
    }

    if (added > 0) {
      setStoredCart(nextRows);
      if (order.raw) {
        const prevCourier: 'gosend' | 'pickup' =
          order.raw.shippingMethod === 'self_pickup' ? 'pickup' : 'gosend';
        setCheckoutDraft((prev) => ({
          ...prev,
          step: 'cart',
          courierService: prevCourier,
          address:
            prevCourier === 'pickup'
              ? prev.address
              : order.raw.shippingAddress || prev.address,
          destCity: order.raw.destinationCity || prev.destCity,
          postalCode: order.raw.postalCode || prev.postalCode,
        }));
      }
      setActiveTab('cart');
      showToast(
        skipped.length > 0
          ? `${added} produk ditambahkan. Dilewati: ${skipped.join(', ')}.`
          : `${added} produk ditambahkan ke keranjang.`,
      );
    } else {
      showToast('Produk dari pesanan ini sudah tidak tersedia di katalog.');
    }
  };

  const removeFromCart = (id: string) => {
    setStoredCart((prev) => prev.filter((item) => item.id !== id));
    showToast('Item berhasil dihapus dari keranjang');
  };

  const updateCartItemNotes = (id: string, notes: string) => {
    setStoredCart((prev) =>
      prev.map((item) => (item.id === id ? { ...item, notes } : item)),
    );
  };

  const lastMirroredLegacyRef = useRef<string | null>(null);

  // Listen to legacy CartProvider updates (e.g. /checkout clearCart) to avoid cart resurrection.
  useEffect(() => {
    if (isStaffRoute || !cartHydrated || typeof window === 'undefined') return;
    const onLegacyStorage = (event: StorageEvent) => {
      if (event.key !== LEGACY_CART_STORAGE_KEY) return;
      const raw = event.newValue ?? localStorage.getItem(LEGACY_CART_STORAGE_KEY);
      if (raw === lastMirroredLegacyRef.current) return;
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as {
          items?: Array<{
            productId?: string;
            variantId?: string;
            sizeGrams?: number;
            grindProfile?: DomainGrindProfile;
            qty?: number;
          }>;
        };
        if (!Array.isArray(parsed?.items)) return;
        const grindMap: Record<string, BrewGrindProfile> = {
          'Biji Utuh': 'whole',
          'Giling Kasar': 'coarse',
          'Giling Medium': 'medium',
          'Giling Halus': 'fine',
        };
        const synced: StoredCartRow[] = parsed.items
          .filter(
            (it) =>
              typeof it.productId === 'string' &&
              typeof it.variantId === 'string' &&
              typeof it.qty === 'number' &&
              it.qty > 0,
          )
          .map((it) => {
            const grams = Number(it.sizeGrams ?? 200);
            const weight: BrewPackageWeight =
              grams >= 1000 ? '1kg' : grams >= 500 ? '500g' : '200g';
            const grind: BrewGrindProfile =
              (it.grindProfile && grindMap[it.grindProfile]) || 'whole';
            return {
              id: `${it.variantId}-${grind}`,
              productId: it.productId!,
              variantId: it.variantId!,
              weight,
              grind,
              quantity: Math.floor(it.qty!),
              notes: '',
            };
          });
        lastMirroredLegacyRef.current = raw;
        setStoredCart(synced);
      } catch {
        // Ignore malformed legacy payload.
      }
    };
    window.addEventListener('storage', onLegacyStorage);
    return () => window.removeEventListener('storage', onLegacyStorage);
  }, [cartHydrated, isStaffRoute]);

  // Mirror hydrated BrewSpace cart to legacy CartProvider storage so /cart & /checkout stay synced.
  // Never overwrite patawi_cart_v1 when catalog failed to load or is empty.
  useEffect(() => {
    if (
      isStaffRoute ||
      !cartHydrated ||
      catalogLoading ||
      catalogError ||
      rawProducts.length === 0 ||
      typeof window === 'undefined'
    ) {
      return;
    }
    try {
      const legacyItems = cart.map((item) => {
        const variant = item.product.variants.find((v) => v.id === item.variantId);
        const grindProfile = GRIND_TO_DOMAIN[item.grind];
        return {
          key: `${item.variantId}:${grindProfile}`,
          productId: item.product.id,
          productName: item.product.name,
          imageUrl: item.product.image,
          variantId: item.variantId,
          sku: variant?.sku ?? '',
          sizeGrams: variant?.sizeGrams ?? WEIGHT_TO_GRAMS[item.weight],
          weightGrams: variant?.weightGrams ?? WEIGHT_TO_GRAMS[item.weight],
          grindProfile,
          priceRegular: variant?.priceRegular ?? item.price,
          priceMember: variant?.priceMember ?? item.price,
          stock: variant?.stock ?? item.quantity,
          qty: item.quantity,
        };
      });
      const serialized = JSON.stringify({ version: 1, items: legacyItems });
      if (serialized === lastMirroredLegacyRef.current) return;
      lastMirroredLegacyRef.current = serialized;
      localStorage.setItem(LEGACY_CART_STORAGE_KEY, serialized);
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: LEGACY_CART_STORAGE_KEY,
          newValue: serialized,
        }),
      );
    } catch {
      // Ignore storage quota issues.
    }
  }, [cart, cartHydrated, catalogLoading, catalogError, rawProducts.length, isStaffRoute]);

  const clearCart = () => {
    setStoredCart([]);
    if (typeof window !== 'undefined') {
      try {
        const serialized = JSON.stringify({ version: 1, items: [] });
        lastMirroredLegacyRef.current = serialized;
        localStorage.setItem(LEGACY_CART_STORAGE_KEY, serialized);
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: LEGACY_CART_STORAGE_KEY,
            newValue: serialized,
          }),
        );
      } catch {
        // Ignore storage errors.
      }
    }
  };

  const applyVoucher = async (code: string) => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      return { success: false, message: 'Masukkan kode voucher terlebih dahulu.' };
    }
    try {
      const res = await fetch('/api/vouchers/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed, subtotal }),
      });
      const json = (await res.json()) as {
        valid?: boolean;
        message?: string;
        voucher?: VoucherDto | null;
        error?: string;
      };
      if (!res.ok || !json.valid || !json.voucher) {
        return {
          success: false,
          message: json.message || json.error || 'Voucher tidak valid.',
        };
      }
      setAppliedVoucher(json.voucher);
      return {
        success: true,
        message: json.message || `Voucher ${json.voucher.code} dipasang!`,
      };
    } catch {
      return { success: false, message: 'Gagal memvalidasi voucher ke server.' };
    }
  };

  const removeVoucher = () => {
    setAppliedVoucher(null);
    showToast('Voucher dilepas');
  };

  const placeOrder: BrewSpaceContextValue['placeOrder'] = async ({
    type,
    address,
    customerInfo,
    courierService,
    deliveryNote,
    turnstileToken,
    idempotencyKey: providedIdempotencyKey,
  }) => {
    if (cart.length === 0) {
      throw new Error('Keranjang masih kosong.');
    }

    const shippingMethod =
      type === 'pickup' || courierService === 'pickup'
        ? 'self_pickup'
        : courierService === 'gosend'
          ? 'in_house'
          : 'expedition';

    const noteParts = [
      deliveryNote?.trim() ? `Kurir: ${deliveryNote.trim()}` : '',
      ...cart.map((c) => c.notes?.trim() || ''),
    ].filter(Boolean);
    const notesSummary = noteParts.join(' | ').slice(0, 480);

    const idempotencyKey =
      providedIdempotencyKey ||
      (typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `ptw-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        customerName: customerInfo.name,
        customerWa: customerInfo.phone,
        shippingMethod,
        shippingAddress:
          type === 'pickup'
            ? `Patawi Coffee Roastery, ${STORE_ADDRESS}`
            : address,
        shippingAreaCode:
          courierService === 'pickup'
            ? ''
            : (customerInfo.destinationCity || '').trim().toLowerCase(),
        paymentMode: 'online',
        note: notesSummary,
        ...(turnstileToken ? { turnstileToken } : {}),
        voucherCode: appliedVoucher?.code || '',
        fulfillmentType: type,
        courierService: type === 'pickup' ? 'pickup' : courierService,
        customerEmail: customerInfo.email,
        destinationCity: customerInfo.destinationCity || '',
        postalCode: customerInfo.postalCode || '',
        isGuest: customerInfo.isGuest,
        paymentChannel: 'qris',
        items: cart.map((item) => ({
          variantId: item.variantId,
          grindProfile: GRIND_TO_DOMAIN[item.grind],
          qty: item.quantity,
        })),
      }),
    });

    const json = (await res.json()) as {
      orderId?: string;
      token?: string | null;
      order?: OrderDetail;
      error?: string;
    };
    if (!res.ok || !json.order) {
      throw new Error(json.error || 'Gagal membuat pesanan.');
    }

    if (typeof window !== 'undefined' && !currentUser && customerInfo.isGuest) {
      try {
        const nextGuestAddr: GuestSavedAddress = {
          customerName: customerInfo.name,
          email: customerInfo.email,
          phone: customerInfo.phone,
          address: type === 'pickup' ? (guestLastAddress?.address ?? '') : address,
          destCity:
            type === 'pickup'
              ? (guestLastAddress?.destCity ?? '')
              : (customerInfo.destinationCity || ''),
          postalCode:
            type === 'pickup'
              ? (guestLastAddress?.postalCode ?? '')
              : (customerInfo.postalCode || ''),
          courierService: type === 'pickup' ? 'pickup' : 'gosend',
        };
        setGuestLastAddress(nextGuestAddr);
        localStorage.setItem(
          GUEST_ADDRESS_STORAGE_KEY,
          JSON.stringify(nextGuestAddr),
        );
      } catch {
        // Ignore storage errors.
      }
    }

    if (!currentUser && json.token && typeof window !== 'undefined') {
      try {
        const rawGuest = localStorage.getItem(GUEST_ORDERS_STORAGE_KEY);
        const existing: GuestOrderRef[] = rawGuest ? JSON.parse(rawGuest) : [];
        const updated = [
          { orderId: json.order.id, token: json.token },
          ...existing.filter((x) => x.orderId !== json.order!.id),
        ].slice(0, 10);
        localStorage.setItem(GUEST_ORDERS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage error.
      }
    }

    const mapped = mapOrderDetailToBrew(
      json.order,
      productsById,
      json.token ?? null,
    );
    clearCart();
    setAppliedVoucher(null);
    void refreshCatalog();
    void refreshOrders();
    return { order: mapped, token: json.token ?? null };
  };

  const simulateOrderPayment = async (
    orderId: string,
    token?: string | null,
  ): Promise<BrewOrderView | null> => {
    const res = await fetch('/api/dev/simulate-payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId,
        action: 'paid',
        ...(token ? { token } : {}),
      }),
    });
    const json = (await res.json()) as { order?: OrderDetail; error?: string };
    if (!res.ok || !json.order) {
      showToast(json.error || 'Gagal memproses simulasi pembayaran QRIS.');
      return null;
    }
    const mapped = mapOrderDetailToBrew(json.order, productsById, token);
    void refreshOrders();
    return mapped;
  };

  const refreshSingleOrder = useCallback(
    async (
      orderId: string,
      token?: string | null,
    ): Promise<BrewOrderView | null> => {
      const headers: Record<string, string> = {};
      if (token) {
        headers['x-order-token'] = token;
      }
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}`,
        {
          cache: 'no-store',
          headers,
        },
      );
      if (!res.ok) return null;
      const json = (await res.json()) as { order?: OrderDetail };
      if (!json.order) return null;
      return mapOrderDetailToBrew(json.order, productsById, token);
    },
    [productsById],
  );

  const resendInvoiceEmail = async (
    orderId: string,
    email?: string,
    token?: string | null,
  ): Promise<{ sent: boolean; message: string }> => {
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}/invoice/resend`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(email ? { email } : {}),
            ...(token ? { token } : {}),
          }),
        },
      );
      const json = (await res.json().catch(() => ({}))) as {
        sent?: boolean;
        message?: string;
        error?: string;
      };
      const sent = res.ok && json.sent !== false;
      const message = sent
        ? json.message || `Invoice #${orderId} berhasil dikirim.`
        : json.message ||
          json.error ||
          'Layanan email sedang tidak tersedia. Silakan unduh atau cetak faktur langsung.';
      showToast(message);
      return { sent, message };
    } catch {
      const message =
        'Gagal menghubungi layanan email. Silakan unduh atau cetak faktur langsung.';
      showToast(message);
      return { sent: false, message };
    }
  };

  return (
    <BrewSpaceContext.Provider
      value={{
        activeTab,
        setActiveTab,
        searchQuery,
        setSearchQuery,
        selectedRoast,
        setSelectedRoast,
        selectedCategory,
        setSelectedCategory,
        filterCriteria,
        setFilterCriteria,
        showFilterModal,
        setShowFilterModal,
        resetFilter,
        currentUser,
        isLoggedIn: Boolean(currentUser),
        showAuthModal,
        setShowAuthModal,
        signInWithPassword,
        signUpWithEmail,
        logout,
        addresses,
        guestLastAddress,
        refreshAddresses,
        updateProfile,
        createAddress,
        updateAddress,
        deleteAddress,
        submitMemberRequest,
        clearGuestLastAddress,
        products,
        catalogLoading,
        catalogError,
        storeStatus,
        isMemberActive,
        refreshCatalog,
        favorites,
        toggleFavorite,
        cart,
        getVariantQtyInCart,
        addToCart,
        updateCartItemQty,
        removeFromCart,
        updateCartItemNotes,
        clearCart,
        cartCount,
        subtotal,
        discount,
        total,
        appliedVoucher,
        applyVoucher,
        removeVoucher,
        checkoutDraft,
        setCheckoutDraft,
        resetCheckoutDraft,
        reorderOrder,
        orders,
        refreshOrders,
        placeOrder,
        simulateOrderPayment,
        refreshSingleOrder,
        resendInvoiceEmail,
        selectedProductModal,
        setSelectedProductModal,
        showGrindGuide,
        setShowGrindGuide,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </BrewSpaceContext.Provider>
  );
}

export function useBrewSpace() {
  const ctx = useContext(BrewSpaceContext);
  if (!ctx) {
    throw new Error('useBrewSpace must be used within a BrewSpaceProvider');
  }
  return ctx;
}
