import crypto from 'node:crypto';
import { isSafeMidtransQrUrl } from '@/lib/input-guard';
import type {
  MidtransChargeResponse,
  MidtransStatusResponse,
  TransactionStatus,
} from '@/lib/types';

export class MidtransConfigError extends Error {
  constructor(message = 'MIDTRANS_SERVER_KEY belum dikonfigurasi di environment.') {
    super(message);
    this.name = 'MidtransConfigError';
  }
}

export class MidtransApiError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'MidtransApiError';
    this.statusCode = statusCode;
  }
}

export function getMidtransBaseUrl(): string {
  return process.env.MIDTRANS_IS_PRODUCTION === 'true'
    ? 'https://api.midtrans.com'
    : 'https://api.sandbox.midtrans.com';
}

function getServerKey(): string {
  const key = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (!key) {
    throw new MidtransConfigError();
  }
  return key;
}

function getAuthHeader(): string {
  const serverKey = getServerKey();
  const encoded = Buffer.from(`${serverKey}:`, 'utf8').toString('base64');
  return `Basic ${encoded}`;
}

export function mapMidtransStatus(
  transactionStatus: string | undefined,
  fraudStatus?: string | undefined
): TransactionStatus {
  const normalized = (transactionStatus || '').toLowerCase();
  const normalizedFraud = (fraudStatus || '').toLowerCase();

  if (normalized === 'settlement') {
    return 'SETTLEMENT';
  }
  if (normalized === 'capture') {
    if (!normalizedFraud || normalizedFraud === 'accept') {
      return 'SETTLEMENT';
    }
    if (normalizedFraud === 'challenge') {
      return 'PENDING';
    }
    return 'EXPIRED';
  }
  if (
    normalized === 'expire' ||
    normalized === 'cancel' ||
    normalized === 'deny' ||
    normalized === 'failure'
  ) {
    return 'EXPIRED';
  }
  return 'PENDING';
}

function getOverrideNotificationUrl(): string | null {
  const explicit = process.env.MIDTRANS_NOTIFICATION_URL?.trim();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  const candidate = explicit || (appUrl ? `${appUrl}/api/payment/webhook` : '');
  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export async function createQrisCharge(params: {
  orderId: string;
  amount: number;
  treasurerName: string;
}): Promise<{
  qrUrl: string;
  expiryTime: string;
  raw: MidtransChargeResponse;
}> {
  const grossAmount = Math.round(params.amount);
  const itemName = `Setor Sisa Kas CWU - ${params.treasurerName}`.slice(0, 50);
  const acquirer = process.env.MIDTRANS_QRIS_ACQUIRER?.trim();
  const overrideNotificationUrl = getOverrideNotificationUrl();

  const body: Record<string, unknown> = {
    payment_type: 'qris',
    transaction_details: {
      order_id: params.orderId,
      gross_amount: grossAmount,
    },
    item_details: [
      {
        id: 'CWU-KAS',
        price: grossAmount,
        quantity: 1,
        name: itemName,
      },
    ],
    customer_details: {
      first_name: params.treasurerName.slice(0, 50),
    },
    custom_expiry: {
      expiry_duration: 15,
      unit: 'minute',
    },
  };

  if (acquirer) {
    body.qris = { acquirer };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    Authorization: getAuthHeader(),
  };

  if (overrideNotificationUrl) {
    headers['X-Override-Notification'] = overrideNotificationUrl;
  }

  const response = await fetch(`${getMidtransBaseUrl()}/v2/charge`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });

  const data = (await response.json()) as MidtransChargeResponse & {
    error_messages?: string[];
  };

  if (!response.ok || (data.status_code !== '201' && data.status_code !== '200')) {
    const detail =
      data.error_messages?.join(', ') ||
      data.status_message ||
      'Gagal membuat transaksi QRIS di Midtrans.';
    throw new MidtransApiError(detail, response.status >= 400 ? response.status : 502);
  }

  const qrAction =
    data.actions?.find((a) => a.name === 'generate-qr-code') ||
    data.actions?.find((a) => a.name === 'generate-qr-code-v2') ||
    data.actions?.[0];

  if (!qrAction?.url || !isSafeMidtransQrUrl(qrAction.url)) {
    throw new MidtransApiError(
      'Midtrans berhasil merespons tetapi URL gambar QRIS tidak valid atau tidak terpercaya.',
      502
    );
  }

  const fallbackExpiry = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  return {
    qrUrl: qrAction.url,
    expiryTime: data.expiry_time || fallbackExpiry,
    raw: data,
  };
}

export async function getMidtransTransactionStatus(
  orderId: string
): Promise<MidtransStatusResponse> {
  const response = await fetch(
    `${getMidtransBaseUrl()}/v2/${encodeURIComponent(orderId)}/status`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: getAuthHeader(),
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    }
  );

  const data = (await response.json()) as MidtransStatusResponse;

  if (!response.ok) {
    throw new MidtransApiError(
      data.status_message || 'Gagal memeriksa status transaksi ke Midtrans.',
      response.status >= 400 ? response.status : 502
    );
  }

  return data;
}

export function verifyMidtransSignature(params: {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
}): boolean {
  const serverKey = getServerKey();
  const rawString = `${params.order_id}${params.status_code}${params.gross_amount}${serverKey}`;
  const expectedHash = crypto.createHash('sha512').update(rawString, 'utf8').digest('hex');

  const received = Buffer.from((params.signature_key || '').toLowerCase(), 'utf8');
  const expected = Buffer.from(expectedHash.toLowerCase(), 'utf8');

  if (received.length !== expected.length) {
    return false;
  }

  return crypto.timingSafeEqual(received, expected);
}
