import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await currentUser();
    return NextResponse.json({ user: user && { username: user.username, role: user.role } });
  } catch (err) {
    console.error('GET /api/auth/me', err);
    return NextResponse.json({ user: null });
  }
}
