import { NextResponse } from 'next/server';
import { endSession } from '@/lib/server/auth';

export async function POST() {
  const res = new NextResponse(null, { status: 204 });
  try { await endSession(res); } catch (err) { console.error('POST /api/auth/logout', err); }
  return res;
}
