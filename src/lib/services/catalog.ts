import type postgres from 'postgres';
import { getSql } from '@/lib/db/client';
import {
  parseJsonSetting,
  type AuthActor,
} from '@/lib/services/request-context';
import type {
  CatalogResponse,
  CategoryDto,
  PaymentConfigDto,
  ProductDto,
  ProductVariantDto,
  RoastLevelDto,
  StoreStatusDto,
} from '@/lib/types/domain';

export interface CategoryRow {
  id: string;
  name: string;
  default_image_url: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface RoastLevelRow {
  id: string;
  name: string;
  default_image_url: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface ProductRow {
  id: string;
  category_id: string | null;
  roast_id: string | null;
  name: string;
  description: string;
  tasting_notes: string;
  image_url: string;
  is_active: boolean;
  version: number;
  deleted_at?: string | Date | null;
  subtitle?: string;
  region?: string;
  altitude?: string;
  process?: string;
  flavor_notes?: string[];
  acidity_score?: string;
  body_score?: string;
  sweetness_score?: string;
  cupping_score?: number | string;
  roast_date_label?: string;
  rating?: number | string;
  badge_tag?: string | null;
  brew_methods?: string[];
}

export interface ProductVariantRow {
  id: string;
  product_id: string;
  sku: string;
  size_grams: number;
  weight_grams: number;
  price_regular: number;
  price_member: number;
  stock: number;
  is_active: boolean;
  version: number;
}

export function mapCategoryRow(c: CategoryRow): CategoryDto {
  return {
    id: c.id,
    name: c.name,
    defaultImageUrl: c.default_image_url,
    sortOrder: Number(c.sort_order),
    isActive: Boolean(c.is_active),
  };
}

export function mapRoastLevelRow(r: RoastLevelRow): RoastLevelDto {
  return {
    id: r.id,
    name: r.name,
    defaultImageUrl: r.default_image_url,
    sortOrder: Number(r.sort_order),
    isActive: Boolean(r.is_active),
  };
}

export function mapProductVariantRow(v: ProductVariantRow): ProductVariantDto {
  return {
    id: v.id,
    productId: v.product_id,
    sku: v.sku,
    sizeGrams: Number(v.size_grams),
    weightGrams: Number(v.weight_grams),
    priceRegular: Number(v.price_regular),
    priceMember: Number(v.price_member),
    stock: Number(v.stock),
    isActive: Boolean(v.is_active),
    version: Number(v.version),
  };
}

export function mapProductRow(
  p: ProductRow,
  variants: ProductVariantDto[],
): ProductDto {
  const parsedFlavorNotes = Array.isArray(p.flavor_notes) && p.flavor_notes.length > 0
    ? p.flavor_notes
    : p.tasting_notes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  return {
    id: p.id,
    categoryId: p.category_id,
    roastId: p.roast_id,
    name: p.name,
    description: p.description,
    tastingNotes: p.tasting_notes,
    imageUrl: p.image_url,
    isActive: Boolean(p.is_active),
    version: Number(p.version),
    variants,
    subtitle: p.subtitle ?? '',
    region: p.region ?? '',
    altitude: p.altitude ?? '',
    process: p.process ?? 'Washed',
    flavorNotes: parsedFlavorNotes,
    acidityScore: p.acidity_score ?? 'Medium',
    bodyScore: p.body_score ?? 'Medium',
    sweetnessScore: p.sweetness_score ?? 'Sedang',
    cuppingScore: p.cupping_score !== undefined ? Number(p.cupping_score) : 85.0,
    roastDateLabel: p.roast_date_label ?? 'Sangrai: Fresh Batch',
    rating: p.rating !== undefined ? Number(p.rating) : 4.8,
    badgeTag: p.badge_tag ?? null,
    brewMethods: Array.isArray(p.brew_methods) ? p.brew_methods : [],
  };
}

interface StoreSettingRow {
  key: string;
  value: unknown;
}

export interface CatalogDeps {
  sql?: postgres.Sql;
  actor?: AuthActor | null;
}

export const DEFAULT_CLOSED_MESSAGE =
  'Roastery sedang tutup sementara. Pesanan akan dibuka kembali segera.';

export function resolveStoreStatusFailClosed(raw: unknown): StoreStatusDto {
  const parsed = parseJsonSetting<Partial<StoreStatusDto>>(raw);
  if (!parsed || typeof parsed.is_open !== 'boolean') {
    // Fail closed when store_status is absent or malformed.
    return {
      is_open: false,
      closed_message: DEFAULT_CLOSED_MESSAGE,
    };
  }

  return {
    is_open: parsed.is_open,
    closed_message:
      typeof parsed.closed_message === 'string' &&
      parsed.closed_message.trim().length > 0
        ? parsed.closed_message.trim()
        : DEFAULT_CLOSED_MESSAGE,
  };
}

export function resolvePaymentConfig(raw: unknown): PaymentConfigDto {
  const parsed = parseJsonSetting<Partial<PaymentConfigDto>>(raw);
  return {
    allow_cod_pickup: parsed?.allow_cod_pickup === true,
    payment_expiry_minutes:
      typeof parsed?.payment_expiry_minutes === 'number' &&
      Number.isInteger(parsed.payment_expiry_minutes) &&
      parsed.payment_expiry_minutes >= 5
        ? parsed.payment_expiry_minutes
        : 30,
  };
}

export async function getPublicStoreStatus(
  deps?: Pick<CatalogDeps, 'sql'>,
): Promise<StoreStatusDto> {
  const sql = deps?.sql ?? getSql();
  const rows = await sql<StoreSettingRow[]>`
    SELECT key, value
    FROM public.store_settings
    WHERE key = 'store_status'
    LIMIT 1
  `;
  return resolveStoreStatusFailClosed(rows[0]?.value);
}

export async function getOptionalStoreStatus(
  deps?: Pick<CatalogDeps, 'sql'>,
): Promise<StoreStatusDto | null> {
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    return null;
  }
  try {
    return await getPublicStoreStatus(deps);
  } catch {
    return null;
  }
}

export async function getPublicCatalog(
  deps?: CatalogDeps,
): Promise<CatalogResponse> {
  const sql = deps?.sql ?? getSql();
  const actor = deps?.actor ?? null;

  const [
    categoryRows,
    roastRows,
    productRows,
    variantRows,
    settingRows,
    memberRows,
  ] = await Promise.all([
    sql<CategoryRow[]>`
      SELECT id, name, default_image_url, sort_order, is_active
      FROM public.categories
      WHERE is_active = true
      ORDER BY sort_order ASC, name ASC
    `,
    sql<RoastLevelRow[]>`
      SELECT id, name, default_image_url, sort_order, is_active
      FROM public.roast_levels
      WHERE is_active = true
      ORDER BY sort_order ASC, name ASC
    `,
    sql<ProductRow[]>`
      SELECT
        id, category_id, roast_id, name, description, tasting_notes, image_url, is_active, version,
        subtitle, region, altitude, process, flavor_notes, acidity_score, body_score,
        sweetness_score, cupping_score, roast_date_label, rating, badge_tag, brew_methods
      FROM public.products
      WHERE is_active = true
        AND deleted_at IS NULL
      ORDER BY id ASC, name ASC
    `,
    sql<ProductVariantRow[]>`
      SELECT
        pv.id,
        pv.product_id,
        pv.sku,
        pv.size_grams,
        pv.weight_grams,
        pv.price_regular,
        pv.price_member,
        pv.stock,
        pv.is_active,
        pv.version
      FROM public.product_variants pv
      INNER JOIN public.products p ON p.id = pv.product_id
      WHERE pv.is_active = true
        AND p.is_active = true
        AND p.deleted_at IS NULL
      ORDER BY pv.size_grams ASC, pv.sku ASC
    `,
    sql<StoreSettingRow[]>`
      SELECT key, value
      FROM public.store_settings
      WHERE key IN ('store_status', 'payment_config')
    `,
    actor?.userId && actor.emailConfirmed
      ? sql<{ member_status: string }[]>`
          SELECT member_status
          FROM public.user_profiles
          WHERE id = ${actor.userId}::uuid
          LIMIT 1
        `
      : Promise.resolve([]),
  ]);

  const variantsByProduct = new Map<string, ProductVariantDto[]>();
  for (const v of variantRows) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push(mapProductVariantRow(v));
    variantsByProduct.set(v.product_id, list);
  }

  const categories: CategoryDto[] = categoryRows.map(mapCategoryRow);
  const roastLevels: RoastLevelDto[] = roastRows.map(mapRoastLevelRow);
  const products: ProductDto[] = productRows.map((p) =>
    mapProductRow(p, variantsByProduct.get(p.id) ?? []),
  );

  const settingsMap = new Map(settingRows.map((row) => [row.key, row.value]));
  const storeStatus = resolveStoreStatusFailClosed(
    settingsMap.get('store_status'),
  );
  const paymentConfig = resolvePaymentConfig(settingsMap.get('payment_config'));
  const isMemberActive = Boolean(
    actor?.userId &&
      actor.emailConfirmed &&
      memberRows[0]?.member_status === 'active',
  );

  return {
    categories,
    roastLevels,
    products,
    storeStatus,
    paymentConfig,
    isMemberActive,
  };
}
