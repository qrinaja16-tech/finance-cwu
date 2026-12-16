import { NextRequest, NextResponse } from 'next/server';
import { findDangerousPayloadReason } from '@/lib/input-guard';

const BLOCKED_EXTENSION_REGEX =
  /\.(php\d?|phtml|phar|html?|xhtml|shtml|asp|aspx|jsp|jspx|cgi|pl|py|rb|sh|bash|bat|cmd|ps1|exe|dll|sql|bak|old|orig|env|ini|log|htaccess|htpasswd|yml|yaml|toml)$/i;

const BLOCKED_SCAN_PATH_REGEX =
  /(\/wp-admin|\/wp-login|\/wp-content|\/wp-includes|\/phpmyadmin|\/pma|\/xmlrpc|\/cgi-bin|\/\.git|\/\.env|\/\.svn|\/\.hg|\/etc\/passwd|\/proc\/self)/i;

const EDGE_RATE_MAP = new Map<string, { count: number; resetAt: number }>();

function checkEdgeRateLimit(key: string, limit = 120, windowMs = 60_000): boolean {
  const now = Date.now();
  if (EDGE_RATE_MAP.size > 2000) {
    for (const [k, entry] of EDGE_RATE_MAP.entries()) {
      if (entry.resetAt <= now) EDGE_RATE_MAP.delete(k);
    }
  }
  const entry = EDGE_RATE_MAP.get(key);
  if (!entry || entry.resetAt <= now) {
    EDGE_RATE_MAP.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) {
    return false;
  }
  entry.count += 1;
  return true;
}

function getEdgeClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',').pop()?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);

  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);

  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) {
    const rightmost = fwd.split(',').pop()?.trim();
    if (rightmost) return rightmost.slice(0, 64);
  }
  return 'local';
}

function safeMultiDecode(input: string, maxPasses = 3): string | null {
  let current = input;
  for (let i = 0; i < maxPasses; i++) {
    let next: string;
    try {
      next = decodeURIComponent(current);
    } catch {
      return null;
    }
    if (next === current) {
      return current;
    }
    current = next;
  }
  // Masih berubah setelah 3x decode -> indikasi obfuscation/double-encoding attack
  try {
    if (decodeURIComponent(current) !== current) {
      return null;
    }
  } catch {
    return null;
  }
  return current;
}

function isSameOriginAllowed(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const requestHost = (req.headers.get('host') || '').toLowerCase();
    if (requestHost && originHost === requestHost) return true;

    const appUrl = process.env.NEXT_PUBLIC_APP_URL;
    if (appUrl) {
      const appHost = new URL(appUrl).host.toLowerCase();
      if (originHost === appHost) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function applySecurityHeaders(res: NextResponse, isApi: boolean): NextResponse {
  const isProd = process.env.NODE_ENV === 'production';
  const scriptSrc = isProd
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";

  const cspDirectives = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://api.midtrans.com https://api.sandbox.midtrans.com",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ];

  if (isProd) {
    cspDirectives.push('upgrade-insecure-requests');
  }

  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
  );
  res.headers.set('X-XSS-Protection', '1; mode=block');
  res.headers.set('X-DNS-Prefetch-Control', 'off');
  res.headers.set('Content-Security-Policy', cspDirectives.join('; '));

  if (isApi) {
    res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.headers.set('Pragma', 'no-cache');
  }

  if (isProd) {
    res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  return res;
}

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isApi = pathname.startsWith('/api/');

  const decodedPath = safeMultiDecode(pathname);
  if (decodedPath === null) {
    return applySecurityHeaders(
      NextResponse.json({ error: 'URL tidak valid atau terindikasi obfuscation.' }, { status: 400 }),
      isApi
    );
  }

  // 1. Blokir path traversal & null byte (termasuk double-encoded)
  if (
    decodedPath.includes('..') ||
    decodedPath.includes('\0') ||
    decodedPath.includes('\\')
  ) {
    return applySecurityHeaders(
      NextResponse.json({ error: 'Akses path ditolak.' }, { status: 403 }),
      isApi
    );
  }

  // 2. Blokir probe file PHP, HTML, SQL, ENV, dan scanner path
  if (BLOCKED_EXTENSION_REGEX.test(decodedPath) || BLOCKED_SCAN_PATH_REGEX.test(decodedPath)) {
    return applySecurityHeaders(
      NextResponse.json(
        { error: 'Akses file atau ekstensi tersebut diblokir oleh sistem keamanan.' },
        { status: 403 }
      ),
      isApi
    );
  }

  // 3. Blokir query string berbahaya (HTML/PHP/XSS/SQLi termasuk double-encoded)
  if (search) {
    const decodedSearch = safeMultiDecode(search);
    if (decodedSearch === null) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Query URL tidak valid.' }, { status: 400 }),
        isApi
      );
    }

    const danger = findDangerousPayloadReason(decodedSearch);
    if (danger) {
      return applySecurityHeaders(
        NextResponse.json({ error: `Parameter URL ditolak: ${danger}` }, { status: 400 }),
        isApi
      );
    }
  }

  // 4. Proteksi khusus endpoint API
  if (isApi) {
    const isWebhook = pathname === '/api/payment/webhook';

    // Tolak unggahan file (multipart/form-data, html, php, binary) pada API mutasi
    if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT') {
      const contentType = (req.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        return applySecurityHeaders(
          NextResponse.json(
            {
              error:
                'Tipe konten ditolak. Endpoint ini tidak menerima upload file HTML/PHP/form-data.',
            },
            { status: 415 }
          ),
          true
        );
      }
    }

    // Validasi Origin (anti-CSRF) untuk semua mutasi termasuk DELETE, kecuali webhook Midtrans
    if (
      (req.method === 'POST' ||
        req.method === 'PATCH' ||
        req.method === 'PUT' ||
        req.method === 'DELETE') &&
      !isWebhook &&
      !isSameOriginAllowed(req)
    ) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Origin request tidak diizinkan (CSRF check).' }, { status: 403 }),
        true
      );
    }

    // Rate limit per IP: 120 req/menit untuk API umum, 60 req/menit untuk webhook (anti-flood)
    const ip = getEdgeClientIp(req);
    const limit = isWebhook ? 60 : 120;
    const rateKey = isWebhook ? `webhook:${ip}` : `api:${ip}`;
    if (!checkEdgeRateLimit(rateKey, limit, 60_000)) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: 'Terlalu banyak permintaan. Coba lagi sebentar lagi.' },
          { status: 429, headers: { 'Retry-After': '60' } }
        ),
        true
      );
    }
  }

  return applySecurityHeaders(NextResponse.next(), isApi);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
