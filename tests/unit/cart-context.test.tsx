import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CART_STORAGE_KEY,
  CartProvider,
  makeCartItemKey,
  useCart,
} from '@/components/cart/CartProvider';
import { CatalogExplorer } from '@/components/catalog/CatalogExplorer';
import { VariantGrindSheet } from '@/components/catalog/VariantGrindSheet';
import { PublicShell } from '@/components/layout/PublicShell';
import type { CatalogResponse, ProductDto, ProductVariantDto } from '@/lib/types/domain';

const VARIANT_200: ProductVariantDto = {
  id: '11111111-1111-4111-8111-000000000001',
  productId: 'fijne-arabica',
  sku: 'PTW-FIJ-200',
  sizeGrams: 200,
  weightGrams: 240,
  priceRegular: 85000,
  priceMember: 72000,
  stock: 5,
  isActive: true,
  version: 1,
};

const VARIANT_500: ProductVariantDto = {
  id: '11111111-1111-4111-8111-000000000002',
  productId: 'fijne-arabica',
  sku: 'PTW-FIJ-500',
  sizeGrams: 500,
  weightGrams: 560,
  priceRegular: 195000,
  priceMember: 165000,
  stock: 4,
  isActive: true,
  version: 1,
};

const SAMPLE_PRODUCT: ProductDto = {
  id: 'fijne-arabica',
  categoryId: 'arabica',
  roastId: 'medium',
  name: 'Fijne Arabica',
  description: 'Single origin Jawa Tengah sangrai medium.',
  tastingNotes: 'Karamel manis, aprikot, cokelat susu',
  imageUrl: '/img/fijne.svg',
  isActive: true,
  version: 1,
  variants: [VARIANT_200, VARIANT_500],
};

function wrapper({ children }: { children: ReactNode }) {
  return <CartProvider>{children}</CartProvider>;
}

describe('CartProvider multi-grind & aggregate stock cap', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('creates distinct line items keyed by variantId:grindProfile and enforces aggregate stock cap', () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    let firstResult!: ReturnType<typeof result.current.addItem>;
    let secondResult!: ReturnType<typeof result.current.addItem>;
    act(() => {
      firstResult = result.current.addItem({
        product: SAMPLE_PRODUCT,
        variant: VARIANT_200,
        grindProfile: 'Biji Utuh',
        qty: 2,
      });
      secondResult = result.current.addItem({
        product: SAMPLE_PRODUCT,
        variant: VARIANT_200,
        grindProfile: 'Giling Halus',
        qty: 2,
      });
    });

    expect(firstResult.ok).toBe(true);
    expect(secondResult.ok).toBe(true);
    expect(result.current.items).toHaveLength(2);
    expect(result.current.items.map((i) => i.key)).toEqual([
      makeCartItemKey(VARIANT_200.id, 'Biji Utuh'),
      makeCartItemKey(VARIANT_200.id, 'Giling Halus'),
    ]);
    expect(result.current.totalItems).toBe(4);
    expect(result.current.getVariantCartQty(VARIANT_200.id)).toBe(4);
    expect(
      result.current.getRemainingStockForVariant(VARIANT_200.id, VARIANT_200.stock),
    ).toBe(1);

    let blockedResult!: ReturnType<typeof result.current.addItem>;
    act(() => {
      blockedResult = result.current.addItem({
        product: SAMPLE_PRODUCT,
        variant: VARIANT_200,
        grindProfile: 'Giling Kasar',
        qty: 2,
      });
    });

    expect(blockedResult.ok).toBe(false);
    expect(blockedResult.remainingStock).toBe(1);
    expect(result.current.items).toHaveLength(2);
    expect(result.current.totalItems).toBe(4);

    let finalUnitResult!: ReturnType<typeof result.current.addItem>;
    act(() => {
      finalUnitResult = result.current.addItem({
        product: SAMPLE_PRODUCT,
        variant: VARIANT_200,
        grindProfile: 'Giling Kasar',
        qty: 1,
      });
    });

    expect(finalUnitResult.ok).toBe(true);
    expect(finalUnitResult.remainingStock).toBe(0);
    expect(result.current.items).toHaveLength(3);
    expect(result.current.totalItems).toBe(5);
  });

  it('enforces aggregate stock cap on updateQty and isolates removeItem by line key', () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    act(() => {
      result.current.addItem({
        product: SAMPLE_PRODUCT,
        variant: VARIANT_200,
        grindProfile: 'Biji Utuh',
        qty: 2,
      });
      result.current.addItem({
        product: SAMPLE_PRODUCT,
        variant: VARIANT_200,
        grindProfile: 'Giling Halus',
        qty: 3,
      });
    });

    let blockedUpdate!: ReturnType<typeof result.current.updateQty>;
    act(() => {
      blockedUpdate = result.current.updateQty(
        makeCartItemKey(VARIANT_200.id, 'Biji Utuh'),
        3,
      );
    });
    expect(blockedUpdate.ok).toBe(false);
    expect(result.current.getItemQty(VARIANT_200.id, 'Biji Utuh')).toBe(2);

    let allowedDecrease!: ReturnType<typeof result.current.updateQty>;
    act(() => {
      allowedDecrease = result.current.updateQty(
        makeCartItemKey(VARIANT_200.id, 'Biji Utuh'),
        1,
      );
    });
    expect(allowedDecrease.ok).toBe(true);
    expect(allowedDecrease.remainingStock).toBe(1);
    expect(result.current.getItemQty(VARIANT_200.id, 'Biji Utuh')).toBe(1);

    act(() => {
      result.current.removeItem(makeCartItemKey(VARIANT_200.id, 'Giling Halus'));
    });
    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0]?.grindProfile).toBe('Biji Utuh');
  });

  it('persists under patawi_cart_v1, calculates active member subtotal, and ignores corrupt storage', () => {
    window.localStorage.setItem(CART_STORAGE_KEY, '{corrupt-json');
    const { result, unmount } = renderHook(() => useCart(), { wrapper });
    expect(result.current.items).toEqual([]);

    act(() => {
      result.current.addItem({
        product: SAMPLE_PRODUCT,
        variant: VARIANT_200,
        grindProfile: 'Biji Utuh',
        qty: 2,
      });
      result.current.setIsMemberActive(true);
    });

    expect(result.current.subtotalRegular).toBe(170000);
    expect(result.current.subtotalMember).toBe(144000);
    expect(result.current.activeSubtotal).toBe(144000);

    const saved = window.localStorage.getItem(CART_STORAGE_KEY);
    expect(saved).toContain(VARIANT_200.id);
    unmount();

    const { result: rehydrated } = renderHook(() => useCart(), { wrapper });
    expect(rehydrated.current.items).toHaveLength(1);
    expect(rehydrated.current.items[0]?.qty).toBe(2);
  });

  it('prunes deleted or deactivated variants from cart and localStorage during syncCatalog', () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    act(() => {
      result.current.addItem({
        product: SAMPLE_PRODUCT,
        variant: VARIANT_200,
        grindProfile: 'Biji Utuh',
        qty: 2,
      });
      result.current.addItem({
        product: SAMPLE_PRODUCT,
        variant: VARIANT_500,
        grindProfile: 'Giling Halus',
        qty: 1,
      });
    });

    expect(result.current.items).toHaveLength(2);
    expect(result.current.totalItems).toBe(3);

    // Simulate VARIANT_500 removed/archived from live catalog and VARIANT_200 price updated.
    act(() => {
      result.current.syncCatalog([
        {
          ...SAMPLE_PRODUCT,
          variants: [{ ...VARIANT_200, priceRegular: 90000 }],
        },
      ]);
    });

    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0]?.variantId).toBe(VARIANT_200.id);
    expect(result.current.items[0]?.priceRegular).toBe(90000);
    expect(result.current.totalItems).toBe(2);

    const saved = window.localStorage.getItem(CART_STORAGE_KEY);
    expect(saved).not.toContain(VARIANT_500.id);
  });
});

function SheetHarness({
  initialInCart = false,
  omitTriggerElement = false,
}: {
  initialInCart?: boolean;
  omitTriggerElement?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [triggerEl, setTriggerEl] = useState<HTMLElement | null>(null);
  const { items, addItem } = useCart();

  return (
    <div>
      <button
        type="button"
        onClick={(event) => {
          setTriggerEl(event.currentTarget);
          setOpen(true);
        }}
      >
        Pilih Ukuran &amp; Gilingan
      </button>
      {initialInCart && (
        <button
          type="button"
          onClick={() =>
            addItem({
              product: SAMPLE_PRODUCT,
              variant: VARIANT_200,
              grindProfile: 'Biji Utuh',
              qty: 3,
            })
          }
        >
          Seed Keranjang
        </button>
      )}
      <div data-testid="cart-summary">
        {items.map((item) => `${item.key}=${item.qty}`).join('|')}
      </div>
      <VariantGrindSheet
        product={open ? SAMPLE_PRODUCT : null}
        {...(omitTriggerElement ? {} : { triggerElement: triggerEl })}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}

describe('VariantGrindSheet dialog accessibility & multi-grind interaction', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('closes on Escape and restores focus to the trigger button', () => {
    render(
      <CartProvider>
        <SheetHarness />
      </CartProvider>,
    );

    const trigger = screen.getByRole('button', {
      name: /Pilih Ukuran & Gilingan/i,
    });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)).toHaveTextContent('Fijne Arabica');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes on backdrop click and restores focus to the trigger button', () => {
    render(
      <CartProvider>
        <SheetHarness />
      </CartProvider>,
    );

    const trigger = screen.getByRole('button', {
      name: /Pilih Ukuran & Gilingan/i,
    });
    trigger.focus();
    fireEvent.click(trigger);

    const backdrop = screen.getByTestId('variant-sheet-backdrop');
    fireEvent.click(backdrop);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it('restores focus to opener on Escape even when triggerElement is omitted', () => {
    render(
      <CartProvider>
        <SheetHarness omitTriggerElement />
      </CartProvider>,
    );

    const trigger = screen.getByRole('button', {
      name: /Pilih Ukuran & Gilingan/i,
    });
    trigger.focus();
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(document.activeElement).not.toBe(trigger);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it('shows remaining stock across other grinds, clamps qty, and adds selected size and grind to cart', () => {
    render(
      <CartProvider>
        <SheetHarness initialInCart />
      </CartProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Seed Keranjang/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Pilih Ukuran & Gilingan/i }),
    );

    expect(screen.getByText(/Di keranjang:/i)).toHaveTextContent(
      /3x Biji Utuh.*sisa stok tersedia:\s*2/i,
    );

    fireEvent.click(screen.getByRole('radio', { name: /Giling Halus/i }));
    const plusButton = screen.getByRole('button', { name: /Tambah jumlah/i });
    fireEvent.click(plusButton);
    expect(plusButton).toBeDisabled();

    fireEvent.click(
      screen.getByRole('button', { name: /Tambah ke Keranjang/i }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('cart-summary')).toHaveTextContent(
      `${VARIANT_200.id}:Biji Utuh=3|${VARIANT_200.id}:Giling Halus=2`,
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Pilih Ukuran & Gilingan/i }),
    );
    fireEvent.click(screen.getByRole('radio', { name: /500g/i }));
    fireEvent.click(screen.getByRole('radio', { name: /Giling Kasar/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Tambah ke Keranjang/i }),
    );

    expect(screen.getByTestId('cart-summary')).toHaveTextContent(
      `${VARIANT_500.id}:Giling Kasar=1`,
    );
  });
});

const SAMPLE_CATALOG: CatalogResponse = {
  categories: [
    { id: 'arabica', name: 'Arabica', defaultImageUrl: '/img/fijne.svg', sortOrder: 1, isActive: true },
    { id: 'robusta', name: 'Robusta', defaultImageUrl: '/img/robusta.svg', sortOrder: 2, isActive: true },
  ],
  roastLevels: [
    { id: 'medium', name: 'Medium', defaultImageUrl: '/img/placeholder-bean.svg', sortOrder: 1, isActive: true },
    { id: 'dark', name: 'Dark', defaultImageUrl: '/img/placeholder-bean.svg', sortOrder: 2, isActive: true },
  ],
  products: [
    SAMPLE_PRODUCT,
    {
      id: 'robusta-banyumas',
      categoryId: 'robusta',
      roastId: 'dark',
      name: 'Robusta Banyumas',
      description: 'Fine robusta lereng Slamet.',
      tastingNotes: 'Kakao pahit, crema tebal',
      imageUrl: '/img/robusta.svg',
      isActive: true,
      version: 1,
      variants: [
        {
          id: '11111111-1111-4111-8111-000000000007',
          productId: 'robusta-banyumas',
          sku: 'PTW-ROB-200',
          sizeGrams: 200,
          weightGrams: 240,
          priceRegular: 65000,
          priceMember: 55000,
          stock: 10,
          isActive: true,
          version: 1,
        },
      ],
    },
  ],
  storeStatus: {
    is_open: true,
    closed_message: 'Tutup sementara',
  },
  isMemberActive: false,
};

describe('CatalogExplorer & PublicShell states', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('filters catalog by search and category, shows filtered empty state with Reset Filter, and renders StickyCartBar on add', () => {
    render(
      <CartProvider>
        <PublicShell initialStoreStatus={SAMPLE_CATALOG.storeStatus}>
          <CatalogExplorer initialCatalog={SAMPLE_CATALOG} />
        </PublicShell>
      </CartProvider>,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Purwokerto Utara/i,
    );
    expect(screen.getByText('Buka')).toBeInTheDocument();
    expect(screen.getByText('Fijne Arabica')).toBeInTheDocument();
    expect(screen.getByText('Robusta Banyumas')).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Cari biji kopi atau catatan rasa/i);
    fireEvent.change(searchInput, { target: { value: 'tidak-ada-kopi' } });

    expect(
      screen.getByText('Tidak ada biji kopi yang cocok dengan filter ini'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset Filter' }));
    expect(screen.getByText('Fijne Arabica')).toBeInTheDocument();
    expect(screen.getByText('Robusta Banyumas')).toBeInTheDocument();

    const selectButtons = screen.getAllByRole('button', {
      name: /Pilih Ukuran & Gilingan/i,
    });
    fireEvent.click(selectButtons[0]);
    fireEvent.click(
      screen.getByRole('button', { name: /Tambah ke Keranjang/i }),
    );

    expect(
      screen.getByRole('complementary', { name: /Ringkasan keranjang belanja/i }),
    ).toHaveTextContent(/1 item.*Rp 85\.000/i);
  });

  it('renders error state and recovers via Coba Lagi fetching GET /api/catalog', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ...SAMPLE_CATALOG,
        isMemberActive: true,
        storeStatus: { is_open: false, closed_message: 'Sedang sangrai batch sore' },
      }),
    } as Response);

    render(
      <CartProvider>
        <PublicShell initialStoreStatus={null}>
          <CatalogExplorer
            initialCatalog={null}
            initialError="Gagal memuat katalog. Coba lagi."
          />
        </PublicShell>
      </CartProvider>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Gagal memuat katalog. Coba lagi.',
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Coba Lagi/i }));
    });

    expect(fetchSpy).toHaveBeenCalledWith('/api/catalog', {
      cache: 'no-store',
    });
    expect(screen.getByText('Fijne Arabica')).toBeInTheDocument();
    expect(screen.getByText(/Harga Member B2B Aktif/i)).toBeInTheDocument();
    expect(screen.getByText(/Sedang sangrai batch sore/i)).toBeInTheDocument();
  });
});

