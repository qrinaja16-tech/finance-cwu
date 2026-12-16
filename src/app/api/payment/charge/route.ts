import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { INPUT_LIMITS, validateSafeText } from '@/lib/input-guard';
import { createQrisCharge } from '@/lib/midtrans';
import { withAutoInit } from '@/lib/queries';
import { checkRateLimit, getClientIp, parseSafeJsonBody } from '@/lib/request-guard';

export const dynamic = 'force-dynamic';

const amountSchema = z
  .number({ invalid_type_error: 'Nominal harus berupa angka.' })
  .int('Nominal penyetoran harus berupa bilangan bulat Rupiah.')
  .min(INPUT_LIMITS.MIN_AMOUNT, 'Nominal penyetoran minimal Rp 1.000.')
  .max(INPUT_LIMITS.MAX_AMOUNT, 'Nominal penyetoran maksimal Rp 100.000.000.');

export async function POST(req: NextRequest) {
  try {
    const role = await requireRole(['treasurer', 'admin']);
    if (!role) {
      return NextResponse.json(
        { error: 'Akses ditolak. Silakan masukkan PIN Bendahara terlebih dahulu.' },
        { status: 401 }
      );
    }

    const ip = getClientIp(req);
    const rate = checkRateLimit(`payment:charge:${ip}`, 10, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Terlalu banyak permintaan QRIS. Tunggu beberapa menit sebelum mencoba lagi.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
      );
    }

    const body = await parseSafeJsonBody<Record<string, unknown>>(req, 2048);

    const nameCheck = validateSafeText(body.treasurer_name, {
      label: 'Nama bendahara',
      min: 2,
      max: INPUT_LIMITS.TREASURER_NAME,
      nameOnly: true,
    });
    if (!nameCheck.ok) {
      return NextResponse.json({ error: nameCheck.error }, { status: 400 });
    }

    const parsedAmount = amountSchema.safeParse(
      typeof body.amount === 'string' ? Number(body.amount) : body.amount
    );
    if (!parsedAmount.success) {
      return NextResponse.json(
        { error: parsedAmount.error.issues[0]?.message || 'Nominal penyetoran tidak valid.' },
        { status: 400 }
      );
    }

    const treasurer_name = nameCheck.value;
    const amount = parsedAmount.data;
    const orderId = `CWU-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const pool = getPool();
    await withAutoInit(() =>
      pool.query(
        "INSERT INTO transactions (order_id, treasurer_name, amount, status, qr_url) VALUES (?, ?, ?, 'PENDING', NULL)",
        [orderId, treasurer_name, amount]
      )
    );

    try {
      const qris = await createQrisCharge({
        orderId,
        amount,
        treasurerName: treasurer_name,
      });

      await pool.query('UPDATE transactions SET qr_url = ? WHERE order_id = ?', [
        qris.qrUrl,
        orderId,
      ]);

      return NextResponse.json(
        {
          order_id: orderId,
          treasurer_name,
          amount,
          status: 'PENDING',
          qr_url: qris.qrUrl,
          expiry_time: qris.expiryTime,
          created_at: new Date().toISOString(),
        },
        { status: 201 }
      );
    } catch (midtransError) {
      await pool.query('DELETE FROM transactions WHERE order_id = ?', [orderId]).catch(() => undefined);
      throw midtransError;
    }
  } catch (error) {
    return handleApiError(error, 'Gagal membuat transaksi QRIS penyetoran kas.');
  }
}
