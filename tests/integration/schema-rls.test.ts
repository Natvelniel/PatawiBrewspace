import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '../..');
const SCHEMA_PATH = path.join(
  ROOT_DIR,
  'supabase/migrations/001_commercial_schema.sql',
);
const SEED_PATH = path.join(
  ROOT_DIR,
  'supabase/migrations/002_seed_catalog.sql',
);
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--[^\r\n]*/g, '');
}

function normalizeWhitespace(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim();
}

function extractCreateTableBody(sql: string, tableName: string): string {
  const headerRegex = new RegExp(
    `create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?public\\.${tableName}\\s*\\(`,
    'i',
  );
  const match = headerRegex.exec(sql);
  if (!match) {
    throw new Error(`CREATE TABLE public.${tableName} not found`);
  }

  let depth = 1;
  let idx = match.index + match[0].length;
  while (idx < sql.length && depth > 0) {
    const ch = sql[idx];
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    idx++;
  }

  return sql.slice(match.index + match[0].length, idx - 1);
}

function splitTopLevelSqlTuples(valuesBlock: string): string[] {
  const tuples: string[] = [];
  let depth = 0;
  let inString = false;
  let start = -1;

  for (let i = 0; i < valuesBlock.length; i++) {
    const ch = valuesBlock[i];
    if (ch === "'" && valuesBlock[i - 1] !== '\\') {
      if (inString && valuesBlock[i + 1] === "'") {
        i++;
        continue;
      }
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === '(') {
      if (depth === 0) start = i + 1;
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0 && start !== -1) {
        tuples.push(valuesBlock.slice(start, i));
        start = -1;
      }
    }
  }

  return tuples;
}

describe('Schema & Seed SQL structural verification', () => {
  it('has both migration files present', () => {
    expect(existsSync(SCHEMA_PATH)).toBe(true);
    expect(existsSync(SEED_PATH)).toBe(true);
  });

  it('creates all 12 required public tables and enables RLS on every one', () => {
    const rawSql = readFileSync(SCHEMA_PATH, 'utf8');
    const cleanSql = normalizeWhitespace(stripSqlComments(rawSql));

    const tables = [
      'user_profiles',
      'categories',
      'roast_levels',
      'products',
      'product_variants',
      'store_settings',
      'orders',
      'order_items',
      'stock_movements',
      'order_status_logs',
      'payment_webhook_events',
      'notification_logs',
    ];

    for (const table of tables) {
      expect(cleanSql).toMatch(
        new RegExp(`create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?public\\.${table}\\s*\\(`, 'i'),
      );
      expect(cleanSql).toMatch(
        new RegExp(
          `alter\\s+table\\s+public\\.${table}\\s+enable\\s+row\\s+level\\s+security`,
          'i',
        ),
      );
    }
  });

  it('defines PRD 6.2 columns, CHECK constraints, UNIQUE constraints, and FKs', () => {
    const cleanSql = normalizeWhitespace(
      stripSqlComments(readFileSync(SCHEMA_PATH, 'utf8')),
    );

    const userProfiles = extractCreateTableBody(cleanSql, 'user_profiles');
    expect(userProfiles).toMatch(/id\s+uuid\s+primary\s+key\s+references\s+auth\.users\s*\(\s*id\s*\)\s+on\s+delete\s+cascade/i);
    expect(userProfiles).toMatch(/role\s+text\s+not\s+null\s+default\s+'customer'\s+check\s*\(\s*role\s+in\s*\(\s*'customer'\s*,\s*'admin'\s*,\s*'owner'\s*\)\s*\)/i);
    expect(userProfiles).toMatch(/member_status\s+text\s+not\s+null\s+default\s+'none'\s+check\s*\(\s*member_status\s+in\s*\(\s*'none'\s*,\s*'pending'\s*,\s*'active'\s*,\s*'suspended'\s*\)\s*\)/i);
    expect(userProfiles).toMatch(/approved_by\s+uuid\s+references\s+auth\.users\s*\(\s*id\s*\)/i);

    const categories = extractCreateTableBody(cleanSql, 'categories');
    expect(categories).toMatch(/id\s+text\s+primary\s+key/i);
    expect(categories).toMatch(/sort_order\s+int\s+not\s+null\s+default\s+0/i);
    expect(categories).toMatch(/is_active\s+boolean\s+not\s+null\s+default\s+true/i);

    const roastLevels = extractCreateTableBody(cleanSql, 'roast_levels');
    expect(roastLevels).toMatch(/id\s+text\s+primary\s+key/i);
    expect(roastLevels).toMatch(/is_active\s+boolean\s+not\s+null\s+default\s+true/i);

    const products = extractCreateTableBody(cleanSql, 'products');
    expect(products).toMatch(/category_id\s+text\s+references\s+public\.categories\s*\(\s*id\s*\)/i);
    expect(products).toMatch(/roast_id\s+text\s+references\s+public\.roast_levels\s*\(\s*id\s*\)/i);
    expect(products).toMatch(/deleted_at\s+timestamptz/i);
    expect(products).toMatch(/version\s+int\s+not\s+null\s+default\s+1/i);

    const variants = extractCreateTableBody(cleanSql, 'product_variants');
    expect(variants).toMatch(/product_id\s+text\s+not\s+null\s+references\s+public\.products\s*\(\s*id\s*\)\s+on\s+delete\s+restrict/i);
    expect(variants).toMatch(/sku\s+text\s+unique\s+not\s+null/i);
    expect(variants).toMatch(/size_grams\s+int\s+not\s+null\s+check\s*\(\s*size_grams\s*>\s*0\s*\)/i);
    expect(variants).toMatch(/weight_grams\s+int\s+not\s+null\s+check\s*\(\s*weight_grams\s*>=\s*size_grams\s*\)/i);
    expect(variants).toMatch(/price_regular\s+int\s+not\s+null\s+check\s*\(\s*price_regular\s*>\s*0\s*\)/i);
    expect(variants).toMatch(/price_member\s+int\s+not\s+null\s+check\s*\(\s*price_member\s*>\s*0\s+and\s+price_member\s*<=\s*price_regular\s*\)/i);
    expect(variants).toMatch(/stock\s+int\s+not\s+null\s+default\s+0\s+check\s*\(\s*stock\s*>=\s*0\s*\)/i);
    expect(variants).toMatch(/unique\s*\(\s*product_id\s*,\s*size_grams\s*\)/i);

    const storeSettings = extractCreateTableBody(cleanSql, 'store_settings');
    expect(storeSettings).toMatch(/key\s+text\s+primary\s+key/i);
    expect(storeSettings).toMatch(/value\s+jsonb\s+not\s+null/i);

    const orders = extractCreateTableBody(cleanSql, 'orders');
    expect(orders).toMatch(/user_id\s+uuid\s+references\s+auth\.users\s*\(\s*id\s*\)\s+on\s+delete\s+set\s+null/i);
    expect(orders).toMatch(/idempotency_key\s+text\s+unique\s+not\s+null/i);
    expect(orders).toMatch(/subtotal\s+int\s+not\s+null\s+check\s*\(\s*subtotal\s*>\s*0\s*\)/i);
    expect(orders).toMatch(/grand_total\s+int\s+not\s+null\s+check\s*\(\s*grand_total\s*>=\s*0\s*\)/i);
    expect(orders).toMatch(
      /status\s+text\s+not\s+null\s+check\s*\(\s*status\s+in\s*\(\s*'Menunggu Pembayaran'\s*,\s*'Baru'\s*,\s*'Diproses'\s*,\s*'Siap Diambil'\s*,\s*'Dikirim'\s*,\s*'Selesai'\s*,\s*'Dibatalkan'\s*,\s*'Kedaluwarsa'\s*\)\s*\)/i,
    );
    expect(orders).toMatch(
      /payment_status\s+text\s+not\s+null\s+check\s*\(\s*payment_status\s+in\s*\(\s*'unpaid'\s*,\s*'paid'\s*,\s*'expired'\s*,\s*'failed'\s*,\s*'refunded'\s*\)\s*\)/i,
    );

    const orderItems = extractCreateTableBody(cleanSql, 'order_items');
    expect(orderItems).toMatch(/order_id\s+text\s+not\s+null\s+references\s+public\.orders\s*\(\s*id\s*\)\s+on\s+delete\s+cascade/i);
    expect(orderItems).toMatch(/product_id\s+text\s+not\s+null\s+references\s+public\.products\s*\(\s*id\s*\)/i);
    expect(orderItems).toMatch(/variant_id\s+uuid\s+not\s+null\s+references\s+public\.product_variants\s*\(\s*id\s*\)/i);
    expect(orderItems).toMatch(
      /grind_profile\s+text\s+not\s+null\s+check\s*\(\s*grind_profile\s+in\s*\(\s*'Biji Utuh'\s*,\s*'Giling Kasar'\s*,\s*'Giling Medium'\s*,\s*'Giling Halus'\s*\)\s*\)/i,
    );
    expect(orderItems).toMatch(/qty\s+int\s+not\s+null\s+check\s*\(\s*qty\s+between\s+1\s+and\s+100\s*\)/i);
    expect(orderItems).toMatch(/unit_price\s+int\s+not\s+null\s+check\s*\(\s*unit_price\s*>\s*0\s*\)/i);
    expect(orderItems).toMatch(/line_total\s+int\s+not\s+null\s+check\s*\(\s*line_total\s*>\s*0\s*\)/i);

    const stockMovements = extractCreateTableBody(cleanSql, 'stock_movements');
    expect(stockMovements).toMatch(/variant_id\s+uuid\s+not\s+null\s+references\s+public\.product_variants\s*\(\s*id\s*\)/i);
    expect(stockMovements).toMatch(/balance_after\s+int\s+not\s+null\s+check\s*\(\s*balance_after\s*>=\s*0\s*\)/i);
    expect(stockMovements).toMatch(
      /reason\s+text\s+not\s+null\s+check\s*\(\s*reason\s+in\s*\(\s*'order_reserve'\s*,\s*'order_cancel_restock'\s*,\s*'order_expired_restock'\s*,\s*'admin_adjust'\s*,\s*'initial_stock'\s*\)\s*\)/i,
    );
    expect(stockMovements).toMatch(/actor_id\s+uuid\s+references\s+auth\.users\s*\(\s*id\s*\)/i);

    const orderStatusLogs = extractCreateTableBody(cleanSql, 'order_status_logs');
    expect(orderStatusLogs).toMatch(/order_id\s+text\s+not\s+null\s+references\s+public\.orders\s*\(\s*id\s*\)\s+on\s+delete\s+cascade/i);

    const webhookEvents = extractCreateTableBody(cleanSql, 'payment_webhook_events');
    expect(webhookEvents).toMatch(/event_id\s+text\s+primary\s+key/i);

    const notificationLogs = extractCreateTableBody(cleanSql, 'notification_logs');
    expect(notificationLogs).toMatch(/order_id\s+text\s+references\s+public\.orders\s*\(\s*id\s*\)/i);
    expect(notificationLogs).toMatch(/message_body\s+text\s+not\s+null/i);
  });

  it('creates all required FK indexes and partial indexes', () => {
    const cleanSql = normalizeWhitespace(
      stripSqlComments(readFileSync(SCHEMA_PATH, 'utf8')),
    );

    const expectedIndexPatterns = [
      /create\s+index\s+\w+\s+on\s+public\.user_profiles\s*\(\s*approved_by\s*\)/i,
      /create\s+index\s+\w+\s+on\s+public\.products\s*\(\s*category_id\s*\)/i,
      /create\s+index\s+\w+\s+on\s+public\.products\s*\(\s*roast_id\s*\)/i,
      /create\s+index\s+products_active_idx\s+on\s+public\.products\s*\(\s*category_id\s*,\s*roast_id\s*\)\s+where\s+is_active\s*=\s*true\s+and\s+deleted_at\s+is\s+null/i,
      /create\s+index\s+\w+\s+on\s+public\.product_variants\s*\(\s*product_id\s*\)/i,
      /create\s+index\s+orders_token_hash_idx\s+on\s+public\.orders\s*\(\s*token_hash\s*\)/i,
      /create\s+index\s+\w+\s+on\s+public\.orders\s*\(\s*created_at\s+desc/i,
      /create\s+index\s+\w+\s+on\s+public\.orders\s*\(\s*status/i,
      /create\s+index\s+\w+\s+on\s+public\.orders\s*\(\s*user_id/i,
      /create\s+index\s+orders_pending_expiry_idx\s+on\s+public\.orders\s*\(\s*expires_at\s*\)\s+where\s+status\s*=\s*'Menunggu Pembayaran'/i,
      /create\s+index\s+\w+\s+on\s+public\.order_items\s*\(\s*order_id\s*\)/i,
      /create\s+index\s+\w+\s+on\s+public\.order_items\s*\(\s*product_id\s*\)/i,
      /create\s+index\s+\w+\s+on\s+public\.order_items\s*\(\s*variant_id\s*\)/i,
      /create\s+index\s+\w+\s+on\s+public\.stock_movements\s*\(\s*variant_id\s*,\s*created_at\s+desc\s*\)/i,
      /create\s+index\s+\w+\s+on\s+public\.order_status_logs\s*\(\s*order_id\s*,\s*created_at\s+desc\s*\)/i,
    ];

    for (const pattern of expectedIndexPatterns) {
      expect(cleanSql).toMatch(pattern);
    }
  });

  it('places handle_new_user and set_updated_at in private schema with strict security settings', () => {
    const cleanSql = normalizeWhitespace(
      stripSqlComments(readFileSync(SCHEMA_PATH, 'utf8')),
    );

    expect(cleanSql).toMatch(/create\s+schema\s+if\s+not\s+exists\s+private/i);
    expect(cleanSql).toMatch(/revoke\s+all\s+on\s+schema\s+private\s+from\s+public/i);
    expect(cleanSql).toMatch(
      /create\s+(?:or\s+replace\s+)?function\s+private\.handle_new_user\s*\(\s*\)\s+returns\s+trigger[\s\S]*?security\s+definer[\s\S]*?set\s+search_path\s*=\s*''/i,
    );
    expect(cleanSql).not.toMatch(/create\s+(?:or\s+replace\s+)?function\s+public\.handle_new_user/i);
    expect(cleanSql).toMatch(
      /revoke\s+all\s+on\s+function\s+private\.handle_new_user\s*\(\s*\)\s+from\s+public/i,
    );
    expect(cleanSql).toMatch(
      /create\s+trigger\s+on_auth_user_created\s+after\s+insert\s+on\s+auth\.users\s+for\s+each\s+row\s+execute\s+function\s+private\.handle_new_user\s*\(\s*\)/i,
    );

    // Must hardcode customer/none and never read privilege fields from user metadata.
    expect(cleanSql).toMatch(/insert\s+into\s+public\.user_profiles[\s\S]*?'customer'[\s\S]*?'none'/i);
    expect(cleanSql).toMatch(
      /create\s+(?:or\s+replace\s+)?function\s+private\.set_updated_at\s*\(\s*\)\s+returns\s+trigger[\s\S]*?set\s+search_path\s*=\s*''/i,
    );

    for (const table of [
      'user_profiles',
      'products',
      'product_variants',
      'store_settings',
      'orders',
    ]) {
      expect(cleanSql).toMatch(
        new RegExp(
          `create\\s+trigger\\s+\\w+\\s+before\\s+update\\s+on\\s+public\\.${table}\\s+for\\s+each\\s+row\\s+execute\\s+function\\s+private\\.set_updated_at\\s*\\(\\s*\\)`,
          'i',
        ),
      );
    }
  });

  it('enforces Supabase RLS best practices with zero deprecated auth.role(), user_metadata, or browser writes', () => {
    const rawSql = readFileSync(SCHEMA_PATH, 'utf8');
    const cleanSql = normalizeWhitespace(stripSqlComments(rawSql));

    expect(rawSql).not.toMatch(/auth\.role\s*\(/i);
    expect(cleanSql).not.toMatch(/user_metadata/i);
    expect(cleanSql).not.toMatch(/for\s+(insert|update|delete|all)\b/i);

    // Every auth.uid() inside policies must be wrapped in (select auth.uid()).
    const strippedSelectAuthUid = cleanSql.replace(/\(\s*select\s+auth\.uid\(\)\s*\)/gi, '');
    expect(strippedSelectAuthUid).not.toMatch(/auth\.uid\s*\(/i);

    expect(cleanSql).toMatch(
      /create\s+policy\s+\w+\s+on\s+public\.categories\s+for\s+select\s+to\s+anon\s*,\s*authenticated\s+using\s*\(\s*is_active\s*=\s*true\s*\)/i,
    );
    expect(cleanSql).toMatch(
      /create\s+policy\s+\w+\s+on\s+public\.roast_levels\s+for\s+select\s+to\s+anon\s*,\s*authenticated\s+using\s*\(\s*is_active\s*=\s*true\s*\)/i,
    );
    expect(cleanSql).toMatch(
      /create\s+policy\s+\w+\s+on\s+public\.products\s+for\s+select\s+to\s+anon\s*,\s*authenticated\s+using\s*\(\s*is_active\s*=\s*true\s+and\s+deleted_at\s+is\s+null\s*\)/i,
    );
    expect(cleanSql).toMatch(
      /create\s+policy\s+\w+\s+on\s+public\.product_variants\s+for\s+select\s+to\s+anon\s*,\s*authenticated\s+using\s*\([\s\S]*?is_active\s*=\s*true[\s\S]*?public\.products[\s\S]*?\)/i,
    );
    expect(cleanSql).toMatch(
      /create\s+policy\s+\w+\s+on\s+public\.store_settings\s+for\s+select\s+to\s+anon\s*,\s*authenticated/i,
    );

    expect(cleanSql).toMatch(
      /create\s+policy\s+\w+\s+on\s+public\.user_profiles\s+for\s+select\s+to\s+authenticated\s+using\s*\(\s*\(\s*select\s+auth\.uid\(\)\s*\)\s*=\s*id\s*\)/i,
    );
    expect(cleanSql).toMatch(
      /create\s+policy\s+\w+\s+on\s+public\.orders\s+for\s+select\s+to\s+authenticated\s+using\s*\(\s*\(\s*select\s+auth\.uid\(\)\s*\)\s*=\s*user_id\s*\)/i,
    );
    expect(cleanSql).toMatch(
      /create\s+policy\s+\w+\s+on\s+public\.order_items\s+for\s+select\s+to\s+authenticated\s+using\s*\(\s*exists\s*\(\s*select\s+1\s+from\s+public\.orders\s+o\s+where\s+o\.id\s*=\s*order_items\.order_id\s+and\s+o\.user_id\s*=\s*\(\s*select\s+auth\.uid\(\)\s*\)\s*\)\s*\)/i,
    );

    // Internal tables must have zero policies and zero grants to browser roles.
    for (const internalTable of [
      'stock_movements',
      'order_status_logs',
      'payment_webhook_events',
      'notification_logs',
    ]) {
      expect(cleanSql).not.toMatch(
        new RegExp(`create\\s+policy\\s+\\w+\\s+on\\s+public\\.${internalTable}`, 'i'),
      );
      expect(cleanSql).not.toMatch(
        new RegExp(`grant\\s+[^;]*\\bpublic\\.${internalTable}\\b`, 'i'),
      );
    }

    expect(cleanSql).toMatch(
      /grant\s+select\s+on\s+public\.categories\s*,\s*public\.roast_levels\s*,\s*public\.products\s*,\s*public\.product_variants\s*,\s*public\.store_settings\s+to\s+anon\s*,\s*authenticated/i,
    );
    expect(cleanSql).toMatch(
      /grant\s+select\s+on\s+public\.user_profiles\s*,\s*public\.orders\s*,\s*public\.order_items\s+to\s+authenticated/i,
    );
  });

  it('seeds 3 categories, 3 roast levels, 14 product_variants with matching initial_stock, and store_settings', () => {
    const cleanSeed = normalizeWhitespace(
      stripSqlComments(readFileSync(SEED_PATH, 'utf8')),
    );

    expect(cleanSeed).toMatch(/insert\s+into\s+public\.categories/i);
    expect(cleanSeed).toMatch(/'arabica'/i);
    expect(cleanSeed).toMatch(/'robusta'/i);
    expect(cleanSeed).toMatch(/'blend'/i);

    expect(cleanSeed).toMatch(/insert\s+into\s+public\.roast_levels/i);
    expect(cleanSeed).toMatch(/'light'/i);
    expect(cleanSeed).toMatch(/'medium'/i);
    expect(cleanSeed).toMatch(/'dark'/i);

    expect(cleanSeed).toMatch(/fijne/i);
    expect(cleanSeed).toMatch(/mazzel/i);
    expect(cleanSeed).toMatch(/robusta/i);

    const variantInsertMatch =
      /insert\s+into\s+public\.product_variants\s*\([^)]+\)\s*values\s*([\s\S]*?)(?:on\s+conflict|;)/i.exec(
        cleanSeed,
      );
    expect(variantInsertMatch).not.toBeNull();
    const variantTuples = splitTopLevelSqlTuples(variantInsertMatch![1]);
    expect(variantTuples).toHaveLength(14);

    for (const tuple of variantTuples) {
      const cols = tuple.split(',').map((c) => c.trim());
      const sizeGrams = Number(cols[3]);
      const weightGrams = Number(cols[4]);
      const priceRegular = Number(cols[5]);
      const priceMember = Number(cols[6]);
      const stock = Number(cols[7]);
      expect(sizeGrams).toBeGreaterThan(0);
      expect(weightGrams).toBeGreaterThanOrEqual(sizeGrams);
      expect(priceRegular).toBeGreaterThan(0);
      expect(priceMember).toBeGreaterThan(0);
      expect(priceMember).toBeLessThanOrEqual(priceRegular);
      expect(stock).toBeGreaterThanOrEqual(0);
    }

    expect(cleanSeed).toMatch(/insert\s+into\s+public\.stock_movements[\s\S]*?'initial_stock'/i);
    expect(cleanSeed).toMatch(/insert\s+into\s+public\.store_settings/i);
    expect(cleanSeed).toMatch(/'store_status'/i);
    expect(cleanSeed).toMatch(/'shipping_config'/i);
    expect(cleanSeed).toMatch(/'payment_config'/i);
  });

  it('ships valid brand-accurate [FOTO PRODUK] SVG assets for every /img/ path in 002_seed_catalog.sql', () => {
    const rawSeed = readFileSync(SEED_PATH, 'utf8');
    const imgMatches = Array.from(
      new Set(rawSeed.match(/\/img\/[a-z0-9._-]+\.svg/gi) ?? []),
    );

    expect(imgMatches.length).toBeGreaterThanOrEqual(4);
    expect(imgMatches).toContain('/img/placeholder-bean.svg');
    expect(imgMatches).toContain('/img/fijne.svg');
    expect(imgMatches).toContain('/img/mazzel.svg');
    expect(imgMatches).toContain('/img/robusta.svg');

    for (const imgPath of imgMatches) {
      const filePath = path.join(PUBLIC_DIR, imgPath.replace(/^\//, ''));
      expect(existsSync(filePath)).toBe(true);
      const svg = readFileSync(filePath, 'utf8');
      expect(svg).toMatch(/<svg\b/i);
      expect(svg).toContain('#3E2723');
      expect(svg).toContain('#F5EDE4');
      expect(svg).toContain('#D99B52');
      expect(svg).toContain('[FOTO PRODUK]');
    }
  });
});

class RollbackSentinel extends Error {
  constructor() {
    super('ROLLBACK_TEST_TRANSACTION');
  }
}

describe.skipIf(!process.env.TEST_DATABASE_URL)(
  'Live PostgreSQL schema, trigger & RLS verification',
  () => {
    let sql: postgres.Sql;

    beforeAll(() => {
      sql = postgres(process.env.TEST_DATABASE_URL!, {
        prepare: false,
        max: 1,
        idle_timeout: 10,
        connect_timeout: 10,
      });
    });

    afterAll(async () => {
      await sql.end();
    });

    async function withRollback(
      fn: (tx: postgres.TransactionSql) => Promise<void>,
    ): Promise<void> {
      try {
        await sql.begin(async (tx) => {
          await fn(tx);
          throw new RollbackSentinel();
        });
      } catch (err) {
        if (!(err instanceof RollbackSentinel)) {
          throw err;
        }
      }
    }

    it('rejects price_member > price_regular and negative stock via CHECK constraints', async () => {
      await withRollback(async (tx) => {
        await tx`
          INSERT INTO public.products (id, category_id, roast_id, name, image_url)
          VALUES ('test-kopi', 'arabica', 'medium', 'Test Kopi', '/img/placeholder-bean.svg')
        `;

        await expect(
          tx.savepoint((sp) =>
            sp`
              INSERT INTO public.product_variants (
                product_id, sku, size_grams, weight_grams, price_regular, price_member, stock
              ) VALUES (
                'test-kopi', 'TEST-BAD-PRICE', 200, 240, 80000, 90000, 5
              )
            `,
          ),
        ).rejects.toMatchObject({ code: '23514' });

        await expect(
          tx.savepoint((sp) =>
            sp`
              INSERT INTO public.product_variants (
                product_id, sku, size_grams, weight_grams, price_regular, price_member, stock
              ) VALUES (
                'test-kopi', 'TEST-NEG-STOCK', 200, 240, 80000, 70000, -1
              )
            `,
          ),
        ).rejects.toMatchObject({ code: '23514' });
      });
    });

    it('creates user_profiles with role=customer and member_status=none on auth.users insert', async () => {
      await withRollback(async (tx) => {
        const userId = '99999999-9999-4999-8999-999999999901';
        await tx`
          INSERT INTO auth.users (
            id, instance_id, aud, role, email, encrypted_password,
            email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
            created_at, updated_at
          ) VALUES (
            ${userId}::uuid,
            '00000000-0000-0000-0000-000000000000'::uuid,
            'authenticated',
            'authenticated',
            'trigger-test@patawi.local',
            '$2a$10$testonlyhash',
            now(),
            '{}'::jsonb,
            '{"full_name":"Tester Patawi","role":"admin","member_status":"active"}'::jsonb,
            now(),
            now()
          )
        `;

        const rows = await tx`
          SELECT id, email, full_name, role, member_status, member_tier
          FROM public.user_profiles
          WHERE id = ${userId}::uuid
        `;

        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          id: userId,
          email: 'trigger-test@patawi.local',
          full_name: 'Tester Patawi',
          role: 'customer',
          member_status: 'none',
          member_tier: 'regular',
        });
      });
    });

    it('restricts anon to active catalog SELECT only and blocks all browser writes', async () => {
      await withRollback(async (tx) => {
        await tx`
          INSERT INTO public.products (id, category_id, roast_id, name, image_url, is_active)
          VALUES ('hidden-kopi', 'arabica', 'medium', 'Hidden Kopi', '/img/placeholder-bean.svg', false)
        `;
        await tx`
          INSERT INTO public.products (id, category_id, roast_id, name, image_url, is_active, deleted_at)
          VALUES ('deleted-kopi', 'arabica', 'medium', 'Deleted Kopi', '/img/placeholder-bean.svg', true, now())
        `;
        await tx`
          INSERT INTO public.product_variants (
            product_id, sku, size_grams, weight_grams, price_regular, price_member, stock, is_active
          ) VALUES (
            'deleted-kopi', 'TEST-DELETED-200', 200, 240, 80000, 70000, 5, true
          )
        `;

        await tx.savepoint(async (sp) => {
          await sp`SET LOCAL ROLE anon`;
          const visibleProducts = await sp`
            SELECT id FROM public.products WHERE id IN ('hidden-kopi', 'deleted-kopi')
          `;
          expect(visibleProducts).toHaveLength(0);

          const hiddenVariants = await sp`
            SELECT sku FROM public.product_variants WHERE sku = 'TEST-DELETED-200'
          `;
          expect(hiddenVariants).toHaveLength(0);

          const activeVariants = await sp`SELECT id FROM public.product_variants`;
          expect(activeVariants.length).toBeGreaterThanOrEqual(14);
        });

        for (const mutation of [
          (sp: postgres.TransactionSql) =>
            sp`INSERT INTO public.products (id, name, image_url) VALUES ('x', 'X', '/img/fijne.svg')`,
          (sp: postgres.TransactionSql) =>
            sp`UPDATE public.product_variants SET stock = 999`,
          (sp: postgres.TransactionSql) =>
            sp`INSERT INTO public.orders (id, token_hash, idempotency_key, customer_name, customer_wa, shipping_method, shipping_address, subtotal, grand_total, status, payment_status) VALUES ('PTW-TEST-1', 'h', 'k', 'A', '6281234567890', 'self_pickup', 'PWT', 1000, 1000, 'Baru', 'unpaid')`,
          (sp: postgres.TransactionSql) =>
            sp`SELECT id FROM public.stock_movements`,
        ]) {
          await expect(
            tx.savepoint(async (sp) => {
              await sp`SET LOCAL ROLE anon`;
              return mutation(sp);
            }),
          ).rejects.toMatchObject({ code: '42501' });
        }
      });
    });

    it('isolates authenticated user A from user B orders, order_items, and user_profiles', async () => {
      await withRollback(async (tx) => {
        const userA = '99999999-9999-4999-8999-999999999911';
        const userB = '99999999-9999-4999-8999-999999999912';

        for (const [id, email] of [
          [userA, 'user-a@patawi.local'],
          [userB, 'user-b@patawi.local'],
        ]) {
          await tx`
            INSERT INTO auth.users (
              id, instance_id, aud, role, email, encrypted_password,
              email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
              created_at, updated_at
            ) VALUES (
              ${id}::uuid,
              '00000000-0000-0000-0000-000000000000'::uuid,
              'authenticated',
              'authenticated',
              ${email},
              '$2a$10$testonlyhash',
              now(),
              '{}'::jsonb,
              '{}'::jsonb,
              now(),
              now()
            )
          `;
        }

        const [variant] = await tx<{ id: string; product_id: string }[]>`
          SELECT id, product_id FROM public.product_variants LIMIT 1
        `;

        await tx`
          INSERT INTO public.orders (
            id, user_id, token_hash, idempotency_key, customer_name, customer_wa,
            shipping_method, shipping_address, subtotal, grand_total, status, payment_status
          ) VALUES
          ('PTW-20261210-A00001', ${userA}::uuid, 'hash-a', 'idem-a', 'User A', '6281111111111', 'self_pickup', 'Purwokerto', 85000, 85000, 'Baru', 'paid'),
          ('PTW-20261210-B00001', ${userB}::uuid, 'hash-b', 'idem-b', 'User B', '6282222222222', 'self_pickup', 'Purwokerto', 85000, 85000, 'Baru', 'paid')
        `;

        await tx`
          INSERT INTO public.order_items (
            order_id, product_id, variant_id, product_name_snapshot,
            size_grams_snapshot, grind_profile, qty, unit_price, line_total
          ) VALUES
          ('PTW-20261210-A00001', ${variant.product_id}, ${variant.id}::uuid, 'Fijne Arabica', 200, 'Biji Utuh', 1, 85000, 85000),
          ('PTW-20261210-B00001', ${variant.product_id}, ${variant.id}::uuid, 'Fijne Arabica', 200, 'Biji Utuh', 1, 85000, 85000)
        `;

        await tx.savepoint(async (sp) => {
          await sp`SET LOCAL ROLE authenticated`;
          await sp`
            SELECT set_config(
              'request.jwt.claims',
              ${JSON.stringify({ sub: userA, role: 'authenticated' })},
              true
            )
          `;

          const visibleOrders = await sp`SELECT id FROM public.orders`;
          expect(visibleOrders.map((r) => r.id)).toEqual(['PTW-20261210-A00001']);

          const visibleItems = await sp`SELECT order_id FROM public.order_items`;
          expect(visibleItems.map((r) => r.order_id)).toEqual(['PTW-20261210-A00001']);

          const visibleProfiles = await sp`SELECT id FROM public.user_profiles`;
          expect(visibleProfiles.map((r) => r.id)).toEqual([userA]);
        });
      });
    });

    it('contains the 14 seeded variants, matching initial_stock movements, and store_settings', async () => {
      const [{ count: variantCount }] = await sql<{ count: string }[]>`
        SELECT count(*)::text AS count FROM public.product_variants
      `;
      const [{ count: initialMovementCount }] = await sql<{ count: string }[]>`
        SELECT count(*)::text AS count
        FROM public.stock_movements
        WHERE reason = 'initial_stock'
      `;
      const settings = await sql<{ key: string }[]>`
        SELECT key FROM public.store_settings ORDER BY key
      `;

      expect(Number(variantCount)).toBe(14);
      expect(Number(initialMovementCount)).toBe(14);
      expect(settings.map((s) => s.key)).toEqual([
        'payment_config',
        'shipping_config',
        'store_status',
      ]);
    });
  },
);
