import { NextRequest, NextResponse } from 'next/server';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { handleApiError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { serializeSuggestion, withAutoInit } from '@/lib/queries';
import { parseSafeJsonBody } from '@/lib/request-guard';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  is_approved: z.boolean(),
});

interface SuggestionRow extends RowDataPacket {
  id: number;
  member_name: string;
  division: string;
  suggestion_text: string;
  is_approved: number | boolean;
  created_at: string | Date;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const role = await requireRole(['admin']);
    if (!role) {
      return NextResponse.json(
        { error: 'Akses ditolak. Diperlukan autentikasi Admin.' },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!/^\d{1,12}$/.test(id)) {
      return NextResponse.json({ error: 'ID saran tidak valid.' }, { status: 400 });
    }
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: 'ID saran tidak valid.' }, { status: 400 });
    }

    const body = await parseSafeJsonBody(req, 1024);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Status persetujuan (is_approved) harus bernilai boolean.' },
        { status: 400 }
      );
    }

    const pool = getPool();

    const updateRes = await withAutoInit(async () => {
      const [res] = await pool.query<ResultSetHeader>(
        'UPDATE suggestions SET is_approved = ? WHERE id = ?',
        [parsed.data.is_approved ? 1 : 0, numericId]
      );
      return res;
    });

    if (updateRes.affectedRows === 0) {
      return NextResponse.json({ error: 'Saran tidak ditemukan.' }, { status: 404 });
    }

    const [rows] = await pool.query<SuggestionRow[]>(
      'SELECT id, member_name, division, suggestion_text, is_approved, created_at FROM suggestions WHERE id = ? LIMIT 1',
      [numericId]
    );

    return NextResponse.json({
      suggestion: rows[0] ? serializeSuggestion(rows[0]) : null,
    });
  } catch (error) {
    return handleApiError(error, 'Gagal memperbarui status persetujuan saran.');
  }
}
