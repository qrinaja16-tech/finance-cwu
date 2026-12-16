import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { getAdminOverview } from '@/lib/queries';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const role = await requireRole(['admin']);
    if (!role) {
      return NextResponse.json(
        { error: 'Akses ditolak. Diperlukan autentikasi Admin.' },
        { status: 401 }
      );
    }

    const overview = await getAdminOverview();
    return NextResponse.json(overview);
  } catch (error) {
    return handleApiError(error, 'Gagal memuat ringkasan dashboard admin.');
  }
}
