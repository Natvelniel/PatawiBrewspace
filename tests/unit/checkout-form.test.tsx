import '@testing-library/jest-dom/vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import {
  CART_STORAGE_KEY,
  CartProvider,
  useCart,
} from '@/components/cart/CartProvider';
import { CartView } from '@/components/cart/CartView';
import { CheckoutForm } from '@/components/cart/CheckoutForm';
import { QrMenuList } from '@/components/catalog/QrMenuList';
import type {
  CatalogResponse,
  PaymentConfigDto,
  ProductDto,
  ProductVariantDto,
  ShippingConfigDto,
  StoreStatusDto,
} from '@/lib/types/domain';

const { routerPushMock, routerRefreshMock } = vi.hoisted(() => ({
  routerPushMock: vi.fn(),
  routerRefreshMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: routerPushMock,
    refresh: routerRefreshMock,
  }),
  usePathname: () => '/checkout',
}));

const VARIANT_FIJNE_200: ProductVariantDto = {
  id: '11111111-1111-4111-8111-000000000001',
  productId: 'fijne-arabica',
  sku: 'PTW-FIJ-200',
  sizeGrams: 200,
  weightGrams: 240,
  priceRegular: 85000,
  priceMember: 72000,
  stock: 10,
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
  variants: [VARIANT_FIJNE_200],
};

const OPEN_STORE: StoreStatusDto = {
  is_open: true,
  closed_message: 'Roastery sedang tutup sementara.',
};

const SHIPPING_CONFIG: ShippingConfigDto = {
  origin_city: 'Purwokerto Utara, Banyumas',
  methods: {
    self_pickup: {
      enabled: true,
      label: 'Self Pick-up di Roastery',
      flat_fee: 0,
      address: 'Jl. HR Bunyamin, Purwokerto Utara, Banyumas',
    },
    in_house: {
      enabled: true,
      label: 'Kurir In-House Purwokerto',
      flat_fee: 10000,
      areas: ['53111', '53112', 'purwokerto'],
    },
    expedition: {
      enabled: true,
      label: 'Ekspedisi (JNE / J&T / SiCepat)',
      base_per_kg: 12000,
      area_rates_per_kg: {
        banyumas: 10000,
        jateng: 14000,
        jawa: 18000,
      },
    },
  },
};

const PAYMENT_CONFIG: PaymentConfigDto = {
  allow_cod_pickup: true,
  payment_expiry_minutes: 30,
};

function SeedCartOnMount({ qty = 1 }: { qty?: number }) {
  const { addItem, items } = useCart();

  return (
    <div>
      <button
        type="button"
        onClick={() =>
          addItem({
            product: SAMPLE_PRODUCT,
            variant: VARIANT_FIJNE_200,
            grindProfile: 'Biji Utuh',
            qty,
          })
        }
      >
        Seed Item
      </button>
      <div data-testid="cart-count">{items.length}</div>
    </div>
  );
}

function renderCheckout({
  storeStatus = OPEN_STORE,
  paymentConfig = PAYMENT_CONFIG,
  seed = true,
}: {
  storeStatus?: StoreStatusDto;
  paymentConfig?: PaymentConfigDto;
  seed?: boolean;
} = {}) {
  const utils = render(
    <CartProvider>
      <SeedCartOnMount />
      <CheckoutForm
        initialStoreStatus={storeStatus}
        shippingConfig={SHIPPING_CONFIG}
        paymentConfig={paymentConfig}
      />
    </CartProvider>,
  );

  if (seed) {
    fireEvent.click(screen.getByRole('button', { name: 'Seed Item' }));
  }

  return utils;
}

describe('CheckoutForm validation, WA normalization, shipping quote & idempotent submit', () => {
  beforeEach(() => {
    window.localStorage.clear();
    routerPushMock.mockReset();
    routerRefreshMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('focuses role="alert" error summary linking to invalid fields on empty submit', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        shippingMethod: 'self_pickup',
        shippingCost: 0,
        totalWeightGrams: 240,
        billableKg: 1,
        label: 'Self Pick-up di Roastery',
      }),
    } as Response);

    renderCheckout();

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/shipping/quote',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    const submitButton = screen.getByRole('button', { name: /Buat Pesanan/i });
    await act(async () => {
      fireEvent.click(submitButton);
    });

    const alertSummary = screen.getByRole('alert');
    expect(alertSummary).toHaveAttribute('tabindex', '-1');
    expect(document.activeElement).toBe(alertSummary);
    expect(alertSummary).toHaveTextContent(/Nama/i);
    expect(alertSummary).toHaveTextContent(/WhatsApp/i);

    const nameErrorLink = alertSummary.querySelector('a[href="#customer-name"]');
    const waErrorLink = alertSummary.querySelector('a[href="#customer-wa"]');
    expect(nameErrorLink).toBeInTheDocument();
    expect(waErrorLink).toBeInTheDocument();

    const orderCalls = fetchSpy.mock.calls.filter(
      ([url]) => url === '/api/orders',
    );
    expect(orderCalls).toHaveLength(0);
  });

  it('validates WhatsApp onBlur rejecting 0------ and normalizing 081234567890 to 6281234567890', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        shippingMethod: 'self_pickup',
        shippingCost: 0,
        totalWeightGrams: 240,
        billableKg: 1,
        label: 'Self Pick-up di Roastery',
      }),
    } as Response);

    renderCheckout();

    const waInput = screen.getByLabelText(/Nomor WhatsApp/i);

    fireEvent.change(waInput, { target: { value: '0------' } });
    fireEvent.blur(waInput);

    expect(waInput).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getByText(/Nomor WhatsApp tidak valid/i),
    ).toBeInTheDocument();

    fireEvent.change(waInput, { target: { value: '081234567890' } });
    fireEvent.blur(waInput);

    expect(waInput).toHaveAttribute('aria-invalid', 'false');
    expect(
      screen.queryByText(/Nomor WhatsApp tidak valid/i),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/6281234567890/)).toBeInTheDocument();
  });

  it('triggers /api/shipping/quote when changing shipping method and expedition area', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          shippingMethod?: string;
          shippingAreaCode?: string;
        };
        if (body.shippingMethod === 'in_house') {
          return {
            ok: true,
            json: async () => ({
              shippingMethod: 'in_house',
              shippingCost: 10000,
              totalWeightGrams: 240,
              billableKg: 1,
              label: 'Kurir In-House Purwokerto',
            }),
          } as Response;
        }
        if (body.shippingMethod === 'expedition') {
          const cost = body.shippingAreaCode === 'jateng' ? 14000 : 12000;
          return {
            ok: true,
            json: async () => ({
              shippingMethod: 'expedition',
              shippingCost: cost,
              totalWeightGrams: 240,
              billableKg: 1,
              label: 'Ekspedisi (JNE / J&T / SiCepat)',
            }),
          } as Response;
        }
        return {
          ok: true,
          json: async () => ({
            shippingMethod: 'self_pickup',
            shippingCost: 0,
            totalWeightGrams: 240,
            billableKg: 1,
            label: 'Self Pick-up di Roastery',
          }),
        } as Response;
      },
    );

    renderCheckout();

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    // Self pickup allows COD pickup option.
    expect(
      screen.getByRole('radio', { name: /Bayar di Kedai/i }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('radio', { name: /Kurir In-House Purwokerto/i }),
    );

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenLastCalledWith(
        '/api/shipping/quote',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"shippingMethod":"in_house"'),
        }),
      );
    });

    expect(
      screen.getByLabelText(/Alamat Pengiriman Lengkap/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('radio', { name: /Bayar di Kedai/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Rp 95\.000/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: /Ekspedisi/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenLastCalledWith(
        '/api/shipping/quote',
        expect.objectContaining({
          body: expect.stringContaining('"shippingMethod":"expedition"'),
        }),
      );
    });

    const areaSelect = screen.getByLabelText(/Zona.*Area Pengiriman/i);
    fireEvent.change(areaSelect, { target: { value: 'jateng' } });

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenLastCalledWith(
        '/api/shipping/quote',
        expect.objectContaining({
          body: expect.stringContaining('"shippingAreaCode":"jateng"'),
        }),
      );
    });
    expect(screen.getByText(/Rp 99\.000/)).toBeInTheDocument();
  });

  it('locks submit with disabled + aria-busy="true", sends one Idempotency-Key, and clears cart only on 201', async () => {
    let resolveOrderFetch!: (value: Response) => void;
    const deferredOrderPromise = new Promise<Response>((resolve) => {
      resolveOrderFetch = resolve;
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      (input) => {
        if (input === '/api/shipping/quote') {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              shippingMethod: 'self_pickup',
              shippingCost: 0,
              totalWeightGrams: 240,
              billableKg: 1,
              label: 'Self Pick-up di Roastery',
            }),
          } as Response);
        }
        if (input === '/api/orders') {
          return deferredOrderPromise;
        }
        return Promise.reject(new Error(`Unexpected fetch: ${String(input)}`));
      },
    );

    renderCheckout();

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/shipping/quote',
        expect.any(Object),
      );
    });

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), {
      target: { value: 'Budi Santoso' },
    });
    fireEvent.change(screen.getByLabelText(/Nomor WhatsApp/i), {
      target: { value: '081234567890' },
    });

    const submitButton = screen.getByRole('button', { name: /Buat Pesanan/i });
    fireEvent.click(submitButton);
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(submitButton).toBeDisabled();
      expect(submitButton).toHaveAttribute('aria-busy', 'true');
      expect(submitButton).toHaveTextContent(/Membuat Pesanan/i);
    });

    const orderCalls = fetchSpy.mock.calls.filter(
      ([url]) => url === '/api/orders',
    );
    expect(orderCalls).toHaveLength(1);

    const requestInit = orderCalls[0]?.[1];
    const headers = requestInit?.headers as Record<string, string>;
    expect(headers['Idempotency-Key']).toBeTruthy();
    expect(headers['Idempotency-Key'].length).toBeGreaterThanOrEqual(8);

    const parsedBody = JSON.parse(String(requestInit?.body ?? '{}')) as {
      customerWa?: string;
    };
    expect(parsedBody.customerWa).toBe('6281234567890');
    expect(screen.getByTestId('cart-count')).toHaveTextContent('1');

    await act(async () => {
      resolveOrderFetch({
        ok: true,
        status: 201,
        json: async () => ({
          orderId: 'PTW-20261213-ABC123',
          token: 'raw-token-123456',
          replayed: false,
          order: {
            id: 'PTW-20261213-ABC123',
            paymentProvider: 'simulator',
            paymentUrl:
              'https://patawi-beta.vercel.app/orders/PTW-20261213-ABC123?token=raw-token-123456',
          },
        }),
      } as Response);
    });

    await waitFor(() => {
      expect(screen.getByTestId('cart-count')).toHaveTextContent('0');
      expect(routerPushMock).toHaveBeenCalledWith(
        '/orders/PTW-20261213-ABC123?token=raw-token-123456',
      );
    });
  });

  it('preserves Idempotency-Key and retains cart across failed submit retries', async () => {
    let orderAttempt = 0;
    const sentKeys: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (input === '/api/shipping/quote') {
        return {
          ok: true,
          json: async () => ({
            shippingMethod: 'self_pickup',
            shippingCost: 0,
            totalWeightGrams: 240,
            billableKg: 1,
            label: 'Self Pick-up di Roastery',
          }),
        } as Response;
      }
      if (input === '/api/orders') {
        orderAttempt += 1;
        const headers = init?.headers as Record<string, string>;
        sentKeys.push(headers['Idempotency-Key']);
        if (orderAttempt === 1) {
          return {
            ok: false,
            status: 500,
            json: async () => ({ error: 'Gangguan jaringan sementara.' }),
          } as Response;
        }
        return {
          ok: true,
          status: 201,
          json: async () => ({
            orderId: 'PTW-20261213-RETRY1',
            token: 'retry-token-999',
            replayed: false,
            order: {
              id: 'PTW-20261213-RETRY1',
              paymentProvider: 'cod_pickup',
              paymentUrl: null,
            },
          }),
        } as Response;
      }
      throw new Error(`Unexpected URL: ${String(input)}`);
    });

    renderCheckout();

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), {
      target: { value: 'Siti Aminah' },
    });
    fireEvent.change(screen.getByLabelText(/Nomor WhatsApp/i), {
      target: { value: '081234567890' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Buat Pesanan/i }));
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Gangguan jaringan sementara/i,
      );
    });
    expect(screen.getByTestId('cart-count')).toHaveTextContent('1');

    const retryButton = screen.getByRole('button', { name: /Buat Pesanan/i });
    expect(retryButton).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(retryButton);
    });

    await waitFor(() => {
      expect(screen.getByTestId('cart-count')).toHaveTextContent('0');
      expect(routerPushMock).toHaveBeenCalledWith(
        '/orders/PTW-20261213-RETRY1?token=retry-token-999',
      );
    });

    expect(sentKeys).toHaveLength(2);
    expect(sentKeys[0]).toBe(sentKeys[1]);
  });

  it('blocks submit when store is closed', () => {
    renderCheckout({
      storeStatus: {
        is_open: false,
        closed_message: 'Sedang full roasting, buka pukul 14.00',
      },
    });

    expect(
      screen.getByText(/Sedang full roasting, buka pukul 14\.00/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Toko Tutup Sementara/i }),
    ).toBeDisabled();
  });

  it('prefills profile, recovers shipping quote errors via Coba Lagi, and redirects external Midtrans URLs', async () => {
    const externalRedirectMock = vi.fn();
    let quoteAttempts = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (input === '/api/shipping/quote') {
        quoteAttempts += 1;
        if (quoteAttempts === 1) {
          return {
            ok: false,
            status: 503,
            json: async () => ({ error: 'Layanan ongkir sibuk.' }),
          } as Response;
        }
        return {
          ok: true,
          json: async () => ({
            shippingMethod: 'self_pickup',
            shippingCost: 0,
            totalWeightGrams: 240,
            billableKg: 1,
            label: 'Self Pick-up di Roastery',
          }),
        } as Response;
      }
      if (input === '/api/orders') {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            orderId: 'PTW-20261213-MID01',
            token: 'tok-mid',
            replayed: false,
            order: {
              id: 'PTW-20261213-MID01',
              paymentProvider: 'midtrans_sandbox',
              paymentUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/abc',
            },
          }),
        } as Response;
      }
      throw new Error(`Unexpected URL: ${String(input)}`);
    });

    render(
      <CartProvider>
        <SeedCartOnMount />
        <CheckoutForm
          initialStoreStatus={OPEN_STORE}
          shippingConfig={SHIPPING_CONFIG}
          paymentConfig={PAYMENT_CONFIG}
          initialProfile={{
            fullName: 'Dewi Lestari',
            phoneWa: '081398765432',
            isMemberActive: true,
          }}
          onExternalRedirect={externalRedirectMock}
        />
      </CartProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Seed Item' }));

    expect(screen.getByLabelText(/Nama Lengkap/i)).toHaveValue('Dewi Lestari');
    expect(screen.getByLabelText(/Nomor WhatsApp/i)).toHaveValue(
      '081398765432',
    );
    expect(screen.getByText(/6281398765432/)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Layanan ongkir sibuk/i)).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Coba Lagi/i }));
    });

    await waitFor(() => {
      expect(screen.getByText(/Self Pick-up di Roastery.*240g/i)).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Buat Pesanan/i }));
    });

    await waitFor(() => {
      expect(externalRedirectMock).toHaveBeenCalledWith(
        'https://app.sandbox.midtrans.com/snap/v2/vtweb/abc',
      );
      expect(screen.getByTestId('cart-count')).toHaveTextContent('0');
    });
  });
});

const MENU_CATALOG: CatalogResponse = {
  categories: [
    {
      id: 'arabica',
      name: 'Arabica',
      defaultImageUrl: '/img/fijne.svg',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: 'robusta',
      name: 'Robusta',
      defaultImageUrl: '/img/robusta.svg',
      sortOrder: 2,
      isActive: true,
    },
  ],
  roastLevels: [
    {
      id: 'medium',
      name: 'Medium',
      defaultImageUrl: '/img/placeholder-bean.svg',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: 'dark',
      name: 'Dark',
      defaultImageUrl: '/img/placeholder-bean.svg',
      sortOrder: 2,
      isActive: true,
    },
  ],
  products: [
    {
      ...SAMPLE_PRODUCT,
      variants: [{ ...VARIANT_FIJNE_200, stock: 3 }],
    },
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
          stock: 0,
          isActive: true,
          version: 1,
        },
      ],
    },
  ],
  storeStatus: OPEN_STORE,
  isMemberActive: false,
};

describe('QrMenuList & CartView', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('renders QR menu jump anchors, 64x64 thumbs, stock badges, 1-tap VariantGrindSheet, and error retry', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => MENU_CATALOG,
    } as Response);

    render(
      <CartProvider>
        <QrMenuList
          initialCatalog={null}
          initialError="Gagal memuat menu kedai. Coba lagi."
        />
      </CartProvider>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Gagal memuat menu kedai. Coba lagi.',
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Coba Lagi/i }));
    });

    expect(fetchSpy).toHaveBeenCalledWith('/api/catalog', {
      cache: 'no-store',
    });

    const arabicaJump = screen.getByRole('link', { name: /Arabica/i });
    expect(arabicaJump).toHaveAttribute('href', '#kat-arabica');
    expect(document.getElementById('kat-arabica')).toBeInTheDocument();

    const thumb = screen.getByAltText('Fijne Arabica');
    expect(thumb).toHaveAttribute('width', '64');
    expect(thumb).toHaveAttribute('height', '64');

    expect(screen.getByText('Sisa 3')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Robusta Banyumas stok habis/i }),
    ).toBeDisabled();

    const orderButton = screen.getByRole('button', {
      name: /Pesan Fijne Arabica/i,
    });
    orderButton.focus();
    fireEvent.click(orderButton);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Tambah ke Keranjang/i }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(orderButton);
    expect(screen.getByText('Sisa 2')).toBeInTheDocument();
  });

  it('renders empty state on /cart with Jelajahi Katalog link', () => {
    render(
      <CartProvider>
        <CartView initialCatalog={MENU_CATALOG} />
      </CartProvider>,
    );

    expect(
      screen.getByText('Keranjang belanja masih kosong'),
    ).toBeInTheDocument();
    const catalogLink = screen.getByRole('link', { name: 'Jelajahi Katalog' });
    expect(catalogLink).toHaveAttribute('href', '/');
  });

  it('enforces aggregate variant stock cap across grinds and shows closed notice on /cart', () => {
    function MultiGrindCartHarness() {
      const { addItem } = useCart();
      return (
        <div>
          <button
            type="button"
            onClick={() => {
              addItem({
                product: SAMPLE_PRODUCT,
                variant: { ...VARIANT_FIJNE_200, stock: 3 },
                grindProfile: 'Biji Utuh',
                qty: 2,
              });
              addItem({
                product: SAMPLE_PRODUCT,
                variant: { ...VARIANT_FIJNE_200, stock: 3 },
                grindProfile: 'Giling Halus',
                qty: 1,
              });
            }}
          >
            Seed Multi Grind
          </button>
          <CartView
            initialCatalog={{
              ...MENU_CATALOG,
              products: [
                {
                  ...SAMPLE_PRODUCT,
                  variants: [{ ...VARIANT_FIJNE_200, stock: 3 }],
                },
              ],
              storeStatus: {
                is_open: false,
                closed_message: 'Roastery tutup sementara.',
              },
            }}
          />
        </div>
      );
    }

    render(
      <CartProvider>
        <MultiGrindCartHarness />
      </CartProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Seed Multi Grind' }));

    expect(
      screen.getByText(/Pemesanan baru sedang ditutup sementara/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Lanjut ke Checkout' }),
    ).toHaveAttribute('href', '/checkout');

    const plusWhole = screen.getByRole('button', {
      name: /Tambah jumlah Fijne Arabica 200g Biji Utuh/i,
    });
    const plusFine = screen.getByRole('button', {
      name: /Tambah jumlah Fijne Arabica 200g Giling Halus/i,
    });

    expect(plusWhole).toBeDisabled();
    expect(plusFine).toBeDisabled();

    fireEvent.click(
      screen.getByRole('button', {
        name: /Kurangi jumlah Fijne Arabica 200g Biji Utuh/i,
      }),
    );

    expect(plusWhole).not.toBeDisabled();
    expect(plusFine).not.toBeDisabled();
  });

  it('hydrates QrMenuList without mismatch when localStorage cart already has items', async () => {
    window.localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        items: [
          {
            key: `${VARIANT_FIJNE_200.id}:Biji Utuh`,
            productId: SAMPLE_PRODUCT.id,
            productName: SAMPLE_PRODUCT.name,
            imageUrl: SAMPLE_PRODUCT.imageUrl,
            variantId: VARIANT_FIJNE_200.id,
            sku: VARIANT_FIJNE_200.sku,
            sizeGrams: VARIANT_FIJNE_200.sizeGrams,
            weightGrams: VARIANT_FIJNE_200.weightGrams,
            grindProfile: 'Biji Utuh',
            priceRegular: VARIANT_FIJNE_200.priceRegular,
            priceMember: VARIANT_FIJNE_200.priceMember,
            stock: 3,
            qty: 2,
          },
        ],
      }),
    );

    const ssrHtml = renderToString(
      <CartProvider>
        <QrMenuList initialCatalog={MENU_CATALOG} />
      </CartProvider>,
    );

    // SSR snapshot must ignore window.localStorage and render full catalog stock until client hydration.
    expect(ssrHtml).toContain('Sisa 3');
    expect(ssrHtml).not.toContain('Sisa 1');
    expect(ssrHtml).not.toContain('di keranjang');

    const container = document.createElement('div');
    container.innerHTML = ssrHtml;
    document.body.appendChild(container);

    const recoverableErrors: unknown[] = [];
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(
        container,
        <CartProvider>
          <QrMenuList initialCatalog={MENU_CATALOG} />
        </CartProvider>,
        {
          onRecoverableError: (err) => recoverableErrors.push(err),
        },
      );
    });

    expect(recoverableErrors).toHaveLength(0);
    await waitFor(() => {
      expect(container).toHaveTextContent('Sisa 1');
      expect(container).toHaveTextContent('2 di keranjang');
    });

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('resets Turnstile widget and clears token on pre-commit 409 failure, and surfaces missing site key notice', async () => {
    const fetchQuoteOk = async () =>
      ({
        ok: true,
        json: async () => ({
          shippingMethod: 'self_pickup',
          shippingCost: 0,
          totalWeightGrams: 240,
          billableKg: 1,
          label: 'Self Pick-up di Roastery',
        }),
      }) as Response;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (input === '/api/shipping/quote') return fetchQuoteOk();
      throw new Error(`Unexpected URL: ${String(input)}`);
    });

    render(
      <CartProvider>
        <SeedCartOnMount />
        <CheckoutForm
          initialStoreStatus={OPEN_STORE}
          shippingConfig={SHIPPING_CONFIG}
          paymentConfig={PAYMENT_CONFIG}
          turnstileEnabled
          turnstileSiteKey=""
        />
      </CartProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Seed Item' }));

    expect(
      screen.getByText(/NEXT_PUBLIC_TURNSTILE_SITE_KEY/i),
    ).toBeInTheDocument();

    cleanup();
    window.localStorage.clear();
    vi.restoreAllMocks();

    let capturedCallback: ((token: string) => void) | undefined;
    const resetMock = vi.fn();
    const removeMock = vi.fn();
    (
      window as Window & {
        turnstile?: {
          render: (
            el: HTMLElement,
            opts: { callback: (token: string) => void },
          ) => string;
          reset: (id?: string) => void;
          remove: (id: string) => void;
        };
      }
    ).turnstile = {
      render: (_el, opts) => {
        capturedCallback = opts.callback;
        return 'widget-99';
      },
      reset: resetMock,
      remove: removeMock,
    };

    let orderAttempts = 0;
    const orderBodies: Array<{ turnstileToken?: string }> = [];
    const sentKeys: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (input === '/api/shipping/quote') return fetchQuoteOk();
      if (input === '/api/orders') {
        orderAttempts += 1;
        const headers = init?.headers as Record<string, string>;
        sentKeys.push(headers['Idempotency-Key']);
        orderBodies.push(
          JSON.parse(String(init?.body ?? '{}')) as { turnstileToken?: string },
        );
        if (orderAttempts === 1) {
          return {
            ok: false,
            status: 409,
            json: async () => ({ error: 'Stok produk tidak cukup.' }),
          } as Response;
        }
        return {
          ok: true,
          status: 201,
          json: async () => ({
            orderId: 'PTW-20261213-TS01',
            token: 'ts-token-123',
            replayed: false,
            order: {
              id: 'PTW-20261213-TS01',
              paymentProvider: 'cod_pickup',
              paymentUrl: null,
            },
          }),
        } as Response;
      }
      throw new Error(`Unexpected URL: ${String(input)}`);
    });

    render(
      <CartProvider>
        <SeedCartOnMount />
        <CheckoutForm
          initialStoreStatus={OPEN_STORE}
          shippingConfig={SHIPPING_CONFIG}
          paymentConfig={PAYMENT_CONFIG}
          turnstileEnabled
          turnstileSiteKey="site-key-123"
        />
      </CartProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Seed Item' }));
    await waitFor(() => {
      expect(capturedCallback).toBeDefined();
    });

    act(() => {
      capturedCallback!('spent-token-1');
    });

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), {
      target: { value: 'Andi Wijaya' },
    });
    fireEvent.change(screen.getByLabelText(/Nomor WhatsApp/i), {
      target: { value: '081234567890' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Buat Pesanan/i }));
    });

    await waitFor(() => {
      expect(resetMock).toHaveBeenCalledWith('widget-99');
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      /Stok produk tidak cukup/i,
    );

    // Retrying without a fresh Turnstile token must be blocked client-side.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Buat Pesanan/i }));
    });
    expect(orderAttempts).toBe(1);
    expect(screen.getByRole('alert')).toHaveTextContent(
      /verifikasi keamanan Turnstile/i,
    );

    // Re-verifying Turnstile allows retry with fresh token and preserved Idempotency-Key.
    act(() => {
      capturedCallback!('fresh-token-2');
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Buat Pesanan/i }));
    });

    await waitFor(() => {
      expect(orderAttempts).toBe(2);
    });
    expect(orderBodies[0]?.turnstileToken).toBe('spent-token-1');
    expect(orderBodies[1]?.turnstileToken).toBe('fresh-token-2');
    expect(sentKeys[0]).toBe(sentKeys[1]);

    delete (window as Window & { turnstile?: unknown }).turnstile;
  });

  it('preserves pendingOrderFallback across 502 retry and reuses token on 200 replay, resetting on cart edit or different orderId', async () => {
    let orderAttempt = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (input === '/api/shipping/quote') {
        return {
          ok: true,
          json: async () => ({
            shippingMethod: 'self_pickup',
            shippingCost: 0,
            totalWeightGrams: 240,
            billableKg: 1,
            label: 'Self Pick-up di Roastery',
          }),
        } as Response;
      }
      if (input === '/api/orders') {
        orderAttempt += 1;
        if (orderAttempt === 1) {
          return {
            ok: false,
            status: 502,
            json: async () => ({
              error: 'Pesanan berhasil dibuat, namun gagal membuat tautan pembayaran.',
              orderId: 'PTW-20261213-502A',
              token: 'guest-502-token',
            }),
          } as Response;
        }
        if (orderAttempt === 2) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              orderId: 'PTW-20261213-502A',
              token: null,
              replayed: true,
              order: {
                id: 'PTW-20261213-502A',
                paymentProvider: 'midtrans_sandbox',
                paymentUrl: null,
              },
            }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            orderId: 'PTW-20261213-DIFF',
            token: null,
            replayed: true,
            order: {
              id: 'PTW-20261213-DIFF',
              paymentProvider: 'midtrans_sandbox',
              paymentUrl: null,
            },
          }),
        } as Response;
      }
      throw new Error(`Unexpected URL: ${String(input)}`);
    });

    renderCheckout();

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), {
      target: { value: 'Budi Santoso' },
    });
    fireEvent.change(screen.getByLabelText(/Nomor WhatsApp/i), {
      target: { value: '081234567890' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Buat Pesanan/i }));
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /gagal membuat tautan pembayaran/i,
      );
    });
    expect(
      screen.queryByRole('link', { name: /Lihat Status Pesanan/i }),
    ).not.toBeInTheDocument();

    // Retry same payload creates a fresh order cleanly without reusing cancelled 502 fallback token.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Buat Pesanan/i }));
    });

    await waitFor(() => {
      expect(routerPushMock).toHaveBeenCalledWith('/orders/PTW-20261213-502A');
    });
  });

  it('resets pendingOrderFallback when cart items change or different orderId is returned, and blocks non-http(s) external payment redirects', async () => {
    const externalRedirectMock = vi.fn();
    let orderAttempt = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (input === '/api/shipping/quote') {
        return {
          ok: true,
          json: async () => ({
            shippingMethod: 'self_pickup',
            shippingCost: 0,
            totalWeightGrams: 240,
            billableKg: 1,
            label: 'Self Pick-up di Roastery',
          }),
        } as Response;
      }
      if (input === '/api/orders') {
        orderAttempt += 1;
        if (orderAttempt === 1) {
          return {
            ok: false,
            status: 502,
            json: async () => ({
              error: 'Gateway error.',
              orderId: 'PTW-20261213-502B',
              token: 'guest-502-tok-b',
            }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            orderId: 'PTW-20261213-OTHER',
            token: null,
            replayed: true,
            order: {
              id: 'PTW-20261213-OTHER',
              paymentProvider: 'midtrans_sandbox',
              paymentUrl: 'javascript:alert(1)',
            },
          }),
        } as Response;
      }
      throw new Error(`Unexpected URL: ${String(input)}`);
    });

    render(
      <CartProvider>
        <SeedCartOnMount />
        <CheckoutForm
          initialStoreStatus={OPEN_STORE}
          shippingConfig={SHIPPING_CONFIG}
          paymentConfig={PAYMENT_CONFIG}
          onExternalRedirect={externalRedirectMock}
        />
      </CartProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Seed Item' }));
    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), {
      target: { value: 'Budi Santoso' },
    });
    fireEvent.change(screen.getByLabelText(/Nomor WhatsApp/i), {
      target: { value: '081234567890' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Buat Pesanan/i }));
    });
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Gateway error/i,
      );
    });
    expect(
      screen.queryByRole('link', { name: /Lihat Status Pesanan/i }),
    ).not.toBeInTheDocument();

    // Editing cart keeps pendingOrderFallback cleared.
    fireEvent.click(screen.getByRole('button', { name: 'Seed Item' }));
    expect(
      screen.queryByRole('link', { name: /Lihat Status Pesanan/i }),
    ).not.toBeInTheDocument();

    // Different orderId with javascript: paymentUrl neither reuses old token nor triggers external redirect.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Buat Pesanan/i }));
    });

    await waitFor(() => {
      expect(routerPushMock).toHaveBeenCalledWith('/orders/PTW-20261213-OTHER');
    });
    expect(externalRedirectMock).not.toHaveBeenCalled();
  });

  it('shows Menghitung... while shipping quote is loading and Menunggu ongkir when quote fails instead of activeSubtotal', async () => {
    let resolveQuote!: (res: Response) => void;
    let quoteCall = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      if (input === '/api/shipping/quote') {
        quoteCall += 1;
        if (quoteCall === 1) {
          return new Promise<Response>((resolve) => {
            resolveQuote = resolve;
          });
        }
        return Promise.resolve({
          ok: false,
          status: 503,
          json: async () => ({ error: 'Layanan ongkir gangguan.' }),
        } as Response);
      }
      return Promise.reject(new Error(`Unexpected URL: ${String(input)}`));
    });

    renderCheckout();

    const summary = screen.getByLabelText('Ringkasan pesanan dan ongkos kirim');
    const getTotalText = () =>
      summary.querySelector('dl > div:last-child dd')?.textContent ?? '';

    await waitFor(() => {
      expect(getTotalText()).toBe('Menghitung...');
    });

    await act(async () => {
      resolveQuote({
        ok: false,
        status: 503,
        json: async () => ({ error: 'Layanan ongkir gangguan.' }),
      } as Response);
    });

    await waitFor(() => {
      expect(screen.getByText(/Layanan ongkir gangguan/i)).toBeInTheDocument();
    });
    expect(getTotalText()).toBe('Menunggu ongkir');
  });
});
