import { NextRequest, NextResponse } from 'next/server';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { handleApiError } from '@/lib/api-error';
import { getPool } from '@/lib/db';
import {
  INPUT_LIMITS,
  findDangerousPayloadReason,
  validateSafeText,
} from '@/lib/input-guard';
import { getSuggestions, serializeSuggestion, withAutoInit } from '@/lib/queries';
import { checkRateLimit, getClientIp, parseSafeJsonBody } from '@/lib/request-guard';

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
    const rawDivision = req.nextUrl.searchParams.get('division')?.trim();
    if (rawDivision) {
      if (rawDivision.length > INPUT_LIMITS.DIVISION) {
        return NextResponse.json(
          { error: `Filter divisi maksimal ${INPUT_LIMITS.DIVISION} karakter.` },
          { status: 400 }
        );
      }
      const danger = findDangerousPayloadReason(rawDivision);
      if (danger) {
        return NextResponse.json({ error: `Filter divisi ditolak: ${danger}` }, { status: 400 });
      }
    }

    const suggestions = await getSuggestions(rawDivision);
    return NextResponse.json({ suggestions });
  } catch (error) {
    return handleApiError(error, 'Gagal mengambil daftar aspirasi anggota.');
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`suggestions:post:${ip}`, 5, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Terlalu sering mengirim aspirasi. Silakan tunggu beberapa menit.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
      );
    }

    const body = await parseSafeJsonBody<Record<string, unknown>>(req, 4096);

    const nameCheck = validateSafeText(body.member_name, {
      label: 'Nama lengkap',
      min: 2,
      max: INPUT_LIMITS.MEMBER_NAME,
      nameOnly: true,
    });
    if (!nameCheck.ok) {
      return NextResponse.json({ error: nameCheck.error }, { status: 400 });
    }

    const divisionCheck = validateSafeText(body.division, {
      label: 'Divisi',
      min: 2,
      max: INPUT_LIMITS.DIVISION,
    });
    if (!divisionCheck.ok) {
      return NextResponse.json({ error: divisionCheck.error }, { status: 400 });
    }

    const textCheck = validateSafeText(body.suggestion_text, {
      label: 'Saran penggunaan kas',
      min: 5,
      max: INPUT_LIMITS.SUGGESTION_TEXT,
      allowNewlines: true,
    });
    if (!textCheck.ok) {
      return NextResponse.json({ error: textCheck.error }, { status: 400 });
    }

    const created = await withAutoInit(async () => {
      const pool = getPool();
      const [insertRes] = await pool.query<ResultSetHeader>(
        'INSERT INTO suggestions (member_name, division, suggestion_text, is_approved, is_hidden) VALUES (?, ?, ?, FALSE, FALSE)',
        [nameCheck.value, divisionCheck.value, textCheck.value]
      );

      const [rows] = await pool.query<SuggestionRow[]>(
        'SELECT id, member_name, division, suggestion_text, is_approved, is_hidden, created_at FROM suggestions WHERE id = ? LIMIT 1',
        [insertRes.insertId]
      );

      return rows[0] ? serializeSuggestion(rows[0]) : null;
    });

    return NextResponse.json(
      {
        message: 'Aspirasi berhasil dikirim. Terima kasih atas masukan Anda!',
        suggestion: created,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, 'Gagal menyimpan aspirasi penggunaan kas.');
  }
}
