import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError } from '@/lib/api-error';
import { clearSessionCookie } from '@/lib/auth';
import { parseSafeJsonBody } from '@/lib/request-guard';

export const dynamic = 'force-dynamic';

const logoutSchema = z.object({
  role: z.enum(['treasurer', 'admin']),
});

export async function POST(req: NextRequest) {
  try {
    const body = await parseSafeJsonBody(req, 1024);
    const parsed = logoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Role tidak valid.' }, { status: 400 });
    }
    await clearSessionCookie(parsed.data.role);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, 'Format request logout tidak valid.');
  }
}
