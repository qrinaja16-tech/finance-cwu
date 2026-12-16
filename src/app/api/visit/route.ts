import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-error';
import { getPool } from '@/lib/db';
import { sanitizeInputText } from '@/lib/input-guard';
import { purgeExpiredVisitorLogs, withAutoInit } from '@/lib/queries';
import { checkRateLimit, getClientIp, parseSafeJsonBody } from '@/lib/request-guard';

export const dynamic = 'force-dynamic';

const SAFE_PATH_REGEX = /^\/[a-zA-Z0-9/_-]{0,120}$/;

function parseDeviceAndBrowser(ua: string): { deviceType: string; browser: string } {
  const lower = ua.toLowerCase();

  let deviceType = 'Desktop';
  if (/bot|crawler|spider|slurp|curl|wget|python|postman/i.test(lower)) {
    deviceType = 'Bot / Script';
  } else if (/ipad|tablet|playbook|silk/i.test(lower)) {
    deviceType = 'Tablet';
  } else if (/mobile|android|iphone|ipod|blackberry|opera mini|iemobile/i.test(lower)) {
    deviceType = 'Mobile';
  }

  let browser = 'Lainnya';
  if (/edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/samsungbrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/safari/i.test(ua)) browser = 'Safari';

  return { deviceType, browser };
}

function cleanHeaderValue(raw: string | null, maxLen: number): string {
  if (!raw) return '';
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  return sanitizeInputText(decoded.replace(/[<>]/g, ''), false).slice(0, maxLen);
}

function extractLocation(req: NextRequest): string | null {
  const city = cleanHeaderValue(req.headers.get('x-vercel-ip-city'), 60);
  const region = cleanHeaderValue(req.headers.get('x-vercel-ip-country-region'), 24);
  const country = cleanHeaderValue(req.headers.get('x-vercel-ip-country'), 16);

  const parts = [city, region, country].filter(Boolean);
  if (parts.length === 0) return null;
  return parts.join(', ').slice(0, 120);
}

export async function POST(req: NextRequest) {
  try {
    const body = await parseSafeJsonBody<Record<string, unknown>>(req, 1024);

    const rawPath = typeof body.path === 'string' ? body.path.trim() : '/';
    const safePath = SAFE_PATH_REGEX.test(rawPath) ? rawPath : '/';

    const ip = getClientIp(req);

    // Rate limit global per IP (maks 20 log/menit) + deduplikasi 15 detik untuk halaman yg sama
    const ipRate = checkRateLimit(`visit:ip:${ip}`, 20, 60_000);
    if (!ipRate.allowed) {
      return NextResponse.json({ ok: true, skipped: 'rate_limited' });
    }

    const dedup = checkRateLimit(`visit:dedup:${ip}:${safePath}`, 1, 15_000);
    if (!dedup.allowed) {
      return NextResponse.json({ ok: true, skipped: 'dedup' });
    }

    const userAgent = cleanHeaderValue(req.headers.get('user-agent'), 255);
    const { deviceType, browser } = parseDeviceAndBrowser(userAgent);
    const location = extractLocation(req);

    const rawReferer =
      typeof body.referer === 'string' && body.referer.trim()
        ? body.referer
        : req.headers.get('referer');
    const referer = cleanHeaderValue(rawReferer, 255) || null;

    await withAutoInit(async () => {
      const pool = getPool();
      await pool.query(
        'INSERT INTO visitor_logs (ip_address, path, device_type, browser, user_agent, location, referer) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [ip, safePath, deviceType, browser, userAgent, location, referer]
      );
    });

    // Bersihkan log > 7 hari secara berkala di background (throttled tiap 30 menit)
    purgeExpiredVisitorLogs(false).catch(() => undefined);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, 'Gagal mencatat kunjungan.');
  }
}
