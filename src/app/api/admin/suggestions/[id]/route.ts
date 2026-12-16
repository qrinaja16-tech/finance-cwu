import { NextRequest, NextResponse } from 'next/server';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { handleApiError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { INPUT_LIMITS, validateSafeText } from '@/lib/input-guard';
import { serializeSuggestion, withAutoInit } from '@/lib/queries';
import { parseSafeJsonBody } from '@/lib/request-guard';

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

function parseSuggestionId(id: string): number | null {
  if (!/^\d{1,12}$/.test(id)) return null;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return null;
  return numericId;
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
    const numericId = parseSuggestionId(id);
    if (!numericId) {
      return NextResponse.json({ error: 'ID saran tidak valid.' }, { status: 400 });
    }

    const body = await parseSafeJsonBody<Record<string, unknown>>(req, 4096);

    const assignments: string[] = [];
    const values: Array<string | number> = [];

    if (body.is_approved !== undefined) {
      if (typeof body.is_approved !== 'boolean') {
        return NextResponse.json(
          { error: 'Status persetujuan (is_approved) harus bernilai boolean.' },
          { status: 400 }
        );
      }
      assignments.push('is_approved = ?');
      values.push(body.is_approved ? 1 : 0);
    }

    if (body.is_hidden !== undefined) {
      if (typeof body.is_hidden !== 'boolean') {
        return NextResponse.json(
          { error: 'Status sembunyikan (is_hidden) harus bernilai boolean.' },
          { status: 400 }
        );
      }
      assignments.push('is_hidden = ?');
      values.push(body.is_hidden ? 1 : 0);
    }

    if (body.member_name !== undefined) {
      const nameCheck = validateSafeText(body.member_name, {
        label: 'Nama lengkap',
        min: 2,
        max: INPUT_LIMITS.MEMBER_NAME,
        nameOnly: true,
      });
      if (!nameCheck.ok) {
        return NextResponse.json({ error: nameCheck.error }, { status: 400 });
      }
      assignments.push('member_name = ?');
      values.push(nameCheck.value);
    }

    if (body.division !== undefined) {
      const divisionCheck = validateSafeText(body.division, {
        label: 'Divisi',
        min: 2,
        max: INPUT_LIMITS.DIVISION,
      });
      if (!divisionCheck.ok) {
        return NextResponse.json({ error: divisionCheck.error }, { status: 400 });
      }
      assignments.push('division = ?');
      values.push(divisionCheck.value);
    }

    if (body.suggestion_text !== undefined) {
      const textCheck = validateSafeText(body.suggestion_text, {
        label: 'Saran penggunaan kas',
        min: 5,
        max: INPUT_LIMITS.SUGGESTION_TEXT,
        allowNewlines: true,
      });
      if (!textCheck.ok) {
        return NextResponse.json({ error: textCheck.error }, { status: 400 });
      }
      assignments.push('suggestion_text = ?');
      values.push(textCheck.value);
    }

    if (assignments.length === 0) {
      return NextResponse.json(
        { error: 'Tidak ada perubahan data yang dikirim.' },
        { status: 400 }
      );
    }

    const pool = getPool();
    values.push(numericId);

    const updateRes = await withAutoInit(async () => {
      const [res] = await pool.query<ResultSetHeader>(
        `UPDATE suggestions SET ${assignments.join(', ')} WHERE id = ?`,
        values
      );
      return res;
    });

    if (updateRes.affectedRows === 0) {
      return NextResponse.json({ error: 'Saran tidak ditemukan.' }, { status: 404 });
    }

    const [rows] = await pool.query<SuggestionRow[]>(
      'SELECT id, member_name, division, suggestion_text, is_approved, is_hidden, created_at FROM suggestions WHERE id = ? LIMIT 1',
      [numericId]
    );

    return NextResponse.json({
      suggestion: rows[0] ? serializeSuggestion(rows[0]) : null,
    });
  } catch (error) {
    return handleApiError(error, 'Gagal memperbarui aspirasi.');
  }
}

export async function DELETE(
  _req: NextRequest,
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
    const numericId = parseSuggestionId(id);
    if (!numericId) {
      return NextResponse.json({ error: 'ID saran tidak valid.' }, { status: 400 });
    }

    const pool = getPool();
    const deleteRes = await withAutoInit(async () => {
      const [res] = await pool.query<ResultSetHeader>(
        'DELETE FROM suggestions WHERE id = ?',
        [numericId]
      );
      return res;
    });

    if (deleteRes.affectedRows === 0) {
      return NextResponse.json({ error: 'Saran tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      deletedId: numericId,
    });
  } catch (error) {
    return handleApiError(error, 'Gagal menghapus aspirasi.');
  }
}
