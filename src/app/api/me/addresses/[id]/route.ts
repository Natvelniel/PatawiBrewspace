import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import { enforceRateLimit } from '@/lib/services/request-context';
import {
  deleteMyAddress,
  MemberServiceError,
  updateMyAddress,
} from '@/lib/services/member';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'me-addr-write',
      limit: 20,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const { id } = await context.params;
    const updated = await updateMyAddress(request, id);
    return NextResponse.json(updated, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err instanceof AuthError || err instanceof MemberServiceError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('PATCH /api/me/addresses/[id] failed', err);
    return NextResponse.json(
      { error: 'Gagal memperbarui alamat.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'me-addr-write',
      limit: 20,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const { id } = await context.params;
    const result = await deleteMyAddress(request, id);
    return NextResponse.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err instanceof AuthError || err instanceof MemberServiceError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('DELETE /api/me/addresses/[id] failed', err);
    return NextResponse.json(
      { error: 'Gagal menghapus alamat.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
