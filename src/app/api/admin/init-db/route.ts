import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { initDatabase } from '@/lib/init-db';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const role = await requireRole(['admin']);
    if (!role) {
      return NextResponse.json(
        { error: 'Akses ditolak. Diperlukan autentikasi Admin.' },
        { status: 401 }
      );
    }

    const result = await initDatabase();
    return NextResponse.json({
      ok: true,
      database: result.database,
      message: `Database '${result.database}' dan seluruh tabel berhasil diinisialisasi.`,
    });
  } catch (error) {
    return handleApiError(error, 'Gagal menginisialisasi database TiDB Cloud.');
  }
}
