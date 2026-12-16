import { NextRequest, NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { handleApiError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { INPUT_LIMITS, findDangerousPayloadReason } from '@/lib/input-guard';
import { serializeSuggestion, withAutoInit } from '@/lib/queries';

export const dynamic = 'force-dynamic';

interface SuggestionRow extends RowDataPacket {
  id: number;
  member_name: string;
  division: string;
  suggestion_text: string;
  is_approved: number | boolean;
  is_hidden: number | boolean;
  created_at: string | Date;
}

export async function GET(req: NextRequest) {
  try {
    const role = await requireRole(['admin']);
    if (!role) {
      return NextResponse.json(
        { error: 'Akses ditolak. Diperlukan autentikasi Admin.' },
        { status: 401 }
      );
    }

    const division = req.nextUrl.searchParams.get('division')?.trim();
    if (division) {
      if (division.length > INPUT_LIMITS.DIVISION) {
        return NextResponse.json(
          { error: `Filter divisi maksimal ${INPUT_LIMITS.DIVISION} karakter.` },
          { status: 400 }
        );
      }
      const danger = findDangerousPayloadReason(division);
      if (danger) {
        return NextResponse.json({ error: `Filter divisi ditolak: ${danger}` }, { status: 400 });
      }
    }

    const suggestions = await withAutoInit(async () => {
      const pool = getPool();
      if (division && division !== 'Semua') {
        const [result] = await pool.query<SuggestionRow[]>(
          'SELECT id, member_name, division, suggestion_text, is_approved, is_hidden, created_at FROM suggestions WHERE division = ? ORDER BY is_approved DESC, created_at DESC, id DESC',
          [division]
        );
        return result.map(serializeSuggestion);
      }
      const [result] = await pool.query<SuggestionRow[]>(
        'SELECT id, member_name, division, suggestion_text, is_approved, is_hidden, created_at FROM suggestions ORDER BY is_approved DESC, created_at DESC, id DESC'
      );
      return result.map(serializeSuggestion);
    });

    return NextResponse.json({ suggestions });
  } catch (error) {
    return handleApiError(error, 'Gagal mengambil data aspirasi admin.');
  }
}
