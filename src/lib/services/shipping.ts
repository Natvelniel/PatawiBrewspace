import type postgres from 'postgres';
import { getSql } from '@/lib/db/client';
import {
  parseJsonSetting,
  type AuthActor,
} from '@/lib/services/request-context';
import type {
  CourierService,
  ShippingConfigDto,
  ShippingMethod,
  ShippingQuoteInput,
  ShippingQuoteResult,
} from '@/lib/types/domain';
import { shippingQuoteInputSchema } from '@/lib/validators/checkout';



const COURIER_SERVICE_METHOD: Record<CourierService, ShippingMethod> = {
  gosend: 'in_house',
  jne_reg: 'expedition',
  jne_yes: 'expedition',
  pickup: 'self_pickup',
};

export class ShippingError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'ShippingError';
  }
}

interface VariantWeightRow {
  id: string;
  weight_grams: number;
  is_active: boolean;
  product_is_active: boolean;
  product_deleted_at: string | null;
}

export interface ShippingDeps {
  sql?: postgres.Sql;
}

export function computeShippingFromConfig(
  rawConfig: unknown,
  totalWeightGrams: number,
  shippingMethod: ShippingMethod,
  shippingAreaCode?: string,
  courierService?: CourierService,
): ShippingQuoteResult {
  const billableKg = Math.max(1, Math.ceil(totalWeightGrams / 1000));
  const config = parseJsonSetting<ShippingConfigDto>(rawConfig);
  if (!config?.methods) {
    throw new ShippingError(503, 'Konfigurasi pengiriman tidak tersedia.');
  }

  const areaKey = (shippingAreaCode ?? '').trim().toLowerCase();

  const validateInHouseArea = () => {
    const allowedAreas = Array.isArray(config.methods.in_house?.areas)
      ? config.methods.in_house.areas.map((a) => a.trim().toLowerCase()).filter(Boolean)
      : [];
    if (allowedAreas.length === 0) return;
    if (!areaKey) {
      throw new ShippingError(
        400,
        'Kota / Kecamatan pengantaran wajib diisi untuk Kurir In-House.',
      );
    }
    const hasNegation = /\b(bukan|luar|selain|diluar)\b/i.test(areaKey);
    const segments = areaKey
      .split(/[,;/]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const isCovered =
      !hasNegation &&
      allowedAreas.some((allowed) => {
        if (areaKey === allowed) return true;
        if (segments.some((seg) => seg === allowed)) return true;
        const escaped = allowed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`).test(areaKey);
      });
    if (!isCovered) {
      throw new ShippingError(
        400,
        'Area tidak terjangkau Kurir In-House. Silakan pilih Self Pick-up di outlet.',
      );
    }
  };

  // Prefer DB-configured courier presets when present, while always honoring config.methods[].enabled.
  if (courierService) {
    const mappedMethod = COURIER_SERVICE_METHOD[courierService];
    const methodCfg = config.methods[mappedMethod];
    if (methodCfg && !methodCfg.enabled) {
      throw new ShippingError(400, 'Layanan pengiriman ini sedang tidak tersedia.');
    }
    type CourierPreset = {
      enabled?: boolean;
      flat_fee?: number;
      label?: string;
      eta?: string;
      address?: string;
    };
    const couriers = (
      config as typeof config & { couriers?: Record<string, CourierPreset | undefined> }
    ).couriers;
    const preset = couriers?.[courierService];
    if (preset) {
      if (preset.enabled === false) {
        throw new ShippingError(400, 'Layanan pengiriman ini sedang tidak tersedia.');
      }
      if (courierService === 'gosend') {
        validateInHouseArea();
      }
      const authoritativeFee =
        mappedMethod === 'in_house' &&
        typeof config.methods.in_house?.flat_fee === 'number'
          ? config.methods.in_house.flat_fee
          : Number(preset.flat_fee ?? 0);
      return {
        shippingMethod: mappedMethod,
        shippingCost: Math.max(0, authoritativeFee),
        totalWeightGrams,
        billableKg,
        label: String(methodCfg?.label || preset.label || courierService),
        estimatedNote:
          mappedMethod === 'self_pickup' && (config.methods.self_pickup?.address || preset.address)
            ? String(config.methods.self_pickup?.address || preset.address)
            : preset.eta
              ? String(preset.eta)
              : preset.address
                ? String(preset.address)
                : undefined,
      };
    }
  }

  if (shippingMethod === 'self_pickup') {
    const methodCfg = config.methods.self_pickup;
    const couriers = (
      config as typeof config & {
        couriers?: Record<
          string,
          { flat_fee?: number; label?: string; eta?: string; address?: string } | undefined
        >;
      }
    ).couriers;
    const pickupPreset = couriers?.pickup;
    if (!methodCfg?.enabled) {
      throw new ShippingError(400, 'Metode Self Pick-up sedang tidak tersedia.');
    }
    const pickupAddress = methodCfg.address || pickupPreset?.address;
    return {
      shippingMethod,
      shippingCost: Math.max(0, Number(methodCfg.flat_fee ?? pickupPreset?.flat_fee ?? 0)),
      totalWeightGrams,
      billableKg,
      label: methodCfg.label || pickupPreset?.label || 'Self Pick-up di Roastery',
      estimatedNote: pickupAddress
        ? 'Ambil langsung di ' + String(pickupAddress)
        : pickupPreset?.eta
          ? String(pickupPreset.eta)
          : undefined,
    };
  }

  if (shippingMethod === 'in_house') {
    const methodCfg = config.methods.in_house;
    if (!methodCfg?.enabled) {
      throw new ShippingError(
        400,
        'Metode Kurir In-House sedang tidak tersedia.',
      );
    }

    const allowedAreas = Array.isArray(methodCfg.areas)
      ? methodCfg.areas.map((a) => a.trim().toLowerCase()).filter(Boolean)
      : [];

    validateInHouseArea();

    return {
      shippingMethod,
      shippingCost: Math.max(0, Number(methodCfg.flat_fee ?? 0)),
      totalWeightGrams,
      billableKg,
      label: methodCfg.label || 'Kurir In-House',
      estimatedNote:
        allowedAreas.length > 0
          ? 'Area terjangkau: ' + methodCfg.areas.join(', ')
          : undefined,
    };
  }

  const methodCfg = config.methods.expedition;
  if (!methodCfg?.enabled) {
    throw new ShippingError(400, 'Metode Ekspedisi sedang tidak tersedia.');
  }

  const areaRates = methodCfg.area_rates_per_kg ?? {};
  const matchedEntry = areaKey
    ? Object.entries(areaRates).find(
        ([key]) => key.trim().toLowerCase() === areaKey,
      )
    : undefined;
  const matchedRate = matchedEntry?.[1];
  const ratePerKg =
    typeof matchedRate === 'number' && Number.isFinite(matchedRate) && matchedRate >= 0
      ? matchedRate
      : Number(methodCfg.base_per_kg ?? 0);

  if (!Number.isFinite(ratePerKg) || ratePerKg < 0) {
    throw new ShippingError(503, 'Tarif ongkos kirim ekspedisi tidak valid.');
  }

  return {
    shippingMethod,
    shippingCost: billableKg * ratePerKg,
    totalWeightGrams,
    billableKg,
    label: methodCfg.label || 'Ekspedisi',
    estimatedNote:
      areaKey && matchedRate !== undefined
        ? 'Tarif area ' + areaKey + ': ' + billableKg + ' kg x Rp ' + ratePerKg.toLocaleString('id-ID')
        : 'Estimasi tarif dasar: ' + billableKg + ' kg x Rp ' + ratePerKg.toLocaleString('id-ID'),
  };
}

export async function calculateShippingQuote(
  input: ShippingQuoteInput,
  deps?: ShippingDeps,
): Promise<ShippingQuoteResult> {
  const parsed = shippingQuoteInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new ShippingError(
      400,
      parsed.error.issues[0]?.message ?? 'Input ongkos kirim tidak valid.',
    );
  }

  const sql = deps?.sql ?? getSql();
  const qtyByVariant = new Map<string, number>();
  for (const item of parsed.data.items) {
    qtyByVariant.set(
      item.variantId,
      (qtyByVariant.get(item.variantId) ?? 0) + item.qty,
    );
  }
  const uniqueVariantIds = Array.from(qtyByVariant.keys()).sort();

  const [variantRows, settingRows] = await Promise.all([
    sql<VariantWeightRow[]>`
      SELECT
        pv.id,
        pv.weight_grams,
        pv.is_active,
        p.is_active AS product_is_active,
        p.deleted_at AS product_deleted_at
      FROM public.product_variants pv
      INNER JOIN public.products p ON p.id = pv.product_id
      WHERE pv.id = ANY(${sql.array(uniqueVariantIds)}::uuid[])
    `,
    sql<{ value: unknown }[]>`
      SELECT value
      FROM public.store_settings
      WHERE key = 'shipping_config'
      LIMIT 1
    `,
  ]);

  const variantMap = new Map(variantRows.map((v) => [v.id, v]));
  let totalWeightGrams = 0;

  for (const [variantId, qty] of qtyByVariant.entries()) {
    const variant = variantMap.get(variantId);
    if (
      !variant ||
      !variant.is_active ||
      !variant.product_is_active ||
      variant.product_deleted_at !== null
    ) {
      throw new ShippingError(
        400,
        'Sebagian varian produk tidak ditemukan atau tidak aktif.',
      );
    }
    totalWeightGrams += Number(variant.weight_grams) * qty;
  }

  return computeShippingFromConfig(
    settingRows[0]?.value,
    totalWeightGrams,
    parsed.data.shippingMethod,
    parsed.data.shippingAreaCode,
    parsed.data.courierService,
  );
}

export interface PublicCheckoutDetails {
  shippingConfig: ShippingConfigDto | null;
  profile: {
    fullName: string;
    phoneWa: string | null;
    isMemberActive: boolean;
  } | null;
}

export async function getPublicCheckoutDetails(deps?: {
  sql?: postgres.Sql;
  actor?: AuthActor | null;
}): Promise<PublicCheckoutDetails> {
  const sql = deps?.sql ?? getSql();
  const actor = deps?.actor ?? null;

  const [settingRows, profileRows] = await Promise.all([
    sql<{ value: unknown }[]>`
      SELECT value
      FROM public.store_settings
      WHERE key = 'shipping_config'
      LIMIT 1
    `,
    actor?.userId && actor.emailConfirmed
      ? sql<{ full_name: string; phone_wa: string | null; member_status: string }[]>`
          SELECT full_name, phone_wa, member_status
          FROM public.user_profiles
          WHERE id = ${actor.userId}::uuid
          LIMIT 1
        `
      : Promise.resolve([]),
  ]);

  const row = profileRows[0];
  return {
    shippingConfig:
      parseJsonSetting<ShippingConfigDto>(settingRows[0]?.value) ?? null,
    profile: row
      ? {
          fullName: row.full_name ?? '',
          phoneWa: row.phone_wa ?? null,
          isMemberActive: row.member_status === 'active',
        }
      : null,
  };
}
