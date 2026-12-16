import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-error';
import { getFundSummary } from '@/lib/queries';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const summary = await getFundSummary();
    return NextResponse.json(summary);
  } catch (error) {
    return handleApiError(error, 'Gagal mengambil ringkasan dana kas CWU.');
  }
}
