import { NextRequest, NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { handleApiError } from '@/lib/api-error';
import { getPool } from '@/lib/db';
import { WEBHOOK_ORDER_ID_REGEX } from '@/lib/input-guard';
import { mapMidtransStatus, verifyMidtransSignature } from '@/lib/midtrans';
import { withAutoInit } from '@/lib/queries';
import { parseSafeJsonBody } from '@/lib/request-guard';

export const dynamic = 'force-dynamic';

const webhookSchema = z.object({
  order_id: z
    .string()
    .trim()
    .regex(WEBHOOK_ORDER_ID_REGEX, 'Format order_id tidak valid.'),
  status_code: z.string().trim().min(1).max(16),
  gross_amount: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
  signature_key: z.string().trim().min(32).max(256),
  transaction_status: z.string().trim().min(1).max(40),
  fraud_status: z.string().trim().max(32).optional(),
});

interface TxCheckRow extends RowDataPacket {
  id: number;
  amount: number | string;
  status: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await parseSafeJsonBody(req, 16384);
    const parsed = webhookSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Payload webhook Midtrans tidak valid.' }, { status: 400 });
    }

    const {
      order_id,
      status_code,
      gross_amount,
      signature_key,
      transaction_status,
      fraud_status,
    } = parsed.data;

    const isSignatureValid = verifyMidtransSignature({
      order_id,
      status_code,
      gross_amount,
      signature_key,
    });

    if (!isSignatureValid) {
      return NextResponse.json({ error: 'Signature key tidak valid.' }, { status: 403 });
    }

    const pool = getPool();

    const [rows] = await withAutoInit(() =>
      pool.query<TxCheckRow[]>(
        'SELECT id, amount, status FROM transactions WHERE order_id = ? LIMIT 1',
        [order_id]
      )
    );

    const existing = rows[0];
    if (!existing) {
      return NextResponse.json({ error: 'Order ID tidak ditemukan.' }, { status: 404 });
    }

    const receivedAmount = Math.round(Number(gross_amount));
    const expectedAmount = Math.round(Number(existing.amount));
    if (!Number.isFinite(receivedAmount) || receivedAmount !== expectedAmount) {
      return NextResponse.json(
        { error: 'Nominal webhook tidak cocok dengan data transaksi.' },
        { status: 400 }
      );
    }

    const mappedStatus = mapMidtransStatus(transaction_status, fraud_status);

    if (mappedStatus === 'SETTLEMENT') {
      await pool.query(
        "UPDATE transactions SET status = 'SETTLEMENT', settled_at = COALESCE(settled_at, NOW()) WHERE order_id = ? AND status != 'SETTLEMENT'",
        [order_id]
      );
    } else if (mappedStatus === 'EXPIRED') {
      await pool.query(
        "UPDATE transactions SET status = 'EXPIRED' WHERE order_id = ? AND status = 'PENDING'",
        [order_id]
      );
    }

    return NextResponse.json({
      received: true,
      order_id,
      status: mappedStatus,
    });
  } catch (error) {
    return handleApiError(error, 'Gagal memproses notifikasi webhook Midtrans.');
  }
}
