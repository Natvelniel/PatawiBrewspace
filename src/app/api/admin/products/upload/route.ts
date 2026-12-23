import crypto from 'node:crypto';
import { requireAdmin } from '@/lib/auth/guards';
import { createSupabaseServerClient } from '@/lib/auth/supabase-server';
import { assertRuntimeConfig } from '@/lib/config/env';
import {
  adminErrorResponse,
  enforceRateLimit,
  jsonNoStore,
} from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

const BUCKET_NAME = 'product-images';
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

type DetectedImageType = {
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: 'jpg' | 'png' | 'webp';
};

function detectImageTypeFromBytes(bytes: Uint8Array): DetectedImageType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // WebP: RIFF....WEBP
  const isRiff =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46;
  const isWebp =
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  if (isRiff && isWebp) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  return null;
}

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'admin-image-upload',
      limit: 20,
      windowMs: 5 * 60_000,
    });
    if (limited) return limited;

    await requireAdmin(request);

    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      return jsonNoStore(
        { error: 'Permintaan harus berupa multipart/form-data.' },
        400,
      );
    }

    const rawContentLength = request.headers.get('content-length');
    if (rawContentLength) {
      const contentLength = Number(rawContentLength);
      if (
        Number.isFinite(contentLength) &&
        contentLength > MAX_UPLOAD_BYTES + 64 * 1024
      ) {
        return jsonNoStore(
          { error: 'Ukuran gambar maksimal 2 MB.' },
          413,
        );
      }
    }

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return jsonNoStore({ error: 'File gambar wajib dipilih.' }, 400);
    }

    if (file.size <= 0) {
      return jsonNoStore({ error: 'File gambar kosong.' }, 400);
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return jsonNoStore(
        { error: 'Ukuran gambar maksimal 2 MB.' },
        413,
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectImageTypeFromBytes(buffer);
    if (!detected) {
      return jsonNoStore(
        { error: 'Format file tidak didukung. Gunakan gambar JPG, PNG, atau WebP.' },
        400,
      );
    }

    const supabase = await createSupabaseServerClient(request);
    const objectPath = `products/${crypto.randomUUID()}.${detected.ext}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(objectPath, buffer, {
        contentType: detected.mime,
        upsert: false,
        cacheControl: '31536000',
      });

    if (uploadError) {
      const msg = uploadError.message || 'Gagal mengunggah gambar.';
      const isBucketMissing = /bucket.*not found|does not exist/i.test(msg);
      return jsonNoStore(
        {
          error: isBucketMissing
            ? 'Bucket Supabase Storage "product-images" belum tersedia. Jalankan migrasi supabase/migrations/007_product_images_storage.sql terlebih dahulu.'
            : `Gagal mengunggah gambar ke storage: ${msg}`,
        },
        isBucketMissing ? 503 : 502,
      );
    }

    const { data: publicData } = supabase.storage
      .from(BUCKET_NAME)
      .getPublicUrl(objectPath);

    return jsonNoStore({ url: publicData.publicUrl }, 201);
  } catch (err) {
    return adminErrorResponse(
      err,
      'POST /api/admin/products/upload',
      'Gagal mengunggah foto produk.',
    );
  }
}
