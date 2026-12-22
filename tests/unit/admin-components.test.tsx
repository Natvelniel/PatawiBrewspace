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
import { AdminBetaLogsClient } from '@/components/admin/AdminBetaLogsClient';
import { AdminMembersClient } from '@/components/admin/AdminMembersClient';
import { AdminOverviewClient } from '@/components/admin/AdminOverviewClient';
import { AdminSkeleton } from '@/components/admin/AdminSkeleton';
import { AdminProductsClient } from '@/components/admin/AdminProductsClient';
import { AdminStockLogsClient } from '@/components/admin/AdminStockLogsClient';
import { OrderTransitionModal } from '@/components/admin/OrderTransitionModal';
import { OrdersTable } from '@/components/admin/OrdersTable';
import { ProductEditorDrawer } from '@/components/admin/ProductEditorDrawer';
import { StockAdjustModal } from '@/components/admin/StockAdjustModal';
import { StoreTogglePanel } from '@/components/admin/StoreTogglePanel';
import { AdminShell } from '@/components/layout/AdminShell';
import type {
  AdminMemberDto,
  AdminOverviewDto,
  AdminProductDto,
  CategoryDto,
  NotificationLogDto,
  OrderDetail,
  RoastLevelDto,
  StockMovementDto,
} from '@/lib/types/domain';

const {
  mockPathname,
  routerRefreshMock,
  notFoundMock,
  resolveAdminPageAccessMock,
  isBetaLogsEnabledMock,
} = vi.hoisted(() => ({
  mockPathname: vi.fn(() => '/admin'),
  routerRefreshMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  resolveAdminPageAccessMock: vi.fn(),
  isBetaLogsEnabledMock: vi.fn(() => true),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname(),
  useRouter: () => ({
    push: vi.fn(),
    refresh: routerRefreshMock,
    prefetch: vi.fn(),
  }),
  notFound: () => notFoundMock(),
}));

vi.mock('@/lib/auth/admin-page', () => ({
  resolveAdminPageAccess: () => resolveAdminPageAccessMock(),
  isBetaLogsEnabled: () => isBetaLogsEnabledMock(),
}));

import AdminLayout from '@/app/admin/layout';
import AdminBetaLogsPage from '@/app/admin/beta-logs/page';

const CATEGORIES: CategoryDto[] = [
  {
    id: 'arabica',
    name: 'Arabica',
    defaultImageUrl: '/img/fijne.svg',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'blend',
    name: 'House Blend',
    defaultImageUrl: '/img/mazzel.svg',
    sortOrder: 2,
    isActive: true,
  },
];

const ROAST_LEVELS: RoastLevelDto[] = [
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
];

function makeProduct(overrides: Partial<AdminProductDto> = {}): AdminProductDto {
  return {
    id: 'fijne-arabica',
    categoryId: 'arabica',
    roastId: 'medium',
    name: 'Fijne Arabica',
    description: 'Single origin Jawa Tengah.',
    tastingNotes: 'Karamel manis, aprikot',
    imageUrl: '/img/fijne.svg',
    isActive: true,
    version: 3,
    deletedAt: null,
    variants: [
      {
        id: '11111111-1111-4111-8111-000000000001',
        productId: 'fijne-arabica',
        sku: 'PTW-FIJ-200',
        sizeGrams: 200,
        weightGrams: 240,
        priceRegular: 85000,
        priceMember: 72000,
        stock: 14,
        isActive: true,
        version: 2,
      },
    ],
    ...overrides,
  };
}

function makeOrder(overrides: Partial<OrderDetail> = {}): OrderDetail {
  return {
    id: 'PTW-20261213-001',
    userId: null,
    customerName: 'Budi Santoso',
    customerWa: '6281234567890',
    shippingMethod: 'expedition',
    shippingAddress: 'Jl. Jenderal Soedirman No. 12, Purwokerto',
    shippingAreaCode: 'jateng',
    courierName: null,
    trackingNumber: null,
    isMemberPricing: false,
    subtotal: 170000,
    shippingCost: 14000,
    discountTotal: 0,
    grandTotal: 184000,
    status: 'Diproses',
    paymentStatus: 'paid',
    paymentProvider: 'simulator',
    paymentRef: 'SIM-001',
    paymentUrl: null,
    expiresAt: null,
    paidAt: '2026-12-13T02:00:00.000Z',
    note: '',
    cancelReason: null,
    createdAt: '2026-12-13T01:30:00.000Z',
    updatedAt: '2026-12-13T02:00:00.000Z',
    items: [
      {
        id: 'oi-1',
        productId: 'fijne-arabica',
        variantId: '11111111-1111-4111-8111-000000000001',
        productNameSnapshot: 'Fijne Arabica',
        sizeGramsSnapshot: 200,
        grindProfile: 'Biji Utuh',
        qty: 2,
        unitPrice: 85000,
        lineTotal: 170000,
      },
    ],
    ...overrides,
  };
}

describe('AdminShell navigation, collapse, beta logs gate, and mobile Escape drawer', () => {
  beforeEach(() => {
    mockPathname.mockReturnValue('/admin/orders');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('hides Beta Logs nav group when showBetaLogs is false and renders it when true', () => {
    const { rerender } = render(
      <AdminShell showBetaLogs={false} adminEmail="admin@patawi.id">
        <div>Konten Admin</div>
      </AdminShell>,
    );

    expect(screen.getByText('Operasional')).toBeInTheDocument();
    expect(screen.getByText('Katalog')).toBeInTheDocument();
    expect(screen.getByText('Pelanggan')).toBeInTheDocument();
    expect(screen.queryByText('Staging')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /Log Notifikasi Beta/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Lihat Toko/i }),
    ).toHaveAttribute('href', '/');

    rerender(
      <AdminShell showBetaLogs={true} adminEmail="admin@patawi.id">
        <div>Konten Admin</div>
      </AdminShell>,
    );

    expect(screen.getByText('Staging')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Log Notifikasi Beta/i }),
    ).toHaveAttribute('href', '/admin/beta-logs');
  });

  it('toggles desktop rail collapse with aria-expanded and keeps active link marker', () => {
    render(
      <AdminShell showBetaLogs={true}>
        <div>Konten</div>
      </AdminShell>,
    );

    const collapseBtn = screen.getByRole('button', {
      name: /Ciutkan bilah samping|Perluas bilah samping/i,
    });
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');

    const activeOrdersLink = screen.getByRole('link', { name: 'Pesanan' });
    expect(activeOrdersLink).toHaveAttribute('aria-current', 'page');
    expect(activeOrdersLink.className).toContain('ring-1');
    expect(activeOrdersLink.className).not.toContain('border-l');

    fireEvent.click(collapseBtn);
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'false');

    const collapsedActiveLink = screen.getByRole('link', { name: 'Pesanan' });
    expect(collapsedActiveLink).toHaveAttribute('aria-current', 'page');
    expect(collapsedActiveLink.className).toContain('ring-1');
    expect(collapsedActiveLink.className).not.toContain('border-l');
  });

  it('opens mobile drawer dialog, closes on Escape, and restores focus to trigger', async () => {
    render(
      <AdminShell showBetaLogs={false}>
        <div>Konten</div>
      </AdminShell>,
    );

    const mobileTrigger = screen.getByRole('button', {
      name: /Buka menu navigasi admin/i,
    });
    mobileTrigger.focus();
    fireEvent.click(mobileTrigger);

    const dialog = screen.getByRole('dialog', { name: /Navigasi Admin/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Navigasi Admin/i }),
      ).not.toBeInTheDocument();
    });
    expect(document.activeElement).toBe(mobileTrigger);
  });
});

describe('ProductEditorDrawer (BUG-04 invariant: no editable stock field)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('never renders an editable stock input and submits create payload without stock', async () => {
    const createdProduct = makeProduct({ id: 'gayo-honey', version: 1 });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ product: createdProduct }),
    } as Response);
    const onSaved = vi.fn();

    const { container } = render(
      <ProductEditorDrawer
        open={true}
        product={null}
        categories={CATEGORIES}
        roastLevels={ROAST_LEVELS}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );

    expect(container.querySelector('input[name="stock"]')).toBeNull();
    expect(screen.queryByLabelText(/^Stok$/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Jumlah Stok/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Nama Produk/i), {
      target: { value: 'Gayo Honey' },
    });
    fireEvent.change(screen.getByLabelText(/URL Gambar/i), {
      target: { value: '/img/fijne.svg' },
    });
    fireEvent.change(screen.getByLabelText(/SKU Varian/i), {
      target: { value: 'PTW-GAY-200' },
    });
    fireEvent.change(screen.getByLabelText(/Ukuran Kemasan \(gram\)/i), {
      target: { value: '200' },
    });
    fireEvent.change(screen.getByLabelText(/Berat Kirim \(gram\)/i), {
      target: { value: '240' },
    });
    fireEvent.change(screen.getByLabelText(/Harga Regular/i), {
      target: { value: '95000' },
    });
    fireEvent.change(screen.getByLabelText(/Harga Member/i), {
      target: { value: '82000' },
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Simpan Produk Baru/i }),
      );
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('/api/admin/products');
    expect(init?.method).toBe('POST');

    const sentPayload = JSON.parse(String(init?.body ?? '{}')) as {
      variants: Array<Record<string, unknown>>;
    };
    expect(sentPayload.variants).toHaveLength(1);
    expect('stock' in sentPayload.variants[0]).toBe(false);
    expect(onSaved).toHaveBeenCalledWith(createdProduct, 'create');
  });

  it('rejects 1-character slugId client-side before calling fetch', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    render(
      <ProductEditorDrawer
        open={true}
        product={null}
        categories={CATEGORIES}
        roastLevels={ROAST_LEVELS}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Nama Produk/i), {
      target: { value: 'Gayo Honey' },
    });
    fireEvent.change(screen.getByLabelText(/Slug ID Produk/i), {
      target: { value: 'a' },
    });
    fireEvent.change(screen.getByLabelText(/URL Gambar/i), {
      target: { value: '/img/fijne.svg' },
    });
    fireEvent.change(screen.getByLabelText(/SKU Varian/i), {
      target: { value: 'PTW-GAY-200' },
    });
    fireEvent.change(screen.getByLabelText(/Harga Regular/i), {
      target: { value: '95000' },
    });
    fireEvent.change(screen.getByLabelText(/Harga Member/i), {
      target: { value: '82000' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Simpan Produk Baru/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      /Slug ID produk harus 2 hingga 80 karakter/i,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('carries version on edit without stock field and surfaces 409 optimistic lock conflict', async () => {
    const existingProduct = makeProduct();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({
        error: 'Konflik versi produk: data telah diperbarui oleh admin lain.',
      }),
    } as Response);

    const { container } = render(
      <ProductEditorDrawer
        open={true}
        product={existingProduct}
        categories={CATEGORIES}
        roastLevels={ROAST_LEVELS}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(container.querySelector('input[name="stock"]')).toBeNull();
    expect(screen.getByText(/Stok saat ini: 14/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Nama Produk/i), {
      target: { value: 'Fijne Arabica Reserve' },
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Simpan Perubahan/i }),
      );
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/admin/products',
      expect.objectContaining({ method: 'PUT' }),
    );
    const sentPayload = JSON.parse(
      String(fetchSpy.mock.calls[0]?.[1]?.body ?? '{}'),
    ) as {
      id: string;
      version: number;
      variants: Array<Record<string, unknown>>;
    };
    expect(sentPayload.id).toBe('fijne-arabica');
    expect(sentPayload.version).toBe(3);
    expect(sentPayload.variants[0]?.version).toBe(2);
    expect('stock' in sentPayload.variants[0]).toBe(false);

    expect(screen.getByRole('alert')).toHaveTextContent(/Konflik versi produk/i);
  });
});

describe('StockAdjustModal validation and PATCH submission', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('blocks delta = 0, empty note, and negative resulting stock before calling fetch, then submits valid delta', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        variant: { ...makeProduct().variants[0], stock: 19 },
        movement: {
          id: 'mov-1',
          variantId: '11111111-1111-4111-8111-000000000001',
          orderId: null,
          delta: 5,
          balanceAfter: 19,
          reason: 'admin_adjust',
          note: 'Batch sangrai pagi',
          actorId: 'admin-1',
          createdAt: '2026-12-13T03:00:00.000Z',
        },
      }),
    } as Response);
    const onAdjusted = vi.fn();

    render(
      <StockAdjustModal
        target={{
          variantId: '11111111-1111-4111-8111-000000000001',
          productName: 'Fijne Arabica',
          sku: 'PTW-FIJ-200',
          sizeGrams: 200,
          currentStock: 14,
        }}
        onClose={vi.fn()}
        onAdjusted={onAdjusted}
      />,
    );

    const deltaInput = screen.getByLabelText(/Perubahan Stok/i);
    const noteInput = screen.getByLabelText(/Catatan Mutasi/i);
    const submitBtn = screen.getByRole('button', { name: /Simpan Penyesuaian/i });

    fireEvent.change(deltaInput, { target: { value: '0' } });
    fireEvent.change(noteInput, { target: { value: 'Koreksi stok' } });
    fireEvent.click(submitBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/tidak boleh 0/i);
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.change(deltaInput, { target: { value: '-20' } });
    fireEvent.click(submitBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/kurang dari 0/i);
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.change(deltaInput, { target: { value: '5' } });
    fireEvent.change(noteInput, { target: { value: '   ' } });
    fireEvent.click(submitBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/wajib diisi/i);
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.change(noteInput, { target: { value: 'Batch sangrai pagi' } });
    await act(async () => {
      fireEvent.click(submitBtn);
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/admin/variants/11111111-1111-4111-8111-000000000001/stock',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          delta: 5,
          reason: 'admin_adjust',
          note: 'Batch sangrai pagi',
        }),
      }),
    );
    expect(onAdjusted).toHaveBeenCalledTimes(1);
  });
});

describe('OrderTransitionModal validation & OrdersTable state-machine guardrails', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('blocks Dikirim without trackingNumber or courierName and submits when both are filled', async () => {
    const order = makeOrder({ status: 'Diproses' });
    const updatedOrder = makeOrder({
      status: 'Dikirim',
      courierName: 'JNE Reguler',
      trackingNumber: 'JNE99887766',
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ order: updatedOrder }),
    } as Response);
    const onUpdated = vi.fn();

    render(
      <OrderTransitionModal
        order={order}
        targetStatus="Dikirim"
        onClose={vi.fn()}
        onUpdated={onUpdated}
      />,
    );

    const submitBtn = screen.getByRole('button', {
      name: /Konfirmasi Pengiriman/i,
    });

    fireEvent.change(screen.getByLabelText(/Nama Kurir/i), {
      target: { value: 'JNE Reguler' },
    });
    fireEvent.click(submitBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/Nomor resi wajib/i);
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Nomor Resi/i), {
      target: { value: 'JNE99887766' },
    });
    await act(async () => {
      fireEvent.click(submitBtn);
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/admin/orders/PTW-20261213-001/status',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          status: 'Dikirim',
          courierName: 'JNE Reguler',
          trackingNumber: 'JNE99887766',
        }),
      }),
    );
    expect(onUpdated).toHaveBeenCalledWith(updatedOrder);
  });

  it('blocks Dibatalkan without cancelReason and displays restock warning', async () => {
    const order = makeOrder({ status: 'Baru' });
    const cancelledOrder = makeOrder({
      status: 'Dibatalkan',
      cancelReason: 'Permintaan pelanggan via WhatsApp',
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ order: cancelledOrder }),
    } as Response);
    const onUpdated = vi.fn();

    render(
      <OrderTransitionModal
        order={order}
        targetStatus="Dibatalkan"
        onClose={vi.fn()}
        onUpdated={onUpdated}
      />,
    );

    expect(
      screen.getByText(/Stok akan otomatis dikembalikan ke inventaris/i),
    ).toBeInTheDocument();

    const submitBtn = screen.getByRole('button', {
      name: /Konfirmasi Pembatalan/i,
    });
    fireEvent.click(submitBtn);

    expect(screen.getByRole('alert')).toHaveTextContent(
      /Alasan pembatalan wajib diisi/i,
    );
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Alasan Pembatalan/i), {
      target: { value: 'Permintaan pelanggan via WhatsApp' },
    });
    await act(async () => {
      fireEvent.click(submitBtn);
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/admin/orders/PTW-20261213-001/status',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          status: 'Dibatalkan',
          cancelReason: 'Permintaan pelanggan via WhatsApp',
        }),
      }),
    );
    expect(onUpdated).toHaveBeenCalledWith(cancelledOrder);
  });

  it('OrdersTable renders MEMBER/REGULAR + PAID/UNPAID badges and constrains actions to ALLOWED_TRANSITIONS', () => {
    const memberBaru = makeOrder({
      id: 'PTW-MEM-001',
      status: 'Baru',
      paymentStatus: 'paid',
      isMemberPricing: true,
    });
    const regularDone = makeOrder({
      id: 'PTW-REG-002',
      status: 'Selesai',
      paymentStatus: 'paid',
      isMemberPricing: false,
    });
    const unpaidWait = makeOrder({
      id: 'PTW-WAIT-003',
      status: 'Menunggu Pembayaran',
      paymentStatus: 'unpaid',
      isMemberPricing: false,
    });

    render(
      <OrdersTable
        initialOrders={[memberBaru, regularDone, unpaidWait]}
        initialNextCursor={null}
      />,
    );

    expect(screen.getByText('MEMBER')).toBeInTheDocument();
    expect(screen.getAllByText('REGULAR')).toHaveLength(2);
    expect(screen.getAllByText('PAID')).toHaveLength(2);
    expect(screen.getByText('UNPAID')).toBeInTheDocument();

    expect(
      screen.getByRole('button', { name: /Diproses untuk PTW-MEM-001/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /untuk PTW-REG-002/i }),
    ).not.toBeInTheDocument();
  });
});

describe('StoreTogglePanel', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('toggles store switch and saves settings via PATCH /api/admin/settings', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        storeStatus: {
          is_open: false,
          closed_message: 'Sedang full roasting, buka pukul 14.00',
        },
      }),
    } as Response);

    render(
      <StoreTogglePanel
        initialStatus={{
          is_open: true,
          closed_message: 'Roastery sedang tutup sementara.',
        }}
      />,
    );

    const toggle = screen.getByRole('switch', { name: /Status Toko/i });
    expect(toggle).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    fireEvent.change(screen.getByLabelText(/Pesan Saat Toko Tutup/i), {
      target: { value: 'Sedang full roasting, buka pukul 14.00' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Simpan Status/i }));
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/admin/settings',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          storeStatus: {
            is_open: false,
            closed_message: 'Sedang full roasting, buka pukul 14.00',
          },
        }),
      }),
    );
    expect(screen.getByRole('status')).toHaveTextContent(/berhasil/i);
  });

  it('syncs switch state and closed_message when initialStatus updates on rerender', () => {
    const { rerender } = render(
      <StoreTogglePanel
        initialStatus={{
          is_open: true,
          closed_message: 'Roastery sedang tutup sementara.',
        }}
      />,
    );

    const toggle = screen.getByRole('switch', { name: /Status Toko/i });
    const messageInput = screen.getByLabelText(/Pesan Saat Toko Tutup/i);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(messageInput).toHaveValue('Roastery sedang tutup sementara.');

    rerender(
      <StoreTogglePanel
        initialStatus={{
          is_open: false,
          closed_message: 'Sedang sangrai batch sore, buka pukul 16.00',
        }}
      />,
    );

    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(messageInput).toHaveValue(
      'Sedang sangrai batch sore, buka pukul 16.00',
    );
  });
});

describe('Admin Overview, Products, Stock Logs, Members, Beta Logs & Auth Gate', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    notFoundMock.mockClear();
    resolveAdminPageAccessMock.mockReset();
    isBetaLogsEnabledMock.mockReset();
    isBetaLogsEnabledMock.mockReturnValue(true);
  });

  it('AdminOverviewClient renders queues, today summary, low-stock list, and opens quick StockAdjustModal', async () => {
    const overview: AdminOverviewDto = {
      pendingOrdersCount: 3,
      processingOrdersCount: 2,
      pendingMembersCount: 1,
      todayOrderCount: 5,
      todayPaidRevenue: 485000,
      storeStatus: {
        is_open: true,
        closed_message: 'Sedang tutup sementara.',
      },
      lowStockVariants: [
        {
          id: '11111111-1111-4111-8111-000000000002',
          productId: 'fijne-arabica',
          productName: 'Fijne Arabica',
          sku: 'PTW-FIJ-500',
          sizeGrams: 500,
          stock: 3,
        },
      ],
    };

    render(<AdminOverviewClient initialOverview={overview} />);

    expect(
      screen.getByRole('link', { name: /Cek Antrean Baru/i }),
    ).toHaveAttribute('href', '/admin/orders?status=Baru');
    expect(
      screen.getByRole('link', { name: /Tinjau Member/i }),
    ).toHaveAttribute('href', '/admin/members?memberStatus=pending');
    expect(screen.getByText('5 pesanan')).toBeInTheDocument();
    expect(screen.getByText('Rp 485.000')).toBeInTheDocument();
    expect(screen.getByText('Sisa 3')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Adjust stok Fijne Arabica 500g/i }),
    );
    expect(
      screen.getByRole('dialog', { name: /Penyesuaian Stok Varian/i }),
    ).toBeInTheDocument();
  });

  it('AdminOverviewClient syncs StoreTogglePanel after Muat Ulang fetches updated storeStatus', async () => {
    const initialOverview: AdminOverviewDto = {
      pendingOrdersCount: 1,
      processingOrdersCount: 0,
      pendingMembersCount: 0,
      todayOrderCount: 1,
      todayPaidRevenue: 85000,
      storeStatus: {
        is_open: true,
        closed_message: 'Tutup sementara.',
      },
      lowStockVariants: [],
    };
    const refreshedOverview: AdminOverviewDto = {
      ...initialOverview,
      storeStatus: {
        is_open: false,
        closed_message: 'Tutup untuk maintenance mesin sangrai.',
      },
    };
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => refreshedOverview,
    } as Response);

    render(<AdminOverviewClient initialOverview={initialOverview} />);

    expect(screen.getByRole('switch', { name: /Status Toko/i })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Muat Ulang/i }));
    });

    expect(screen.getByRole('switch', { name: /Status Toko/i })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByLabelText(/Pesan Saat Toko Tutup/i)).toHaveValue(
      'Tutup untuk maintenance mesin sangrai.',
    );
  });

  it('AdminProductsClient confirms Arsipkan dialog and calls DELETE /api/admin/products/[id]', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 'fijne-arabica', isActive: false }),
    } as Response);

    render(
      <AdminProductsClient
        initialData={{
          products: [makeProduct()],
          categories: CATEGORIES,
          roastLevels: ROAST_LEVELS,
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Arsipkan Fijne Arabica' }));

    const dialog = screen.getByRole('dialog', { name: /Arsipkan Produk/i });
    expect(dialog).toHaveTextContent(/Pesanan historis yang sudah ada tetap terjaga/i);

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Ya, Arsipkan Produk/i }),
      );
    });

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/admin/products/fijne-arabica',
        { method: 'DELETE' },
      );
    });
    expect(screen.queryByText('Fijne Arabica')).not.toBeInTheDocument();
  });

  it('AdminProductsClient shows Diarsipkan badge without Arsipkan button, keeps includeDeleted toggles in sync during loading, and recovers image errors when imageUrl changes', async () => {
    const archivedProduct = makeProduct({
      id: 'kopi-arsip',
      name: 'Kopi Arsip',
      isActive: false,
      deletedAt: '2026-12-01T00:00:00.000Z',
      imageUrl: '/img/broken.svg',
    });
    const fixedProduct = makeProduct({
      id: 'kopi-arsip',
      name: 'Kopi Arsip',
      isActive: true,
      deletedAt: null,
      imageUrl: '/img/fijne.svg',
    });

    let resolveFirstFetch!: (res: Response) => void;
    let resolveSecondFetch!: (res: Response) => void;
    let fetchCount = 0;

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input) => {
        if (String(input).startsWith('/api/admin/products')) {
          fetchCount += 1;
          if (fetchCount === 1) {
            return new Promise<Response>((resolve) => {
              resolveFirstFetch = resolve;
            });
          }
          if (fetchCount === 2) {
            return new Promise<Response>((resolve) => {
              resolveSecondFetch = resolve;
            });
          }
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({ product: fixedProduct }),
          } as Response);
        }
        return Promise.reject(new Error(`Unexpected URL: ${String(input)}`));
      });

    render(
      <AdminProductsClient
        initialData={{
          products: [makeProduct({ imageUrl: '/img/broken-initial.svg' })],
          categories: CATEGORIES,
          roastLevels: ROAST_LEVELS,
        }}
      />,
    );

    // Simulate broken image error on initial product, then edit its imageUrl and verify immediate recovery.
    const initialImg = screen.getByAltText('Fijne Arabica');
    fireEvent.error(initialImg);
    expect(initialImg).toHaveAttribute('src', '/img/placeholder-bean.svg');

    // Toggle includeDeleted while previous fetch is still pending; second toggle must not be dropped.
    const checkbox = screen.getByLabelText(/Tampilkan produk yang diarsipkan/i);
    fireEvent.click(checkbox);
    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      '/api/admin/products?includeDeleted=true',
      expect.objectContaining({ cache: 'no-store' }),
    );

    fireEvent.click(checkbox);
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      '/api/admin/products',
      expect.objectContaining({ cache: 'no-store' }),
    );

    // Resolve stale first response late; second response wins with archived product displayed.
    await act(async () => {
      resolveFirstFetch({
        ok: true,
        status: 200,
        json: async () => ({
          products: [makeProduct()],
          categories: CATEGORIES,
          roastLevels: ROAST_LEVELS,
        }),
      } as Response);
    });
    await act(async () => {
      resolveSecondFetch({
        ok: true,
        status: 200,
        json: async () => ({
          products: [archivedProduct],
          categories: CATEGORIES,
          roastLevels: ROAST_LEVELS,
        }),
      } as Response);
    });

    expect(screen.getByText('Diarsipkan')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Arsipkan Kopi Arsip' }),
    ).not.toBeInTheDocument();

    // Update product imageUrl via editor drawer -> failedImages key changes so new URL renders immediately.
    fireEvent.click(screen.getByRole('button', { name: 'Edit Kopi Arsip' }));
    fireEvent.change(screen.getByLabelText(/URL Gambar/i), {
      target: { value: '/img/fijne.svg' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Simpan Perubahan/i }));
    });
    expect(screen.getByAltText('Kopi Arsip')).toHaveAttribute(
      'src',
      '/img/fijne.svg',
    );
  });

  it('AdminMembersClient normalizes non-standard memberTier to wholesale in select and PATCH payload', async () => {
    const legacyMember: AdminMemberDto = {
      id: '99999999-9999-4999-8999-999999999977',
      email: 'legacy@kedai.id',
      fullName: 'Dewi Legacy',
      phoneWa: '6281234567899',
      role: 'customer',
      memberStatus: 'pending',
      memberTier: 'b2b',
      businessName: 'Kedai Legacy',
      approvedBy: null,
      approvedAt: null,
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        member: {
          ...legacyMember,
          memberStatus: 'active',
          memberTier: 'wholesale',
        },
      }),
    } as Response);

    render(
      <AdminMembersClient
        initialItems={[legacyMember]}
        initialStatusFilter="all"
      />,
    );

    const tierSelect = screen.getByLabelText(/Pilih Tier untuk legacy@kedai\.id/i);
    expect(tierSelect).toHaveValue('wholesale');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Setujui Member' }));
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/admin/members/99999999-9999-4999-8999-999999999977',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ memberStatus: 'active', memberTier: 'wholesale' }),
      }),
    );
  });

  it('AdminMembersClient approves pending member and suspends active member', async () => {
    const pendingMember: AdminMemberDto = {
      id: '99999999-9999-4999-8999-999999999902',
      email: 'mitra@kedai.id',
      fullName: 'Raka Putra',
      phoneWa: '6281234567890',
      role: 'customer',
      memberStatus: 'pending',
      memberTier: 'regular',
      businessName: 'Kedai Seduh Raka',
      approvedBy: null,
      approvedAt: null,
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    };

    const approvedMember: AdminMemberDto = {
      ...pendingMember,
      memberStatus: 'active',
      memberTier: 'wholesale',
      approvedBy: 'admin-1',
      approvedAt: '2026-12-13T03:00:00.000Z',
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ member: approvedMember }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          member: { ...approvedMember, memberStatus: 'suspended' },
        }),
      } as Response);

    render(
      <AdminMembersClient
        initialItems={[pendingMember]}
        initialStatusFilter="all"
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Setujui Member' }));
    });

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      '/api/admin/members/99999999-9999-4999-8999-999999999902',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ memberStatus: 'active', memberTier: 'wholesale' }),
      }),
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Tangguhkan' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Yakin Tangguhkan?' }));
    });

    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      '/api/admin/members/99999999-9999-4999-8999-999999999902',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ memberStatus: 'suspended' }),
      }),
    );
  });

  it('AdminStockLogsClient and AdminBetaLogsClient render audit fields and load next cursor', async () => {
    const stockItem: StockMovementDto = {
      id: 'mov-1',
      variantId: '11111111-1111-4111-8111-000000000001',
      sku: 'PTW-FIJ-200',
      productName: 'Fijne Arabica',
      sizeGrams: 200,
      orderId: 'PTW-20261213-001',
      delta: -2,
      balanceAfter: 18,
      reason: 'order_reserve',
      note: 'Reservasi checkout',
      actorId: null,
      actorEmail: null,
      createdAt: '2026-12-13T02:00:00.000Z',
    };

    const betaItem: NotificationLogDto = {
      id: 'log-1',
      orderId: 'PTW-20261213-001',
      channel: 'whatsapp',
      driver: 'mock_preview',
      recipient: '6281234567890',
      templateKey: 'order_paid',
      messageBody: 'Halo Budi, pembayaran PTW-20261213-001 sudah diterima.',
      status: 'mock_preview',
      metadata: {},
      createdAt: '2026-12-13T02:05:00.000Z',
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ items: [], nextCursor: null }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ items: [], nextCursor: null }),
      } as Response);

    const { unmount } = render(
      <AdminStockLogsClient
        initialItems={[stockItem]}
        initialNextCursor="cur-stock-1"
      />,
    );

    expect(screen.getAllByText('-2').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('18').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('PTW-20261213-001').length).toBeGreaterThanOrEqual(1);

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Muat Lebih Banyak/i }),
      );
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/admin/stock-movements?limit=25&cursor=cur-stock-1',
      { cache: 'no-store' },
    );

    unmount();

    render(
      <AdminBetaLogsClient
        initialItems={[betaItem]}
        initialNextCursor="cur-beta-1"
      />,
    );
    expect(screen.getByText('6281234567890')).toBeInTheDocument();
    expect(
      screen.getByText('Halo Budi, pembayaran PTW-20261213-001 sudah diterima.'),
    ).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Muat Lebih Banyak/i }),
      );
    });
    expect(fetchSpy).toHaveBeenLastCalledWith(
      '/api/admin/beta-logs?limit=50&cursor=cur-beta-1',
      { cache: 'no-store' },
    );
  });

  it('AdminLayout hides admin shell/children for non-admins and AdminBetaLogsPage calls notFound() in production', async () => {
    resolveAdminPageAccessMock.mockResolvedValueOnce({
      status: 'forbidden',
      showBetaLogs: true,
    });

    const deniedView = await AdminLayout({
      children: <div>RAHASIA_ADMIN_DATA</div>,
    });
    render(deniedView);

    expect(screen.getByText('Akses Khusus Admin Patawi')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Halaman Akun/i }),
    ).toHaveAttribute('href', '/account');
    expect(
      screen.getByRole('link', { name: /Kembali ke Toko/i }),
    ).toHaveAttribute('href', '/');
    expect(screen.queryByText('RAHASIA_ADMIN_DATA')).not.toBeInTheDocument();

    isBetaLogsEnabledMock.mockReturnValueOnce(false);
    await expect(AdminBetaLogsPage()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(notFoundMock).toHaveBeenCalledTimes(1);
  });

  it('AdminSkeleton renders structured busy status across overview, table, and cards variants', () => {
    const { rerender } = render(
      <AdminSkeleton variant="overview" label="Memuat ringkasan..." />,
    );
    expect(
      screen.getByRole('status', { name: 'Memuat ringkasan...' }),
    ).toHaveAttribute('aria-busy', 'true');

    rerender(<AdminSkeleton variant="table" label="Memuat tabel..." />);
    expect(
      screen.getByRole('status', { name: 'Memuat tabel...' }),
    ).toHaveAttribute('aria-busy', 'true');

    rerender(<AdminSkeleton variant="cards" label="Memuat kartu..." />);
    expect(
      screen.getByRole('status', { name: 'Memuat kartu...' }),
    ).toHaveAttribute('aria-busy', 'true');
  });
});
