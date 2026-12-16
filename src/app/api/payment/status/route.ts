import { NextRequest, NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { handleApiError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { ORDER_ID_REGEX } from '@/lib/input-guard';
import { getMidtransTransactionStatus, mapMidtransStatus } from '@/lib/midtrans';
import { serializeTransaction, withAutoInit } from '@/lib/queries';
import { checkRateLimit, getClientIp } from '@/lib/request-guard';
import type { TransactionStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface TransactionRow extends RowDataPacket {
  id: number;
  order_id: string;
  treasurer_name: string;
  amount: number;
  status: TransactionStatus;
  qr_url: string | null;
  created_at: string | Date;
  settled_at: string | Date | null;
}

export async function GET(req: NextRequest) {
  try {
    const role = await requireRole(['treasurer', 'admin']);
    if (!role) {
      return NextResponse.json(
        { error: 'Akses ditolak. Silakan masukkan PIN terlebih dahulu.' },
        { status: 401 }
      );
    }

    const ip = getClientIp(req);
    const rate = checkRateLimit(`payment:status:${ip}`, 30, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Terlalu sering mengecek status. Tunggu sebentar.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
      );
    }

    const orderId = req.nextUrl.searchParams.get('order_id')?.trim();
    if (!orderId || !ORDER_ID_REGEX.test(orderId)) {
      return NextResponse.json({ error: 'Format Order ID tidak valid.' }, { status: 400 });
    }

    const pool = getPool();

    const [rows] = await withAutoInit(() =>
      pool.query<TransactionRow[]>(
        'SELECT id, order_id, treasurer_name, amount, status, qr_url, created_at, settled_at FROM transactions WHERE order_id = ? LIMIT 1',
        [orderId]
      )
    );

    const existing = rows[0];
    if (!existing) {
      return NextResponse.json({ error: 'Transaksi tidak ditemukan.' }, { status: 404 });
    }

    if (existing.status === 'PENDING') {
      const midtransStatus = await getMidtransTransactionStatus(orderId);
      const receivedAmount = Math.round(Number(midtransStatus.gross_amount));
      const expectedAmount = Math.round(Number(existing.amount));

      if (!Number.isFinite(receivedAmount) || receivedAmount !== expectedAmount) {
        return NextResponse.json(
          { error: 'Nominal dari gateway pembayaran tidak cocok dengan transaksi.' },
          { status: 502 }
        );
      }

      const mappedStatus = mapMidtransStatus(
        midtransStatus.transaction_status,
        midtransStatus.fraud_status
      );

      if (mappedStatus === 'SETTLEMENT') {
        await pool.query(
          "UPDATE transactions SET status = 'SETTLEMENT', settled_at = COALESCE(settled_at, NOW()) WHERE order_id = ? AND status != 'SETTLEMENT'",
          [orderId]
        );
      } else if (mappedStatus === 'EXPIRED') {
        await pool.query(
          "UPDATE transactions SET status = 'EXPIRED' WHERE order_id = ? AND status = 'PENDING'",
          [orderId]
        );
      }

      const [updatedRows] = await pool.query<TransactionRow[]>(
        'SELECT id, order_id, treasurer_name, amount, status, qr_url, created_at, settled_at FROM transactions WHERE order_id = ? LIMIT 1',
        [orderId]
      );

      return NextResponse.json({
        transaction: updatedRows[0]
          ? serializeTransaction(updatedRows[0])
          : serializeTransaction(existing),
        midtrans_status: midtransStatus.transaction_status,
      });
    }

    return NextResponse.json({
      transaction: serializeTransaction(existing),
      midtrans_status: existing.status.toLowerCase(),
    });
  } catch (error) {
    return handleApiError(error, 'Gagal memeriksa status pembayaran.');
  }
}
