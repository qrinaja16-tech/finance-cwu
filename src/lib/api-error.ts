import { NextResponse } from 'next/server';
import { AuthConfigError } from '@/lib/auth';
import { DbNotConfiguredError } from '@/lib/db';
import { MidtransApiError, MidtransConfigError } from '@/lib/midtrans';
import { RequestGuardError } from '@/lib/request-guard';

export function handleApiError(error: unknown, fallbackMessage: string) {
  if (error instanceof RequestGuardError) {
    return NextResponse.json(
      { error: error.message },
      {
        status: error.status,
        headers: error.retryAfterSec
          ? { 'Retry-After': String(error.retryAfterSec) }
          : undefined,
      }
    );
  }

  if (error instanceof AuthConfigError) {
    return NextResponse.json(
      { error: error.message, code: 'AUTH_NOT_CONFIGURED' },
      { status: 503 }
    );
  }

  if (error instanceof DbNotConfiguredError) {
    return NextResponse.json(
      { error: error.message, code: 'DB_NOT_CONFIGURED' },
      { status: 503 }
    );
  }

  if (error instanceof MidtransConfigError) {
    return NextResponse.json(
      { error: error.message, code: 'MIDTRANS_NOT_CONFIGURED' },
      { status: 503 }
    );
  }

  if (error instanceof MidtransApiError) {
    return NextResponse.json(
      { error: error.message, code: 'MIDTRANS_ERROR' },
      { status: error.statusCode >= 400 && error.statusCode < 600 ? error.statusCode : 502 }
    );
  }

  console.error('[API Error]', error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
