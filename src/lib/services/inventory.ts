import crypto from 'node:crypto';
import type postgres from 'postgres';
import { z } from 'zod';
import { resolveAdminActor, type AdminActorDeps } from '@/lib/auth/guards';
import { getSql } from '@/lib/db/client';
import {
  mapCategoryRow,
  mapProductRow,
  mapProductVariantRow,
  mapRoastLevelRow,
  type CategoryRow,
  type ProductRow,
  type ProductVariantRow,
  type RoastLevelRow,
} from '@/lib/services/catalog';
import {
  decodeKeysetCursor,
  encodeKeysetCursor,
  MemberServiceError,
  parseKeysetLimit,
} from '@/lib/services/member';
import { ServiceHttpError, toIsoString } from '@/lib/services/request-context';
import type {
  AdminProductDto,
  AdminProductsResponse,
  ProductVariantDto,
  StockAdjustReason,
  StockMovementDto,
} from '@/lib/types/domain';
import {
  productUpsertSchema,
  stockAdjustSchema,
} from '@/lib/validators/admin';
import { stockAdjustReasonSchema } from '@/lib/validators/common';

const uuidParamSchema = z.string().uuid();

export class InventoryError extends ServiceHttpError {
  constructor(statusCode: number, message: string, issues?: z.ZodIssue[]) {
    super(statusCode, message, issues);
    this.name = 'InventoryError';
  }
}

export type InventoryDeps = AdminActorDeps;

interface StockMovementRow {
  id: string;
  variant_id: string;
  order_id: string | null;
  delta: number;
  balance_after: number;
  reason: StockAdjustReason;
  note: string;
  actor_id: string | null;
  created_at: string | Date;
  sku?: string;
  product_name?: string;
  size_grams?: number;
  actor_email?: string | null;
  cursor_created_at?: string | null;
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === '23505'
  );
}

function deriveProductId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  if (slug.length >= 2) {
    return slug;
  }
  return `produk-${crypto.randomBytes(3).toString('hex')}`;
}

function mapAdminProductRow(
  row: ProductRow,
  variants: ProductVariantDto[],
): AdminProductDto {
  return {
    ...mapProductRow(row, variants),
    deletedAt: toIsoString(row.deleted_at) ?? null,
  };
}

function mapStockMovementRow(row: StockMovementRow): StockMovementDto {
  return {
    id: row.id,
    variantId: row.variant_id,
    ...(row.sku !== undefined ? { sku: row.sku } : {}),
    ...(row.product_name !== undefined ? { productName: row.product_name } : {}),
    ...(row.size_grams !== undefined
      ? { sizeGrams: Number(row.size_grams) }
      : {}),
    orderId: row.order_id,
    delta: Number(row.delta),
    balanceAfter: Number(row.balance_after),
    reason: row.reason,
    note: row.note ?? '',
    actorId: row.actor_id,
    ...(row.actor_email !== undefined ? { actorEmail: row.actor_email } : {}),
    createdAt: toIsoString(row.created_at) ?? new Date().toISOString(),
  };
}

async function assertCategoryAndRoastExist(
  sql: postgres.Sql,
  categoryId: string,
  roastId: string,
): Promise<void> {
  const [catRows, roastRows] = await Promise.all([
    sql<{ id: string }[]>`
      SELECT id FROM public.categories WHERE id = ${categoryId} LIMIT 1
    `,
    sql<{ id: string }[]>`
      SELECT id FROM public.roast_levels WHERE id = ${roastId} LIMIT 1
    `,
  ]);
  if (!catRows[0]) {
    throw new InventoryError(400, 'Kategori produk tidak ditemukan.');
  }
  if (!roastRows[0]) {
    throw new InventoryError(400, 'Level roast tidak ditemukan.');
  }
}

export async function listAdminProducts(
  options?: { includeDeleted?: boolean },
  deps?: InventoryDeps,
): Promise<AdminProductsResponse> {
  await resolveAdminActor(deps);
  const sql = deps?.sql ?? getSql();

  const [categoryRows, roastRows, productRows] = await Promise.all([
    sql<CategoryRow[]>`
      SELECT id, name, default_image_url, sort_order, is_active
      FROM public.categories
      ORDER BY sort_order ASC, name ASC
    `,
    sql<RoastLevelRow[]>`
      SELECT id, name, default_image_url, sort_order, is_active
      FROM public.roast_levels
      ORDER BY sort_order ASC, name ASC
    `,
    options?.includeDeleted
      ? sql<ProductRow[]>`
          SELECT
            id, category_id, roast_id, name, description, tasting_notes, image_url, is_active, version, deleted_at,
            subtitle, region, altitude, process, flavor_notes, acidity_score, body_score,
            sweetness_score, cupping_score, roast_date_label, rating, badge_tag, brew_methods
          FROM public.products
          ORDER BY name ASC
        `
      : sql<ProductRow[]>`
          SELECT
            id, category_id, roast_id, name, description, tasting_notes, image_url, is_active, version, deleted_at,
            subtitle, region, altitude, process, flavor_notes, acidity_score, body_score,
            sweetness_score, cupping_score, roast_date_label, rating, badge_tag, brew_methods
          FROM public.products
          WHERE deleted_at IS NULL
          ORDER BY name ASC
        `,
  ]);

  const productIds = productRows.map((p) => p.id);
  const variantRows =
    productIds.length > 0
      ? await sql<ProductVariantRow[]>`
          SELECT
            id, product_id, sku, size_grams, weight_grams,
            price_regular, price_member, stock, is_active, version
          FROM public.product_variants
          WHERE product_id = ANY(${sql.array(productIds)}::text[])
          ORDER BY size_grams ASC, sku ASC
        `
      : [];

  const variantsByProduct = new Map<string, ProductVariantDto[]>();
  for (const row of variantRows) {
    const list = variantsByProduct.get(row.product_id) ?? [];
    list.push(mapProductVariantRow(row));
    variantsByProduct.set(row.product_id, list);
  }

  return {
    products: productRows.map((p) =>
      mapAdminProductRow(p, variantsByProduct.get(p.id) ?? []),
    ),
    categories: categoryRows.map(mapCategoryRow),
    roastLevels: roastRows.map(mapRoastLevelRow),
  };
}

export async function createAdminProduct(
  rawInput: unknown,
  deps?: InventoryDeps,
): Promise<AdminProductDto> {
  await resolveAdminActor(deps);

  const parsed = productUpsertSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new InventoryError(
      400,
      parsed.error.issues[0]?.message ?? 'Data produk tidak valid.',
      parsed.error.issues,
    );
  }

  const data = parsed.data;
  const productId = data.id ?? deriveProductId(data.name);
  const sql = deps?.sql ?? getSql();

  await assertCategoryAndRoastExist(sql, data.categoryId, data.roastId);

  try {
    return await sql.begin(async (tx) => {
      const insertedProducts = await tx<ProductRow[]>`
        INSERT INTO public.products (
          id, category_id, roast_id, name, description, tasting_notes, image_url, is_active,
          subtitle, region, altitude, process, flavor_notes, acidity_score, body_score,
          sweetness_score, cupping_score, roast_date_label, rating, badge_tag, brew_methods
        ) VALUES (
          ${productId},
          ${data.categoryId},
          ${data.roastId},
          ${data.name},
          ${data.description},
          ${data.tastingNotes || data.flavorNotes.join(', ')},
          ${data.imageUrl},
          ${data.isActive},
          ${data.subtitle},
          ${data.region},
          ${data.altitude},
          ${data.process},
          ${tx.array(data.flavorNotes)}::text[],
          ${data.acidityScore},
          ${data.bodyScore},
          ${data.sweetnessScore},
          ${data.cuppingScore},
          ${data.roastDateLabel},
          ${data.rating},
          ${data.badgeTag ?? null},
          ${tx.array(data.brewMethods)}::text[]
        )
        RETURNING
          id, category_id, roast_id, name, description, tasting_notes, image_url, is_active, version, deleted_at,
          subtitle, region, altitude, process, flavor_notes, acidity_score, body_score,
          sweetness_score, cupping_score, roast_date_label, rating, badge_tag, brew_methods
      `;

      const createdProduct = insertedProducts[0];
      const createdVariants: ProductVariantDto[] = [];

      // Variants initialize with DB default stock = 0; stock changes only via PATCH /variants/[id]/stock.
      for (const variant of data.variants) {
        const insertedVariants = await tx<ProductVariantRow[]>`
          INSERT INTO public.product_variants (
            product_id, sku, size_grams, weight_grams, price_regular, price_member, is_active
          ) VALUES (
            ${productId},
            ${variant.sku},
            ${variant.sizeGrams},
            ${variant.weightGrams},
            ${variant.priceRegular},
            ${variant.priceMember},
            ${variant.isActive}
          )
          RETURNING
            id, product_id, sku, size_grams, weight_grams,
            price_regular, price_member, stock, is_active, version
        `;
        createdVariants.push(mapProductVariantRow(insertedVariants[0]));
      }

      createdVariants.sort(
        (a, b) => a.sizeGrams - b.sizeGrams || a.sku.localeCompare(b.sku),
      );
      return mapAdminProductRow(createdProduct, createdVariants);
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new InventoryError(
        409,
        'ID produk atau SKU varian sudah digunakan.',
      );
    }
    throw err;
  }
}

export async function updateAdminProduct(
  rawInput: unknown,
  deps?: InventoryDeps,
): Promise<AdminProductDto> {
  await resolveAdminActor(deps);

  const parsed = productUpsertSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new InventoryError(
      400,
      parsed.error.issues[0]?.message ?? 'Data pembaruan produk tidak valid.',
      parsed.error.issues,
    );
  }

  const data = parsed.data;
  if (!data.id) {
    throw new InventoryError(400, 'ID produk wajib diisi untuk pembaruan.');
  }
  if (data.version === undefined) {
    throw new InventoryError(
      400,
      'Versi produk wajib diisi untuk optimistic lock.',
    );
  }

  const productId = data.id;
  const expectedVersion = data.version;
  const sql = deps?.sql ?? getSql();

  await assertCategoryAndRoastExist(sql, data.categoryId, data.roastId);

  const rawRecord =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : {};
  const hasBrewMetadata =
    'subtitle' in rawRecord ||
    'region' in rawRecord ||
    'altitude' in rawRecord ||
    'process' in rawRecord ||
    'flavorNotes' in rawRecord ||
    'brewMethods' in rawRecord ||
    'cuppingScore' in rawRecord ||
    'acidityScore' in rawRecord ||
    'bodyScore' in rawRecord ||
    'sweetnessScore' in rawRecord ||
    'roastDateLabel' in rawRecord ||
    'rating' in rawRecord ||
    'badgeTag' in rawRecord;

  try {
    return await sql.begin(async (tx) => {
      const updatedProducts = await tx<ProductRow[]>`
        UPDATE public.products
        SET category_id = ${data.categoryId},
            roast_id = ${data.roastId},
            name = ${data.name},
            description = ${data.description},
            tasting_notes = ${data.tastingNotes},
            image_url = ${data.imageUrl},
            is_active = ${data.isActive},
            version = version + 1
        WHERE id = ${productId}
          AND version = ${expectedVersion}
          AND deleted_at IS NULL
        RETURNING
          id, category_id, roast_id, name, description, tasting_notes, image_url, is_active, version, deleted_at,
          subtitle, region, altitude, process, flavor_notes, acidity_score, body_score,
          sweetness_score, cupping_score, roast_date_label, rating, badge_tag, brew_methods
      `;

      let updatedProduct = updatedProducts[0];
      if (!updatedProduct) {
        const existing = await tx<{ id: string; deleted_at: string | null }[]>`
          SELECT id, deleted_at
          FROM public.products
          WHERE id = ${productId}
          LIMIT 1
        `;
        if (!existing[0] || existing[0].deleted_at !== null) {
          throw new InventoryError(404, 'Produk tidak ditemukan.');
        }
        throw new InventoryError(
          409,
          'Konflik versi produk: data telah diperbarui oleh admin lain.',
        );
      }

      if (hasBrewMetadata) {
        const has = (k: string) => Object.prototype.hasOwnProperty.call(rawRecord, k);
        const nextFlavorNotes = has('flavorNotes') && data.flavorNotes.length > 0 ? data.flavorNotes : null;
        const nextBrewMethods = has('brewMethods') && data.brewMethods.length > 0 ? data.brewMethods : null;
        const enrichedRows = await tx<ProductRow[]>`
          UPDATE public.products
          SET subtitle = CASE WHEN ${has('subtitle')} THEN COALESCE(NULLIF(${data.subtitle}, ''), subtitle) ELSE subtitle END,
              region = CASE WHEN ${has('region')} THEN COALESCE(NULLIF(${data.region}, ''), region) ELSE region END,
              altitude = CASE WHEN ${has('altitude')} THEN COALESCE(NULLIF(${data.altitude}, ''), altitude) ELSE altitude END,
              process = CASE WHEN ${has('process')} THEN COALESCE(NULLIF(${data.process}, ''), process) ELSE process END,
              flavor_notes = CASE WHEN ${nextFlavorNotes !== null} THEN ${tx.array(nextFlavorNotes ?? [])}::text[] ELSE flavor_notes END,
              acidity_score = CASE WHEN ${has('acidityScore')} THEN COALESCE(NULLIF(${data.acidityScore}, ''), acidity_score) ELSE acidity_score END,
              body_score = CASE WHEN ${has('bodyScore')} THEN COALESCE(NULLIF(${data.bodyScore}, ''), body_score) ELSE body_score END,
              sweetness_score = CASE WHEN ${has('sweetnessScore')} THEN COALESCE(NULLIF(${data.sweetnessScore}, ''), sweetness_score) ELSE sweetness_score END,
              cupping_score = CASE WHEN ${has('cuppingScore')} THEN ${data.cuppingScore} ELSE cupping_score END,
              roast_date_label = CASE WHEN ${has('roastDateLabel')} THEN COALESCE(NULLIF(${data.roastDateLabel}, ''), roast_date_label) ELSE roast_date_label END,
              rating = CASE WHEN ${has('rating')} THEN ${data.rating} ELSE rating END,
              badge_tag = CASE WHEN ${has('badgeTag')} THEN ${data.badgeTag ?? null} ELSE badge_tag END,
              brew_methods = CASE WHEN ${nextBrewMethods !== null} THEN ${tx.array(nextBrewMethods ?? [])}::text[] ELSE brew_methods END,
              tasting_notes = CASE WHEN ${has('tastingNotes') || has('flavorNotes')} THEN COALESCE(NULLIF(${data.tastingNotes || data.flavorNotes.join(', ')}, ''), tasting_notes) ELSE tasting_notes END
          WHERE id = ${productId}
          RETURNING
            id, category_id, roast_id, name, description, tasting_notes, image_url, is_active, version, deleted_at,
            subtitle, region, altitude, process, flavor_notes, acidity_score, body_score,
            sweetness_score, cupping_score, roast_date_label, rating, badge_tag, brew_methods
        `;
        if (enrichedRows[0]) {
          updatedProduct = enrichedRows[0];
        }
      }

      const keptVariantIds: string[] = [];

      for (const variant of data.variants) {
        if (variant.id) {
          // Never write stock in product metadata updates so concurrent checkouts stay intact (BUG-04).
          const updatedVariants =
            variant.version !== undefined
              ? await tx<ProductVariantRow[]>`
                  UPDATE public.product_variants
                  SET sku = ${variant.sku},
                      size_grams = ${variant.sizeGrams},
                      weight_grams = ${variant.weightGrams},
                      price_regular = ${variant.priceRegular},
                      price_member = ${variant.priceMember},
                      is_active = ${variant.isActive},
                      version = version + 1
                  WHERE id = ${variant.id}::uuid
                    AND product_id = ${productId}
                    AND version = ${variant.version}
                  RETURNING
                    id, product_id, sku, size_grams, weight_grams,
                    price_regular, price_member, stock, is_active, version
                `
              : await tx<ProductVariantRow[]>`
                  UPDATE public.product_variants
                  SET sku = ${variant.sku},
                      size_grams = ${variant.sizeGrams},
                      weight_grams = ${variant.weightGrams},
                      price_regular = ${variant.priceRegular},
                      price_member = ${variant.priceMember},
                      is_active = ${variant.isActive},
                      version = version + 1
                  WHERE id = ${variant.id}::uuid
                    AND product_id = ${productId}
                  RETURNING
                    id, product_id, sku, size_grams, weight_grams,
                    price_regular, price_member, stock, is_active, version
                `;

          if (!updatedVariants[0]) {
            const existingVariant = await tx<{ id: string }[]>`
              SELECT id
              FROM public.product_variants
              WHERE id = ${variant.id}::uuid
                AND product_id = ${productId}
              LIMIT 1
            `;
            if (!existingVariant[0]) {
              throw new InventoryError(404, 'Varian produk tidak ditemukan.');
            }
            throw new InventoryError(
              409,
              'Konflik versi varian produk: data telah diperbarui oleh admin lain.',
            );
          }
          keptVariantIds.push(updatedVariants[0].id);
        } else {
          const insertedVariants = await tx<ProductVariantRow[]>`
            INSERT INTO public.product_variants (
              product_id, sku, size_grams, weight_grams, price_regular, price_member, is_active
            ) VALUES (
              ${productId},
              ${variant.sku},
              ${variant.sizeGrams},
              ${variant.weightGrams},
              ${variant.priceRegular},
              ${variant.priceMember},
              ${variant.isActive}
            )
            RETURNING
              id, product_id, sku, size_grams, weight_grams,
              price_regular, price_member, stock, is_active, version
          `;
          keptVariantIds.push(insertedVariants[0].id);
        }
      }

      if (keptVariantIds.length > 0) {
        await tx`
          UPDATE public.product_variants
          SET is_active = false,
              version = version + 1
          WHERE product_id = ${productId}
            AND id <> ALL(${tx.array(keptVariantIds)}::uuid[])
            AND is_active = true
        `;
      }

      const finalVariants = await tx<ProductVariantRow[]>`
        SELECT
          id, product_id, sku, size_grams, weight_grams,
          price_regular, price_member, stock, is_active, version
        FROM public.product_variants
        WHERE product_id = ${productId}
        ORDER BY size_grams ASC, sku ASC
      `;

      return mapAdminProductRow(
        updatedProduct,
        finalVariants.map(mapProductVariantRow),
      );
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new InventoryError(409, 'SKU atau ukuran varian sudah digunakan.');
    }
    throw err;
  }
}

export async function softDeleteAdminProduct(
  productId: string,
  deps?: InventoryDeps,
): Promise<{ id: string; isActive: false; deletedAt: string }> {
  await resolveAdminActor(deps);
  const trimmedId = productId.trim();
  if (!trimmedId) {
    throw new InventoryError(400, 'ID produk wajib diisi.');
  }

  const sql = deps?.sql ?? getSql();
  const updatedRows = await sql<{ id: string; deleted_at: string | Date }[]>`
    UPDATE public.products
    SET is_active = false,
        deleted_at = now(),
        version = version + 1
    WHERE id = ${trimmedId}
      AND deleted_at IS NULL
    RETURNING id, deleted_at
  `;

  const deleted = updatedRows[0];
  if (!deleted) {
    throw new InventoryError(404, 'Produk tidak ditemukan.');
  }

  return {
    id: deleted.id,
    isActive: false,
    deletedAt: toIsoString(deleted.deleted_at) ?? new Date().toISOString(),
  };
}

export async function adjustVariantStock(
  variantId: string,
  rawInput: unknown,
  deps?: InventoryDeps,
): Promise<{ variant: ProductVariantDto; movement: StockMovementDto }> {
  const admin = await resolveAdminActor(deps);

  const idCheck = uuidParamSchema.safeParse(variantId);
  if (!idCheck.success) {
    throw new InventoryError(400, 'ID varian tidak valid.');
  }

  const parsed = stockAdjustSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new InventoryError(
      400,
      parsed.error.issues[0]?.message ?? 'Input penyesuaian stok tidak valid.',
      parsed.error.issues,
    );
  }

  const sql = deps?.sql ?? getSql();

  return sql.begin(async (tx) => {
    const updatedRows = await tx<ProductVariantRow[]>`
      UPDATE public.product_variants
      SET stock = stock + ${parsed.data.delta}
      WHERE id = ${variantId}::uuid
        AND stock + ${parsed.data.delta} >= 0
      RETURNING
        id, product_id, sku, size_grams, weight_grams,
        price_regular, price_member, stock, is_active, version
    `;

    const updatedVariant = updatedRows[0];
    if (!updatedVariant) {
      const existing = await tx<{ id: string }[]>`
        SELECT id
        FROM public.product_variants
        WHERE id = ${variantId}::uuid
        LIMIT 1
      `;
      if (!existing[0]) {
        throw new InventoryError(404, 'Varian produk tidak ditemukan.');
      }
      throw new InventoryError(
        409,
        'Stok tidak mencukupi untuk penyesuaian tersebut.',
      );
    }

    const balanceAfter = Number(updatedVariant.stock);
    const movementRows = await tx<StockMovementRow[]>`
      INSERT INTO public.stock_movements (
        variant_id, order_id, delta, balance_after, reason, note, actor_id
      ) VALUES (
        ${variantId}::uuid,
        ${null},
        ${parsed.data.delta},
        ${balanceAfter},
        ${parsed.data.reason},
        ${parsed.data.note},
        ${admin.id}::uuid
      )
      RETURNING
        id, variant_id, order_id, delta, balance_after,
        reason, note, actor_id, created_at
    `;

    const movement = mapStockMovementRow({
      ...movementRows[0],
      sku: updatedVariant.sku,
      size_grams: updatedVariant.size_grams,
      actor_email: admin.email,
    });

    return {
      variant: mapProductVariantRow(updatedVariant),
      movement,
    };
  });
}

export async function listStockMovements(
  request: Request,
  deps?: InventoryDeps,
): Promise<{ items: StockMovementDto[]; nextCursor: string | null }> {
  await resolveAdminActor(deps);
  const url = new URL(request.url);

  let limit: number;
  let cursor: { createdAt: string; id: string } | null = null;
  try {
    limit = parseKeysetLimit(url.searchParams.get('limit'), 20, 100);
    const rawCursor = url.searchParams.get('cursor');
    if (rawCursor !== null && rawCursor !== '') {
      cursor = decodeKeysetCursor(rawCursor);
      if (!uuidParamSchema.safeParse(cursor.id).success) {
        throw new InventoryError(400, 'Cursor paginasi tidak valid.');
      }
    }
  } catch (err) {
    if (err instanceof MemberServiceError) {
      throw new InventoryError(err.statusCode, err.message);
    }
    throw err;
  }

  const rawVariantId = url.searchParams.get('variantId')?.trim() ?? '';
  let variantFilter: string | null = null;
  if (rawVariantId) {
    if (!uuidParamSchema.safeParse(rawVariantId).success) {
      throw new InventoryError(400, 'Filter variantId tidak valid.');
    }
    variantFilter = rawVariantId;
  }

  const rawReason = url.searchParams.get('reason')?.trim() ?? '';
  let reasonFilter: StockAdjustReason | null = null;
  if (rawReason) {
    const parsedReason = stockAdjustReasonSchema.safeParse(rawReason);
    if (!parsedReason.success) {
      throw new InventoryError(400, 'Filter reason tidak valid.');
    }
    reasonFilter = parsedReason.data;
  }

  const sql = deps?.sql ?? getSql();
  const rows = await sql<StockMovementRow[]>`
    SELECT
      sm.id,
      sm.variant_id,
      pv.sku,
      p.name AS product_name,
      pv.size_grams,
      sm.order_id,
      sm.delta,
      sm.balance_after,
      sm.reason,
      sm.note,
      sm.actor_id,
      up.email AS actor_email,
      sm.created_at,
      to_char(sm.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_created_at
    FROM public.stock_movements sm
    INNER JOIN public.product_variants pv ON pv.id = sm.variant_id
    INNER JOIN public.products p ON p.id = pv.product_id
    LEFT JOIN public.user_profiles up ON up.id = sm.actor_id
    WHERE (${variantFilter}::uuid IS NULL OR sm.variant_id = ${variantFilter}::uuid)
      AND (${reasonFilter}::text IS NULL OR sm.reason = ${reasonFilter}::text)
      AND (
        ${cursor?.createdAt ?? null}::timestamptz IS NULL
        OR (sm.created_at, sm.id) < (${cursor?.createdAt ?? null}::timestamptz, ${cursor?.id ?? null}::uuid)
      )
    ORDER BY sm.created_at DESC, sm.id DESC
    LIMIT ${limit + 1}
  `;

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const items = pageRows.map(mapStockMovementRow);

  const lastRow = pageRows[pageRows.length - 1];
  const lastItem = items[items.length - 1];
  const nextCursor =
    hasMore && lastRow && lastItem
      ? encodeKeysetCursor(
          lastRow.cursor_created_at ?? lastItem.createdAt,
          lastItem.id,
        )
      : null;

  return { items, nextCursor };
}
