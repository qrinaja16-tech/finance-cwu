import { NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { handleApiError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { serializeTransaction, withAutoInit } from '@/lib/queries';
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

export async function GET() {
  try {
    const role = await requireRole(['admin']);
    if (!role) {
      return NextResponse.json(
        { error: 'Akses ditolak. Diperlukan autentikasi Admin.' },
        { status: 401 }
      );
    }

    const transactions = await withAutoInit(async () => {
      const pool = getPool();
      const [rows] = await pool.query<TransactionRow[]>(
        'SELECT id, order_id, treasurer_name, amount, status, qr_url, created_at, settled_at FROM transactions ORDER BY created_at DESC, id DESC'
      );
      return rows.map(serializeTransaction);
    });

    return NextResponse.json({ transactions });
  } catch (error) {
    return handleApiError(error, 'Gagal mengambil log transaksi.');
  }
}
