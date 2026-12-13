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
import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { AccountPortal } from '@/components/account/AccountPortal';
import { AuthTabs } from '@/components/account/AuthTabs';
import { MemberRequestForm } from '@/components/account/MemberRequestForm';
import { MembershipCard } from '@/components/account/MembershipCard';
import { OrderHistoryList } from '@/components/account/OrderHistoryList';
import { OrderDetailView } from '@/components/orders/OrderDetailView';
import { OrderLookupForm } from '@/components/orders/OrderLookupForm';
import { OrderStepper } from '@/components/orders/OrderStepper';
import { PaymentCountdown } from '@/components/orders/PaymentCountdown';
import { SimulatorPanel } from '@/components/orders/SimulatorPanel';
import type { OrderDetail, UserProfileDto } from '@/lib/types/domain';

const { routerPushMock, routerRefreshMock } = vi.hoisted(() => ({
  routerPushMock: vi.fn(),
  routerRefreshMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: routerPushMock,
    refresh: routerRefreshMock,
  }),
  usePathname: () => '/orders/PTW-TEST-001',
}));

function makeOrder(overrides: Partial<OrderDetail> = {}): OrderDetail {
  return {
    id: 'PTW-20261213-001',
    userId: '99999999-9999-4999-8999-999999999901',
    customerName: 'Budi Santoso',
    customerWa: '6281234567890',
    shippingMethod: 'self_pickup',
    shippingAddress: '',
    shippingAreaCode: null,
    courierName: null,
    trackingNumber: null,
    isMemberPricing: false,
    subtotal: 85000,
    shippingCost: 0,
    discountTotal: 0,
    grandTotal: 85000,
    status: 'Menunggu Pembayaran',
    paymentStatus: 'unpaid',
    paymentProvider: 'simulator',
    paymentRef: 'SIM-PTW-20261213-001',
    paymentUrl: 'https://patawi-beta.vercel.app/orders/PTW-20261213-001?token=tok123',
    expiresAt: '2026-12-13T03:20:00.000Z',
    paidAt: null,
    note: '',
    cancelReason: null,
    createdAt: '2026-12-13T02:50:00.000Z',
    updatedAt: '2026-12-13T02:50:00.000Z',
    items: [
      {
        id: 'item-1',
        productId: 'fijne-arabica',
        variantId: '11111111-1111-4111-8111-000000000001',
        productNameSnapshot: 'Fijne Arabica',
        sizeGramsSnapshot: 200,
        grindProfile: 'Biji Utuh',
        qty: 1,
        unitPrice: 85000,
        lineTotal: 85000,
      },
    ],
    canSimulate: true,
    ...overrides,
  };
}

function makeProfile(overrides: Partial<UserProfileDto> = {}): UserProfileDto {
  return {
    id: '99999999-9999-4999-8999-999999999901',
    email: 'mitra@kedai.id',
    fullName: 'Budi Santoso',
    phoneWa: null,
    role: 'customer',
    memberStatus: 'none',
    memberTier: 'regular',
    businessName: null,
    emailConfirmed: true,
    ...overrides,
  };
}

describe('OrderStepper', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders self_pickup step sequence with Siap Diambil and marks active step', () => {
    render(<OrderStepper status="Diproses" shippingMethod="self_pickup" />);

    expect(screen.getByText('Menunggu Pembayaran')).toBeInTheDocument();
    expect(screen.getByText('Baru')).toBeInTheDocument();
    expect(screen.getByText('Diproses')).toBeInTheDocument();
    expect(screen.getByText('Siap Diambil')).toBeInTheDocument();
    expect(screen.getByText('Selesai')).toBeInTheDocument();
    expect(screen.queryByText('Dikirim')).not.toBeInTheDocument();

    const activeStep = screen
      .getByText('Diproses')
      .closest('[aria-current="step"]');
    expect(activeStep).toBeInTheDocument();
  });

  it('renders expedition step sequence with Dikirim instead of Siap Diambil', () => {
    render(<OrderStepper status="Dikirim" shippingMethod="expedition" />);

    expect(screen.getByText('Dikirim')).toBeInTheDocument();
    expect(screen.queryByText('Siap Diambil')).not.toBeInTheDocument();
    expect(
      screen.getByText('Dikirim').closest('[aria-current="step"]'),
    ).toBeInTheDocument();
  });

  it('renders Dibatalkan banner with cancelReason and inventory restock notice', () => {
    render(
      <OrderStepper
        status="Dibatalkan"
        shippingMethod="in_house"
        cancelReason="Stok green bean habis saat sangrai"
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Dibatalkan/i);
    expect(alert).toHaveTextContent('Stok green bean habis saat sangrai');
    expect(alert).toHaveTextContent(
      /Stok telah dikembalikan ke inventaris/i,
    );
  });

  it('renders Kedaluwarsa banner with restock notice and Pesan Ulang CTA linking to /', () => {
    render(<OrderStepper status="Kedaluwarsa" shippingMethod="self_pickup" />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(
      /Batas waktu bayar habis, stok dikembalikan/i,
    );
    const reorderLink = screen.getByRole('link', { name: /Pesan Ulang/i });
    expect(reorderLink).toHaveAttribute('href', '/');
  });
});

describe('PaymentCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('formats remaining time as MM:SS with tabular-nums, counts down, and clamps at 00:00 Kedaluwarsa', () => {
    const startMs = Date.parse('2026-12-13T03:00:00.000Z');
    vi.setSystemTime(startMs);
    const expiresAt = new Date(startMs + 62_000).toISOString();
    const onExpire = vi.fn();

    render(
      <PaymentCountdown
        expiresAt={expiresAt}
        initialNowIso={new Date(startMs).toISOString()}
        onExpire={onExpire}
      />,
    );

    const clockEl = screen.getByText('01:02');
    expect(clockEl).toHaveClass('tabular-nums');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('01:01')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(65_000);
    });
    expect(screen.getByText('00:00')).toBeInTheDocument();
    expect(screen.getByText(/Kedaluwarsa/i)).toBeInTheDocument();
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clamps past expiry immediately to 00:00 and Kedaluwarsa without negative values', () => {
    const nowMs = Date.parse('2026-12-13T03:10:00.000Z');
    vi.setSystemTime(nowMs);
    const pastIso = new Date(nowMs - 45_000).toISOString();

    render(
      <PaymentCountdown
        expiresAt={pastIso}
        initialNowIso={new Date(nowMs).toISOString()}
      />,
    );

    expect(screen.getByText('00:00')).toBeInTheDocument();
    expect(screen.getByText(/Kedaluwarsa/i)).toBeInTheDocument();
    expect(screen.queryByText(/-/)).not.toBeInTheDocument();
  });
});

describe('SimulatorPanel', () => {
  beforeEach(() => {
    routerPushMock.mockReset();
    routerRefreshMock.mockReset();
    window.history.replaceState({}, '', '/account');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/account');
  });

  it('renders nothing when canSimulate is false', () => {
    const { container } = render(
      <SimulatorPanel orderId="PTW-20261213-001" canSimulate={false} />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(
      screen.queryByText(/PANEL SIMULASI PEMBAYARAN/i),
    ).not.toBeInTheDocument();
  });

  it('renders staging banner and dispatches paid/expired/cancel actions to /api/dev/simulate-payment', async () => {
    const updatedOrder = makeOrder({
      status: 'Baru',
      paymentStatus: 'paid',
      canSimulate: false,
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ action: 'paid', order: updatedOrder }),
    } as Response);
    const onSimulated = vi.fn();

    render(
      <SimulatorPanel
        orderId="PTW-20261213-001"
        token="raw-token-abc"
        canSimulate={true}
        onSimulated={onSimulated}
      />,
    );

    expect(
      screen.getByText('PANEL SIMULASI PEMBAYARAN (STAGING BETA)'),
    ).toBeInTheDocument();

    const paidBtn = screen.getByRole('button', {
      name: 'Simulasi Bayar Berhasil (QRIS)',
    });
    expect(
      screen.getByRole('button', { name: 'Simulasi Kedaluwarsa' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Batalkan Pesanan (Restock)' }),
    ).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(paidBtn);
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/dev/simulate-payment',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          orderId: 'PTW-20261213-001',
          action: 'paid',
          token: 'raw-token-abc',
        }),
      }),
    );
    expect(onSimulated).toHaveBeenCalledWith(updatedOrder);
    expect(routerRefreshMock).toHaveBeenCalledTimes(1);
  });

  it('shows role="alert" error when simulation request fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({ error: 'Transisi status tidak diizinkan.' }),
    } as Response);

    render(<SimulatorPanel orderId="PTW-20261213-001" canSimulate={true} />);

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Batalkan Pesanan (Restock)' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Transisi status tidak diizinkan.',
    );
  });
});

describe('OrderLookupForm', () => {
  beforeEach(() => {
    routerPushMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('submits orderId and token to /api/orders/lookup and navigates on success or shows alert on error', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({
          error: 'Pesanan tidak ditemukan atau token tidak valid.',
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => makeOrder(),
      } as Response);

    render(<OrderLookupForm initialOrderId="PTW-20261213-001" />);

    const orderIdInput = screen.getByLabelText(/ID Pesanan/i);
    const tokenInput = screen.getByLabelText(/Token Akses Pesanan/i);
    expect(orderIdInput).toHaveValue('PTW-20261213-001');

    fireEvent.change(tokenInput, { target: { value: 'wrong-token-123' } });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Cek Status Pesanan/i }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Pesanan tidak ditemukan atau token tidak valid.',
    );

    fireEvent.change(tokenInput, { target: { value: 'valid-token-999' } });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Cek Status Pesanan/i }),
      );
    });

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenLastCalledWith(
        '/api/orders/lookup',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            orderId: 'PTW-20261213-001',
            token: 'valid-token-999',
          }),
        }),
      );
      expect(routerPushMock).toHaveBeenCalledWith(
        '/orders/PTW-20261213-001?token=valid-token-999',
      );
    });
  });
});

describe('Account Portal: MembershipCard, AuthTabs & OrderHistoryList', () => {
  beforeEach(() => {
    routerPushMock.mockReset();
    routerRefreshMock.mockReset();
    window.history.replaceState({}, '', '/account');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/account');
  });

  it('renders all 4 member_status states and submits MemberRequestForm with WA normalization', async () => {
    const pendingProfile = makeProfile({
      memberStatus: 'pending',
      businessName: 'Kedai Kopi Nusantara',
      phoneWa: '6281234567890',
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => pendingProfile,
    } as Response);

    const onProfileUpdated = vi.fn();
    const { rerender } = render(
      <MembershipCard
        profile={makeProfile({ memberStatus: 'none' })}
        onProfileUpdated={onProfileUpdated}
      />,
    );

    expect(screen.getByText('Status: Pelanggan Regular')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', {
        name: /Ajukan Akun Member B2B \/ Reseller/i,
      }),
    );

    fireEvent.change(screen.getByLabelText(/Nama Usaha \/ Kedai/i), {
      target: { value: 'Kedai Kopi Nusantara' },
    });
    const waInput = screen.getByLabelText(/Nomor WhatsApp/i);
    fireEvent.change(waInput, { target: { value: '081234567890' } });
    fireEvent.blur(waInput);
    expect(screen.getByText(/6281234567890/)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Kirim Pengajuan/i }));
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/me/member-request',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          businessName: 'Kedai Kopi Nusantara',
          phoneWa: '6281234567890',
          fullName: 'Budi Santoso',
        }),
      }),
    );
    expect(onProfileUpdated).toHaveBeenCalledWith(pendingProfile);

    rerender(<MembershipCard profile={pendingProfile} />);
    expect(
      screen.getByText('Status: Menunggu Persetujuan Admin'),
    ).toBeInTheDocument();
    expect(screen.getByText(/tetap harga Regular/i)).toBeInTheDocument();

    rerender(
      <MembershipCard
        profile={makeProfile({
          memberStatus: 'active',
          memberTier: 'wholesale',
          businessName: 'Kedai Maju Jaya',
          phoneWa: '6281200002222',
        })}
        approvedAt="2026-12-10T05:00:00.000Z"
      />,
    );
    expect(screen.getByText('Status: Member B2B Aktif')).toBeInTheDocument();
    expect(screen.getByText('Kedai Maju Jaya')).toBeInTheDocument();

    rerender(
      <MembershipCard
        profile={makeProfile({
          memberStatus: 'suspended',
          businessName: 'Kedai Beku',
        })}
      />,
    );
    expect(
      screen.getByText('Status: Keanggotaan Ditangguhkan'),
    ).toBeInTheDocument();
  });

  it('AuthTabs switches between Masuk and Daftar, explains verification/admin approval, and handles unconfirmed email login errors', async () => {
    const signInWithPassword = vi.fn().mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Email not confirmed' },
    });
    const signUp = vi.fn().mockResolvedValue({
      data: { user: { id: 'u1' }, session: null },
      error: null,
    });

    const mockAuthClient = {
      auth: {
        signInWithPassword,
        signUp,
        resend: vi.fn().mockResolvedValue({ error: null }),
      },
    };

    render(<AuthTabs authClient={mockAuthClient} />);

    const loginTab = screen.getByRole('tab', { name: 'Masuk' });
    const registerTab = screen.getByRole('tab', { name: 'Daftar' });
    expect(loginTab).toHaveAttribute('aria-selected', 'true');
    expect(loginTab).toHaveAttribute('aria-controls', 'panel-login');
    expect(registerTab).toHaveAttribute('aria-selected', 'false');
    expect(registerTab).toHaveAttribute('aria-controls', 'panel-register');
    expect(document.getElementById('panel-login')).toBeInTheDocument();
    expect(document.getElementById('panel-register')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'buyer@kedai.id' },
    });
    fireEvent.change(screen.getByLabelText(/^Kata Sandi$/i), {
      target: { value: 'rahasia123' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Masuk ke Akun/i }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      /Email Anda belum dikonfirmasi/i,
    );

    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'other@kedai.id' },
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(registerTab);
    expect(registerTab).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByText(
        /Link verifikasi dikirim ke email Anda\. Akun Member hanya aktif setelah email terverifikasi dan disetujui Admin\./i,
      ),
    ).toBeInTheDocument();
  });

  it('MemberRequestForm shows 2-character validation error for 1-character fullName', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    render(
      <MemberRequestForm
        initialFullName="A"
        initialBusinessName="Kedai Kopi"
        initialPhoneWa="081234567890"
        onSuccess={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Kirim Pengajuan/i }));

    expect(
      screen.getByText(/Nama penanggung jawab minimal 2 karakter/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Nama Penanggung Jawab/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('OrderHistoryList shows honest empty state and supports cursor pagination', async () => {
    const { rerender } = render(
      <OrderHistoryList initialOrders={[]} initialNextCursor={null} />,
    );

    expect(
      screen.getByText('Belum ada riwayat pesanan di akun ini'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Jelajahi Katalog' }),
    ).toHaveAttribute('href', '/');

    const firstOrder = makeOrder({ id: 'PTW-PAGE-1' });
    const secondOrder = makeOrder({ id: 'PTW-PAGE-2' });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ items: [secondOrder], nextCursor: null }),
    } as Response);

    rerender(
      <OrderHistoryList
        initialOrders={[firstOrder]}
        initialNextCursor="cursor-abc"
      />,
    );

    const orderLink = screen.getByRole('link', { name: /Lihat Detail/i });
    expect(orderLink).toHaveAttribute('href', '/orders/PTW-PAGE-1');

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Muat Lebih Banyak/i }),
      );
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/me/orders?cursor=cursor-abc&limit=10',
      { cache: 'no-store' },
    );
    expect(screen.getByText('PTW-PAGE-2')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Muat Lebih Banyak/i }),
    ).not.toBeInTheDocument();
  });

  it('AccountPortal renders #orders anchor for guest and unconfirmed views cleanly', () => {
    const { rerender } = render(
      <AccountPortal
        authState="guest"
        initialProfile={null}
        initialOrders={[]}
        initialNextCursor={null}
      />,
    );

    expect(document.getElementById('orders')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Lacak Pesanan Tamu/i }),
    ).toHaveAttribute('href', '/orders/lookup');

    rerender(
      <AccountPortal
        authState="unconfirmed"
        initialProfile={null}
        initialOrders={[]}
        initialNextCursor={null}
      />,
    );

    expect(screen.getByText('Email Belum Terverifikasi')).toBeInTheDocument();
    expect(document.getElementById('orders')).toBeInTheDocument();
  });

  it('AccountPortal resets sign-out loading state so re-login can sign out again without stuck button', async () => {
    let resolveSignOut!: (value: { error: null }) => void;
    const signOutMock = vi.fn(
      () =>
        new Promise<{ error: null }>((resolve) => {
          resolveSignOut = resolve;
        }),
    );
    const mockAuthClient = {
      auth: {
        signInWithPassword: vi.fn(),
        signUp: vi.fn(),
        signOut: signOutMock,
      },
    };
    const profile = makeProfile();

    const { rerender } = render(
      <AccountPortal
        authState="authenticated"
        initialProfile={profile}
        initialOrders={[]}
        initialNextCursor={null}
        authClient={mockAuthClient}
      />,
    );

    const signOutBtn = screen.getByRole('button', { name: 'Keluar' });
    fireEvent.click(signOutBtn);
    expect(signOutBtn).toBeDisabled();
    expect(signOutBtn).toHaveTextContent('Keluar...');

    await act(async () => {
      resolveSignOut({ error: null });
    });

    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(routerRefreshMock).toHaveBeenCalledTimes(1);

    rerender(
      <AccountPortal
        authState="guest"
        initialProfile={null}
        initialOrders={[]}
        initialNextCursor={null}
        authClient={mockAuthClient}
      />,
    );

    rerender(
      <AccountPortal
        authState="authenticated"
        initialProfile={profile}
        initialOrders={[]}
        initialNextCursor={null}
        authClient={mockAuthClient}
      />,
    );

    const reLoginSignOutBtn = screen.getByRole('button', { name: 'Keluar' });
    expect(reLoginSignOutBtn).not.toBeDisabled();
    expect(reLoginSignOutBtn).toHaveTextContent('Keluar');

    fireEvent.click(reLoginSignOutBtn);
    await act(async () => {
      resolveSignOut({ error: null });
    });
    expect(signOutMock).toHaveBeenCalledTimes(2);
  });

  it('AuthTabs exchanges PKCE ?code= once under StrictMode, cleans URL, and handles ?error_description=', async () => {
    window.history.replaceState({}, '', '/account?code=pkce-code-123');
    const exchangeCodeForSession = vi.fn().mockResolvedValue({
      data: { session: { user: { id: 'u1' } } },
      error: null,
    });
    const onAuthSuccess = vi.fn();

    const mockAuthClient = {
      auth: {
        signInWithPassword: vi.fn(),
        signUp: vi.fn(),
        exchangeCodeForSession,
      },
    };

    const { unmount } = render(
      <StrictMode>
        <AuthTabs authClient={mockAuthClient} onAuthSuccess={onAuthSuccess} />
      </StrictMode>,
    );

    await waitFor(() => {
      expect(exchangeCodeForSession).toHaveBeenCalledTimes(1);
      expect(exchangeCodeForSession).toHaveBeenCalledWith('pkce-code-123');
      expect(screen.getByRole('status')).toHaveTextContent(
        /Email berhasil diverifikasi/i,
      );
    });

    expect(window.location.search).toBe('');
    expect(onAuthSuccess).toHaveBeenCalledTimes(1);
    expect(routerRefreshMock).toHaveBeenCalledTimes(1);

    unmount();
    window.history.replaceState(
      {},
      '',
      '/account?error_description=Email+link+is+invalid+or+has+expired',
    );

    render(<AuthTabs authClient={mockAuthClient} />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Email link is invalid or has expired|kedaluwarsa|tidak valid/i,
      );
    });
    expect(window.location.search).toBe('');
  });
});

describe('OrderDetailView integration & PaymentCountdown SSR hydration', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows Bayar Sekarang when canSimulate=false with external paymentUrl, and updates live after simulator payment when canSimulate=true', async () => {
    const prodOrder = makeOrder({
      canSimulate: false,
      paymentProvider: 'midtrans',
      paymentUrl: 'https://app.midtrans.com/snap/v2/vtweb/token-xyz',
      expiresAt: '2026-12-13T03:20:00.000Z',
    });

    const { rerender } = render(
      <OrderDetailView
        initialOrder={prodOrder}
        serverNowIso="2026-12-13T02:55:00.000Z"
      />,
    );

    const payLink = screen.getByRole('link', { name: /Bayar Sekarang/i });
    expect(payLink).toHaveAttribute(
      'href',
      'https://app.midtrans.com/snap/v2/vtweb/token-xyz',
    );
    expect(
      screen.queryByText('PANEL SIMULASI PEMBAYARAN (STAGING BETA)'),
    ).not.toBeInTheDocument();

    const stagingOrder = makeOrder({
      canSimulate: true,
      expiresAt: '2026-12-13T03:20:00.000Z',
    });
    const paidOrder = makeOrder({
      status: 'Baru',
      paymentStatus: 'paid',
      canSimulate: false,
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ action: 'paid', order: paidOrder }),
    } as Response);

    rerender(
      <OrderDetailView
        initialOrder={stagingOrder}
        token="raw-tok"
        serverNowIso="2026-12-13T02:55:00.000Z"
      />,
    );

    expect(
      screen.getByText('PANEL SIMULASI PEMBAYARAN (STAGING BETA)'),
    ).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Simulasi Bayar Berhasil (QRIS)' }),
      );
    });

    expect(
      screen.queryByText('PANEL SIMULASI PEMBAYARAN (STAGING BETA)'),
    ).not.toBeInTheDocument();
    expect(document.querySelector('[aria-current="step"]')).toHaveTextContent(
      'Baru',
    );
  });

  it('hydrates PaymentCountdown cleanly without SSR mismatch warnings', () => {
    const serverNowIso = '2026-12-13T03:00:00.000Z';
    const expiresAt = '2026-12-13T03:05:30.000Z';
    const html = renderToString(
      <PaymentCountdown expiresAt={expiresAt} initialNowIso={serverNowIso} />,
    );

    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(
          container,
          <PaymentCountdown
            expiresAt={expiresAt}
            initialNowIso={serverNowIso}
          />,
        );
      });
      expect(container).toHaveTextContent('05:30');
      expect(errSpy).not.toHaveBeenCalled();
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      errSpy.mockRestore();
    }
  });

  it('shows actionable fallback panel when Menunggu Pembayaran has paymentUrl=null or non-http(s) URL and canSimulate=false', () => {
    routerRefreshMock.mockReset();

    const { rerender } = render(
      <OrderDetailView
        initialOrder={makeOrder({
          status: 'Menunggu Pembayaran',
          canSimulate: false,
          paymentProvider: 'midtrans',
          paymentUrl: null,
          expiresAt: '2026-12-13T03:20:00.000Z',
        })}
        serverNowIso="2026-12-13T02:55:00.000Z"
      />,
    );

    expect(
      screen.queryByRole('link', { name: /Bayar Sekarang/i }),
    ).not.toBeInTheDocument();
    const fallbackStatus = screen.getByRole('status');
    expect(fallbackStatus).toHaveTextContent(
      /Tautan pembayaran belum terbentuk/i,
    );
    expect(fallbackStatus).toHaveTextContent('PTW-20261213-001');
    expect(fallbackStatus).toHaveTextContent(/WhatsApp/i);
    expect(fallbackStatus.textContent).not.toContain('\u2014');

    fireEvent.click(screen.getByRole('button', { name: /Muat Ulang/i }));
    expect(routerRefreshMock).toHaveBeenCalledTimes(1);

    // Rejects javascript: paymentUrl via explicit protocol allowlist and keeps fallback panel visible.
    rerender(
      <OrderDetailView
        initialOrder={makeOrder({
          status: 'Menunggu Pembayaran',
          canSimulate: false,
          paymentProvider: 'midtrans',
          paymentUrl: 'javascript:alert(1)',
          expiresAt: '2026-12-13T03:20:00.000Z',
        })}
        serverNowIso="2026-12-13T02:55:00.000Z"
      />,
    );

    expect(
      screen.queryByRole('link', { name: /Bayar Sekarang/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      /Tautan pembayaran belum terbentuk/i,
    );
  });
});
