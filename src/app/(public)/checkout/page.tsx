import type { Metadata } from 'next';
import { CheckoutForm } from '@/components/cart/CheckoutForm';
import { getServerEnv } from '@/lib/config/env';
import {
  DEFAULT_CLOSED_MESSAGE,
  getPublicCatalog,
} from '@/lib/services/catalog';
import { resolveOptionalActor } from '@/lib/services/request-context';
import { getPublicCheckoutDetails } from '@/lib/services/shipping';
import type {
  PaymentConfigDto,
  ProductDto,
  ShippingConfigDto,
  StoreStatusDto,
} from '@/lib/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Checkout Pesanan | Patawi Coffee Roastery',
  description:
    'Selesaikan pemesanan biji kopi sangrai Patawi dengan perhitungan ongkos kirim otomatis.',
};

const FALLBACK_PAYMENT_CONFIG: PaymentConfigDto = {
  allow_cod_pickup: false,
  payment_expiry_minutes: 30,
};

export default async function CheckoutPage() {
  let storeStatus: StoreStatusDto | null = null;
  let shippingConfig: ShippingConfigDto | null = null;
  let paymentConfig: PaymentConfigDto = FALLBACK_PAYMENT_CONFIG;
  let initialProfile: {
    fullName: string;
    phoneWa: string | null;
    isMemberActive: boolean;
  } | null = null;
  let initialCatalogProducts: ProductDto[] | undefined;
  let configError: string | null = null;

  let turnstileEnabled = false;
  let turnstileSiteKey = '';

  try {
    const env = getServerEnv();
    turnstileEnabled = env.TURNSTILE_ENABLED;
    turnstileSiteKey = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  } catch {
    turnstileEnabled = false;
    turnstileSiteKey = '';
  }

  try {
    const actor = await resolveOptionalActor();
    const [catalog, details] = await Promise.all([
      getPublicCatalog({ actor }),
      getPublicCheckoutDetails({ actor }),
    ]);
    storeStatus = catalog.storeStatus;
    paymentConfig = catalog.paymentConfig ?? FALLBACK_PAYMENT_CONFIG;
    initialCatalogProducts = catalog.products;
    shippingConfig = details.shippingConfig;
    initialProfile = details.profile ?? {
      fullName: '',
      phoneWa: null,
      isMemberActive: Boolean(catalog.isMemberActive),
    };
  } catch (err) {
    console.error('Checkout page SSR failed', err);
    storeStatus = {
      is_open: false,
      closed_message: DEFAULT_CLOSED_MESSAGE,
    };
    configError =
      'Sebagian konfigurasi toko belum dapat dimuat dari server. Muat ulang halaman sebelum membuat pesanan.';
  }

  return (
    <CheckoutForm
      initialStoreStatus={storeStatus}
      shippingConfig={shippingConfig}
      paymentConfig={paymentConfig}
      initialProfile={initialProfile}
      initialCatalogProducts={initialCatalogProducts}
      turnstileEnabled={turnstileEnabled}
      turnstileSiteKey={turnstileSiteKey}
      configError={configError}
    />
  );
}
