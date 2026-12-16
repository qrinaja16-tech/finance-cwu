import { NextRequest, NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { handleApiError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { INPUT_LIMITS } from '@/lib/input-guard';
import { withAutoInit } from '@/lib/queries';
import { parseSafeJsonBody } from '@/lib/request-guard';

export const dynamic = 'force-dynamic';

interface SettingRow extends RowDataPacket {
  id: number;
  expected_total: number;
}

const updateSettingSchema = z.object({
  expected_total: z
    .number({ invalid_type_error: 'Target kas harus berupa angka.' })
    .int('Target kas harus berupa bilangan bulat.')
    .min(0, 'Target kas tidak boleh negatif.')
    .max(INPUT_LIMITS.MAX_EXPECTED_TOTAL, 'Target kas melebihi batas maksimal.'),
});

export async function GET() {
  try {
    const role = await requireRole(['admin']);
    if (!role) {
      return NextResponse.json(
        { error: 'Akses ditolak. Diperlukan autentikasi Admin.' },
        { status: 401 }
      );
    }

    const rows = await withAutoInit(async () => {
      const pool = getPool();
      const [result] = await pool.query<SettingRow[]>(
        'SELECT id, expected_total FROM fund_settings WHERE id = 1 LIMIT 1'
      );
      return result;
    });

    return NextResponse.json({
      expected_total: Number(rows[0]?.expected_total ?? 1200000),
    });
  } catch (error) {
    return handleApiError(error, 'Gagal mengambil pengaturan target kas.');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const role = await requireRole(['admin']);
    if (!role) {
      return NextResponse.json(
        { error: 'Akses ditolak. Diperlukan autentikasi Admin.' },
        { status: 401 }
      );
    }

    const body = await parseSafeJsonBody<Record<string, unknown>>(req, 1024);
    const parsed = updateSettingSchema.safeParse({
      expected_total:
        typeof body.expected_total === 'string'
          ? Number(body.expected_total)
          : body.expected_total,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Nominal target kas tidak valid.' },
        { status: 400 }
      );
    }

    const nextExpected = Math.round(parsed.data.expected_total);

    await withAutoInit(async () => {
      const pool = getPool();
      await pool.query(
        'INSERT INTO fund_settings (id, expected_total) VALUES (1, ?) ON DUPLICATE KEY UPDATE expected_total = VALUES(expected_total)',
        [nextExpected]
      );
    });

    return NextResponse.json({
      message: 'Target total kas berhasil diperbarui.',
      expected_total: nextExpected,
    });
  } catch (error) {
    return handleApiError(error, 'Gagal memperbarui target total kas.');
  }
}
