import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth/guards';
import { assertRuntimeConfig } from '@/lib/config/env';
import {
  MemberServiceError,
  submitMemberRequest,
} from '@/lib/services/member';
import { enforceRateLimit } from '@/lib/services/request-context';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  assertRuntimeConfig();

  try {
    const limited = await enforceRateLimit(request, {
      prefix: 'member-request',
      limit: 10,
      windowMs: 15 * 60_000,
    });
    if (limited) return limited;

    const updated = await submitMemberRequest(request);
    return NextResponse.json(updated, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (err instanceof MemberServiceError) {
      return NextResponse.json(
        {
          error: err.message,
          ...(err.issues ? { issues: err.issues } : {}),
        },
        { status: err.statusCode, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('POST /api/me/member-request failed', err);
    return NextResponse.json(
      { error: 'Gagal mengajukan permohonan member.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
