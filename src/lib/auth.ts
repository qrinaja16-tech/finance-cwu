import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { AuthRole } from '@/lib/types';

export class AuthConfigError extends Error {
  constructor(message = 'Konfigurasi autentikasi server belum siap.') {
    super(message);
    this.name = 'AuthConfigError';
  }
}

const COOKIE_NAMES: Record<AuthRole, string> = {
  treasurer: 'cwu_treasurer_session',
  admin: 'cwu_admin_session',
};

const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 jam
const TOKEN_VERSION = 2;

const WEAK_PLACEHOLDERS = new Set([
  'change-this-to-a-long-random-secret-key',
  'cwu-unuja-default-session-secret-change-me',
]);

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (process.env.NODE_ENV === 'production') {
    if (!configured || configured.length < 32 || WEAK_PLACEHOLDERS.has(configured)) {
      throw new AuthConfigError(
        'Konfigurasi keamanan sesi server belum lengkap. Hubungi administrator.'
      );
    }
    return configured;
  }
  return configured || 'cwu-unuja-dev-only-session-secret';
}

function getExpectedPin(role: AuthRole): string {
  const configured =
    role === 'admin' ? process.env.ADMIN_PIN?.trim() : process.env.TREASURER_PIN?.trim();

  if (process.env.NODE_ENV === 'production') {
    if (!configured || configured.length < 6) {
      throw new AuthConfigError('PIN akses belum dikonfigurasi pada environment produksi.');
    }
    return configured;
  }

  if (configured) return configured;
  return role === 'admin' ? 'cwu-admin-2026' : '202526';
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export function verifyPin(role: AuthRole, inputPin: string): boolean {
  const expected = getExpectedPin(role);
  return crypto.timingSafeEqual(sha256Buffer(inputPin), sha256Buffer(expected));
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`cwu-session-v${TOKEN_VERSION}:${payloadB64}`)
    .digest('base64url');
}

export function createSessionToken(role: AuthRole): string {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + SESSION_TTL_SECONDS;
  const jti = crypto.randomBytes(12).toString('hex');
  const payload = JSON.stringify({ v: TOKEN_VERSION, role, iat: now, exp, jti });
  const payloadB64 = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | undefined, expectedRole: AuthRole): boolean {
  if (!token || !token.includes('.')) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return false;

  let expectedSig: string;
  try {
    expectedSig = signPayload(payloadB64);
  } catch {
    return false;
  }

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedSigBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedSigBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedSigBuf)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      v?: number;
      role?: string;
      exp?: number;
      jti?: string;
    };
    if (parsed.v !== TOKEN_VERSION) return false;
    if (parsed.role !== expectedRole) return false;
    if (!parsed.jti || typeof parsed.jti !== 'string') return false;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function setSessionCookie(role: AuthRole): Promise<void> {
  const cookieStore = await cookies();
  const token = createSessionToken(role);
  cookieStore.set(COOKIE_NAMES[role], token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(role: AuthRole): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAMES[role]);
}

export async function isAuthenticated(role: AuthRole): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAMES[role])?.value;
  return verifySessionToken(token, role);
}

export async function requireRole(roles: AuthRole[]): Promise<AuthRole | null> {
  for (const role of roles) {
    if (await isAuthenticated(role)) {
      return role;
    }
  }
  return null;
}
