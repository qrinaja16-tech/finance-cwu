import { NextRequest, NextResponse } from 'next/server';
import { isAuthenticated } from '@/lib/auth';
import type { AuthRole } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const roleParam = req.nextUrl.searchParams.get('role');
  if (roleParam !== 'treasurer' && roleParam !== 'admin') {
    return NextResponse.json({ error: 'Parameter role tidak valid.' }, { status: 400 });
  }

  const authenticated = await isAuthenticated(roleParam as AuthRole);
  return NextResponse.json({ authenticated });
}
