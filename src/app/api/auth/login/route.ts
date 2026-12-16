import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError } from '@/lib/api-error';
import { setSessionCookie, verifyPin } from '@/lib/auth';
import { INPUT_LIMITS } from '@/lib/input-guard';
import {
  checkRateLimit,
  getClientIp,
  parseSafeJsonBody,
  resetRateLimit,
} from '@/lib/request-guard';

export const dynamic = 'force-dynamic';

const loginSchema = z.object({
  role: z.enum(['treasurer', 'admin']),
  pin: z
    .string()
    .trim()
    .min(1, 'PIN/Password wajib diisi.')
    .max(INPUT_LIMITS.PIN, `PIN/Password maksimal ${INPUT_LIMITS.PIN} karakter.`),
});

export async function POST(req: NextRequest) {
  try {
    const body = await parseSafeJsonBody(req, 1024);
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Input login tidak valid.' },
        { status: 400 }
      );
    }

    const { role, pin } = parsed.data;
    const ip = getClientIp(req);
    const ipBucket = `login:${role}:${ip}`;
    const globalBucket = `login:global:${role}`;

    // Batasi maksimal 5 percobaan per 15 menit per IP + role
    const ipRate = checkRateLimit(ipBucket, 5, 15 * 60 * 1000);
    if (!ipRate.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan PIN salah. Coba lagi dalam ${Math.ceil(ipRate.retryAfterSec / 60)} menit.`,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(ipRate.retryAfterSec) },
        }
      );
    }

    // Circuit breaker global anti-distributed brute-force / IP spoofing (maks 20 percobaan / 15 menit)
    const globalRate = checkRateLimit(globalBucket, 20, 15 * 60 * 1000);
    if (!globalRate.allowed) {
      return NextResponse.json(
        {
          error: `Portal login sementara dikunci karena aktivitas mencurigakan. Coba lagi dalam ${Math.ceil(globalRate.retryAfterSec / 60)} menit.`,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(globalRate.retryAfterSec) },
        }
      );
    }

    if (!verifyPin(role, pin)) {
      return NextResponse.json(
        { error: 'PIN atau password salah. Silakan periksa kembali.' },
        { status: 401 }
      );
    }

    resetRateLimit(ipBucket);
    resetRateLimit(globalBucket);
    await setSessionCookie(role);
    return NextResponse.json({ ok: true, role });
  } catch (error) {
    return handleApiError(error, 'Format request login tidak valid.');
  }
}
