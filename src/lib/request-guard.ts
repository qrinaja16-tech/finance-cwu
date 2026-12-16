import type { NextRequest } from 'next/server';

export class RequestGuardError extends Error {
  status: number;
  retryAfterSec?: number;

  constructor(message: string, status = 400, retryAfterSec?: number) {
    super(message);
    this.name = 'RequestGuardError';
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const RAW_PROTO_KEY_REGEX = /"(__proto__|constructor|prototype)"\s*:/;

function hasPrototypePollution(value: unknown, depth = 0): boolean {
  if (depth > 8 || value === null || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasPrototypePollution(item, depth + 1));
  }
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return true;
    }
    if (hasPrototypePollution((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Parsing body JSON secara ketat:
 * - Menolak unggahan file (multipart/form-data, octet-stream, text/html, dll)
 * - Membatasi ukuran payload agar terhindar dari DoS
 * - Menolak payload prototype pollution (baik dari raw key maupun object key)
 */
export async function parseSafeJsonBody<T = Record<string, unknown>>(
  req: NextRequest,
  maxBytes = 16384
): Promise<T> {
  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    throw new RequestGuardError(
      'Tipe konten ditolak. Hanya payload JSON (application/json) yang diizinkan.',
      415
    );
  }

  const contentLength = Number(req.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new RequestGuardError('Ukuran payload melebihi batas aman.', 413);
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    throw new RequestGuardError('Gagal membaca payload request.', 400);
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    throw new RequestGuardError('Ukuran payload melebihi batas aman.', 413);
  }

  if (!rawText.trim()) {
    throw new RequestGuardError('Body JSON tidak boleh kosong.', 400);
  }

  if (RAW_PROTO_KEY_REGEX.test(rawText)) {
    throw new RequestGuardError('Payload mengandung properti berbahaya.', 400);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new RequestGuardError('Format JSON tidak valid.', 400);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new RequestGuardError('Payload harus berupa objek JSON.', 400);
  }

  if (hasPrototypePollution(parsed)) {
    throw new RequestGuardError('Payload mengandung properti berbahaya.', 400);
  }

  return parsed as T;
}

export function getClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',').pop()?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);

  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    // Ambil entri paling kanan yang ditambahkan reverse proxy agar tidak bisa di-spoof client
    const rightmost = forwarded.split(',').pop()?.trim();
    if (rightmost) return rightmost.slice(0, 64);
  }
  return 'local-client';
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const globalForRate = globalThis as typeof globalThis & {
  __cwuRateBuckets?: Map<string, RateBucket>;
};

function getRateMap(): Map<string, RateBucket> {
  if (!globalForRate.__cwuRateBuckets) {
    globalForRate.__cwuRateBuckets = new Map<string, RateBucket>();
  }
  return globalForRate.__cwuRateBuckets;
}

export function checkRateLimit(
  bucketKey: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const map = getRateMap();

  if (map.size > 2000) {
    for (const [k, entry] of map.entries()) {
      if (entry.resetAt <= now) {
        map.delete(k);
      }
    }
  }

  const existing = map.get(bucketKey);
  if (!existing || existing.resetAt <= now) {
    map.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSec: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

export function resetRateLimit(bucketKey: string): void {
  getRateMap().delete(bucketKey);
}
