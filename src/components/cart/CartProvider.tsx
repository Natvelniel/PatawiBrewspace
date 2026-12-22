'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  GRIND_PROFILES,
  type GrindProfile,
  type ProductDto,
  type ProductVariantDto,
} from '@/lib/types/domain';

export const CART_STORAGE_KEY = 'patawi_cart_v1';

export interface CartItem {
  key: string;
  productId: string;
  productName: string;
  imageUrl: string;
  variantId: string;
  sku: string;
  sizeGrams: number;
  weightGrams: number;
  grindProfile: GrindProfile;
  priceRegular: number;
  priceMember: number;
  stock: number;
  qty: number;
}

export interface AddCartItemInput {
  product: Pick<ProductDto, 'id' | 'name' | 'imageUrl'>;
  variant: ProductVariantDto;
  grindProfile: GrindProfile;
  qty: number;
}

export interface CartActionResult {
  ok: boolean;
  error?: string;
  remainingStock: number;
}

export interface CartContextValue {
  items: CartItem[];
  isHydrated: boolean;
  isMemberActive: boolean;
  setIsMemberActive: (active: boolean) => void;
  totalItems: number;
  subtotalRegular: number;
  subtotalMember: number;
  activeSubtotal: number;
  getVariantCartQty: (variantId: string, excludeGrind?: GrindProfile) => number;
  getItemQty: (variantId: string, grindProfile: GrindProfile) => number;
  getRemainingStockForVariant: (variantId: string, totalVariantStock: number) => number;
  addItem: (input: AddCartItemInput) => CartActionResult;
  updateQty: (key: string, nextQty: number) => CartActionResult;
  removeItem: (key: string) => void;
  clearCart: () => void;
  syncCatalog: (products: ProductDto[], options?: { pruneMissing?: boolean }) => void;
}

interface StoredCartPayload {
  version: 1;
  items: CartItem[];
}

const VALID_GRIND_SET = new Set<string>(GRIND_PROFILES);
const EMPTY_ITEMS: CartItem[] = [];

let cachedRaw: string | null | undefined;
let cachedItems: CartItem[] = EMPTY_ITEMS;
let storageWritable = true;
const listeners = new Set<() => void>();

export function makeCartItemKey(
  variantId: string,
  grindProfile: GrindProfile,
): string {
  return `${variantId}:${grindProfile}`;
}

function sumVariantQty(
  items: CartItem[],
  variantId: string,
  excludeGrind?: GrindProfile,
): number {
  let sum = 0;
  for (const item of items) {
    if (
      item.variantId === variantId &&
      (excludeGrind === undefined || item.grindProfile !== excludeGrind)
    ) {
      sum += item.qty;
    }
  }
  return sum;
}

function isValidCartItem(raw: unknown): raw is CartItem {
  if (!raw || typeof raw !== 'object') return false;
  const item = raw as Record<string, unknown>;
  return (
    typeof item.productId === 'string' &&
    item.productId.length > 0 &&
    typeof item.productName === 'string' &&
    typeof item.imageUrl === 'string' &&
    typeof item.variantId === 'string' &&
    item.variantId.length > 0 &&
    typeof item.sku === 'string' &&
    typeof item.sizeGrams === 'number' &&
    Number.isFinite(item.sizeGrams) &&
    item.sizeGrams > 0 &&
    typeof item.weightGrams === 'number' &&
    Number.isFinite(item.weightGrams) &&
    item.weightGrams > 0 &&
    typeof item.grindProfile === 'string' &&
    VALID_GRIND_SET.has(item.grindProfile) &&
    typeof item.priceRegular === 'number' &&
    Number.isFinite(item.priceRegular) &&
    item.priceRegular >= 0 &&
    typeof item.priceMember === 'number' &&
    Number.isFinite(item.priceMember) &&
    item.priceMember >= 0 &&
    typeof item.stock === 'number' &&
    Number.isFinite(item.stock) &&
    item.stock >= 0 &&
    typeof item.qty === 'number' &&
    Number.isInteger(item.qty) &&
    item.qty >= 1
  );
}

function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return EMPTY_ITEMS;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredCartPayload> | unknown[];
    const candidateList = Array.isArray(parsed)
      ? parsed
      : parsed && parsed.version === 1 && Array.isArray(parsed.items)
        ? parsed.items
        : [];

    const deduped = new Map<string, CartItem>();
    for (const entry of candidateList) {
      if (!isValidCartItem(entry)) continue;
      const canonicalKey = makeCartItemKey(entry.variantId, entry.grindProfile);
      deduped.set(canonicalKey, { ...entry, key: canonicalKey });
    }
    return deduped.size > 0 ? Array.from(deduped.values()) : EMPTY_ITEMS;
  } catch {
    return EMPTY_ITEMS;
  }
}

function getCartSnapshot(): CartItem[] {
  if (typeof window === 'undefined') return EMPTY_ITEMS;
  if (!storageWritable) return cachedItems;

  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(CART_STORAGE_KEY);
  } catch {
    return cachedItems;
  }

  if (raw === cachedRaw) {
    return cachedItems;
  }

  cachedRaw = raw;
  cachedItems = parseStoredCart(raw);
  return cachedItems;
}

function getServerCartSnapshot(): CartItem[] {
  return EMPTY_ITEMS;
}

function commitCartSnapshot(nextItems: CartItem[]): void {
  const payload: StoredCartPayload = { version: 1, items: nextItems };
  const serialized = JSON.stringify(payload);
  cachedRaw = serialized;
  cachedItems = nextItems;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, serialized);
      storageWritable = true;
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: CART_STORAGE_KEY,
          newValue: serialized,
        }),
      );
    } catch {
      storageWritable = false;
    }
  }

  for (const listener of listeners) {
    listener();
  }
}

function subscribeCart(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(listener);
    };
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CART_STORAGE_KEY) {
      cachedRaw = undefined;
      listener();
    }
  };

  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function subscribeHydration(): () => void {
  return () => {};
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const items = useSyncExternalStore(
    subscribeCart,
    getCartSnapshot,
    getServerCartSnapshot,
  );
  const isHydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const [isMemberActive, setIsMemberActive] = useState(false);

  const getVariantCartQty = useCallback(
    (variantId: string, excludeGrind?: GrindProfile) => {
      return sumVariantQty(getCartSnapshot(), variantId, excludeGrind);
    },
    [],
  );

  const getItemQty = useCallback(
    (variantId: string, grindProfile: GrindProfile) => {
      const targetKey = makeCartItemKey(variantId, grindProfile);
      return (
        getCartSnapshot().find((item) => item.key === targetKey)?.qty ?? 0
      );
    },
    [],
  );

  const getRemainingStockForVariant = useCallback(
    (variantId: string, totalVariantStock: number) => {
      const inCart = sumVariantQty(getCartSnapshot(), variantId);
      return Math.max(0, totalVariantStock - inCart);
    },
    [],
  );

  const addItem = useCallback((input: AddCartItemInput): CartActionResult => {
    const current = getCartSnapshot();
    const { product, variant, grindProfile, qty } = input;
    const alreadyInVariant = sumVariantQty(current, variant.id);
    const remainingBefore = Math.max(0, variant.stock - alreadyInVariant);

    if (!Number.isInteger(qty) || qty < 1) {
      return {
        ok: false,
        remainingStock: remainingBefore,
        error: 'Jumlah minimal pembelian adalah 1 bungkus.',
      };
    }

    if (remainingBefore <= 0) {
      return {
        ok: false,
        remainingStock: 0,
        error: 'Stok varian ini sudah habis di keranjang Anda.',
      };
    }

    if (qty > remainingBefore) {
      return {
        ok: false,
        remainingStock: remainingBefore,
        error: `Stok varian ini tersisa ${remainingBefore} bungkus lagi di luar keranjang Anda.`,
      };
    }

    const key = makeCartItemKey(variant.id, grindProfile);
    const existing = current.find((item) => item.key === key);
    const baseItem: CartItem = {
      key,
      productId: product.id,
      productName: product.name,
      imageUrl: product.imageUrl || '/img/placeholder-bean.svg',
      variantId: variant.id,
      sku: variant.sku,
      sizeGrams: variant.sizeGrams,
      weightGrams: variant.weightGrams,
      grindProfile,
      priceRegular: variant.priceRegular,
      priceMember: variant.priceMember,
      stock: variant.stock,
      qty: existing ? existing.qty + qty : qty,
    };

    const nextItems = existing
      ? current.map((item) => (item.key === key ? baseItem : item))
      : [...current, baseItem];

    commitCartSnapshot(nextItems);
    return {
      ok: true,
      remainingStock: Math.max(0, remainingBefore - qty),
    };
  }, []);

  const updateQty = useCallback(
    (key: string, nextQty: number): CartActionResult => {
      const current = getCartSnapshot();
      const target = current.find((item) => item.key === key);
      if (!target) {
        return {
          ok: false,
          remainingStock: 0,
          error: 'Item tidak ditemukan di keranjang.',
        };
      }

      if (!Number.isInteger(nextQty) || nextQty <= 0) {
        const nextItems = current.filter((item) => item.key !== key);
        const remainingAfter = Math.max(
          0,
          target.stock - sumVariantQty(nextItems, target.variantId),
        );
        commitCartSnapshot(nextItems);
        return { ok: true, remainingStock: remainingAfter };
      }

      const otherGrindsQty = sumVariantQty(
        current,
        target.variantId,
        target.grindProfile,
      );
      const maxAllowedForLine = Math.max(0, target.stock - otherGrindsQty);

      if (nextQty > maxAllowedForLine) {
        return {
          ok: false,
          remainingStock: Math.max(0, maxAllowedForLine - target.qty),
          error: `Maksimal ${maxAllowedForLine} bungkus untuk gilingan ini sesuai total stok varian.`,
        };
      }

      const nextItems = current.map((item) =>
        item.key === key ? { ...item, qty: nextQty } : item,
      );
      commitCartSnapshot(nextItems);
      return {
        ok: true,
        remainingStock: Math.max(0, maxAllowedForLine - nextQty),
      };
    },
    [],
  );

  const removeItem = useCallback((key: string) => {
    const nextItems = getCartSnapshot().filter((item) => item.key !== key);
    commitCartSnapshot(nextItems);
  }, []);

  const clearCart = useCallback(() => {
    commitCartSnapshot(EMPTY_ITEMS);
  }, []);

  const syncCatalog = useCallback(
    (products: ProductDto[], options?: { pruneMissing?: boolean }) => {
      const pruneMissing = options?.pruneMissing ?? true;
      const current = getCartSnapshot();
      if (current.length === 0) return;

      const variantIndex = new Map<
        string,
        { product: ProductDto; variant: ProductVariantDto }
      >();
      for (const product of products) {
        if (!product.isActive) continue;
        for (const variant of product.variants) {
          if (!variant.isActive) continue;
          variantIndex.set(variant.id, { product, variant });
        }
      }

      const usedByVariant = new Map<string, number>();
      let changed = false;
      const synced: CartItem[] = [];

      for (const item of current) {
        const live = variantIndex.get(item.variantId);
        if (!live) {
          if (pruneMissing) {
            changed = true;
            continue;
          }
          synced.push(item);
          continue;
        }

        const alreadyAssigned = usedByVariant.get(item.variantId) ?? 0;
        const available = Math.max(0, live.variant.stock - alreadyAssigned);
        const clampedQty = Math.min(item.qty, available);

        if (clampedQty <= 0) {
          changed = true;
          continue;
        }

        usedByVariant.set(item.variantId, alreadyAssigned + clampedQty);

        const nextItem: CartItem = {
          ...item,
          productName: live.product.name,
          imageUrl: live.product.imageUrl || '/img/placeholder-bean.svg',
          sku: live.variant.sku,
          sizeGrams: live.variant.sizeGrams,
          weightGrams: live.variant.weightGrams,
          priceRegular: live.variant.priceRegular,
          priceMember: live.variant.priceMember,
          stock: live.variant.stock,
          qty: clampedQty,
        };

        if (
          nextItem.productName !== item.productName ||
          nextItem.imageUrl !== item.imageUrl ||
          nextItem.priceRegular !== item.priceRegular ||
          nextItem.priceMember !== item.priceMember ||
          nextItem.stock !== item.stock ||
          nextItem.qty !== item.qty
        ) {
          changed = true;
        }
        synced.push(nextItem);
      }

      if (changed) {
        commitCartSnapshot(synced);
      }
    },
    [],
  );

  const summary = useMemo(() => {
    let totalItems = 0;
    let subtotalRegular = 0;
    let subtotalMember = 0;
    for (const item of items) {
      totalItems += item.qty;
      subtotalRegular += item.priceRegular * item.qty;
      subtotalMember += item.priceMember * item.qty;
    }
    return {
      totalItems,
      subtotalRegular,
      subtotalMember,
      activeSubtotal: isMemberActive ? subtotalMember : subtotalRegular,
    };
  }, [items, isMemberActive]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      isHydrated,
      isMemberActive,
      setIsMemberActive,
      totalItems: summary.totalItems,
      subtotalRegular: summary.subtotalRegular,
      subtotalMember: summary.subtotalMember,
      activeSubtotal: summary.activeSubtotal,
      getVariantCartQty,
      getItemQty,
      getRemainingStockForVariant,
      addItem,
      updateQty,
      removeItem,
      clearCart,
      syncCatalog,
    }),
    [
      items,
      isHydrated,
      isMemberActive,
      summary,
      getVariantCartQty,
      getItemQty,
      getRemainingStockForVariant,
      addItem,
      updateQty,
      removeItem,
      clearCart,
      syncCatalog,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
}
